"""Groq LLM Inference Provider with Primary/Fallback Models and Structured Output."""

import json
import logging
import os
import time
from typing import Any, Dict, List, Optional, Tuple

import groq
from dotenv import load_dotenv
from pydantic import ValidationError

from .schemas import AIReasoningOutput

# Ensure .env is loaded into environment variables
load_dotenv()

logger = logging.getLogger("audit_logger_ml.investigation.provider")

# High-speed Groq models with low latency and high OTPM headroom
DEFAULT_PRIMARY_MODEL = "openai/gpt-oss-120b"
DEFAULT_FALLBACK_MODEL = "openai/gpt-oss-20b"
DEFAULT_TIMEOUT_SECONDS = 30
MAX_RETRIES = 2
BACKOFF_BASE_SECONDS = 1.0


class AIInferenceError(Exception):
    """Raised when LLM inference fails across all configured models and retries."""
    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None):
        super().__init__(message)
        self.details = details or {}


class GroqProvider:
    """Manages resilient LLM inference via Groq API with structured JSON output."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        primary_model: str = DEFAULT_PRIMARY_MODEL,
        fallback_model: str = DEFAULT_FALLBACK_MODEL,
        timeout: int = DEFAULT_TIMEOUT_SECONDS,
    ):
        self.api_key = api_key or os.getenv("GROQ_API_KEY")
        if not self.api_key or not self.api_key.strip():
            raise ValueError("GROQ_API_KEY is not configured in the environment")
        
        self.primary_model = os.getenv("GROQ_PRIMARY_MODEL", primary_model)
        self.fallback_model = os.getenv("GROQ_FALLBACK_MODEL", fallback_model)
        self.timeout = timeout
        self.client = groq.Groq(api_key=self.api_key.strip(), timeout=self.timeout)

    def _execute_chat_completion(
        self,
        model: str,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.2,
    ) -> Tuple[str, Dict[str, Any]]:
        """Executes a single chat completion with JSON object response format."""
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]
        
        response = self.client.chat.completions.create(
            model=model,
            messages=messages,
            response_format={"type": "json_object"},
            temperature=temperature,
            max_tokens=1024,
        )
        
        content = response.choices[0].message.content or "{}"
        usage = {
            "prompt_tokens": getattr(response.usage, "prompt_tokens", 0) if response.usage else 0,
            "completion_tokens": getattr(response.usage, "completion_tokens", 0) if response.usage else 0,
            "total_tokens": getattr(response.usage, "total_tokens", 0) if response.usage else 0,
        }
        return content, usage

    def generate_investigation_reasoning(
        self,
        system_prompt: str,
        evidence_prompt: str,
        correlation_id: Optional[str] = None,
    ) -> Tuple[AIReasoningOutput, str, Dict[str, Any]]:
        """
        Generates structured AI investigation reasoning.
        Tries primary model with retries; falls back to backup model on failure.
        Returns: (parsed_reasoning, model_used, usage_dict)
        """
        models_to_try = [self.primary_model]
        if self.fallback_model and self.fallback_model != self.primary_model:
            models_to_try.append(self.fallback_model)

        last_error = None
        attempt_log = []

        for model_idx, model in enumerate(models_to_try):
            is_fallback = model_idx > 0
            if is_fallback:
                logger.warning(
                    f"[investigation] Primary model failed; attempting fallback model [{model}] "
                    f"| correlation_id={correlation_id}"
                )

            for attempt in range(MAX_RETRIES + 1):
                try:
                    start_time = time.time()
                    content, usage = self._execute_chat_completion(
                        model=model,
                        system_prompt=system_prompt,
                        user_prompt=evidence_prompt,
                    )
                    latency_ms = (time.time() - start_time) * 1000

                    # Parse JSON
                    try:
                        raw_json = json.loads(content)
                    except json.JSONDecodeError as jde:
                        raise ValueError(f"Model [{model}] emitted non-parseable JSON: {jde}")

                    # Validate strictly against Pydantic schema
                    parsed_output = AIReasoningOutput.model_validate(raw_json)

                    logger.info(
                        f"[investigation] Successful reasoning generation with [{model}] "
                        f"in {latency_ms:.1f}ms | correlation_id={correlation_id}"
                    )
                    usage["latency_ms"] = latency_ms
                    usage["model"] = model
                    usage["is_fallback"] = is_fallback
                    return parsed_output, model, usage

                except groq.RateLimitError as rle:
                    last_error = f"RateLimitError on {model}: {rle}"
                    logger.warning(f"[investigation] {last_error} (attempt {attempt + 1}/{MAX_RETRIES + 1})")
                    if attempt < MAX_RETRIES:
                        time.sleep(BACKOFF_BASE_SECONDS * (2 ** attempt))
                except groq.APIConnectionError as ace:
                    last_error = f"APIConnectionError on {model}: {ace}"
                    logger.warning(f"[investigation] {last_error} (attempt {attempt + 1}/{MAX_RETRIES + 1})")
                    if attempt < MAX_RETRIES:
                        time.sleep(BACKOFF_BASE_SECONDS * (2 ** attempt))
                except (ValidationError, ValueError) as ve:
                    last_error = f"Schema validation error on {model}: {ve}"
                    logger.warning(f"[investigation] {last_error} (attempt {attempt + 1}/{MAX_RETRIES + 1})")
                    # On validation error, retry with slight temperature adjust or try fallback
                    if attempt < MAX_RETRIES:
                        time.sleep(1.0)
                except Exception as ex:
                    last_error = f"Unexpected error on {model}: {type(ex).__name__} - {ex}"
                    logger.error(f"[investigation] {last_error}")
                    break  # Break retry loop for permanent errors

                attempt_log.append({"model": model, "attempt": attempt + 1, "error": str(last_error)})

        raise AIInferenceError(
            f"Failed to generate structured investigation reasoning across all models: {last_error}",
            details={"attempt_log": attempt_log},
        )
