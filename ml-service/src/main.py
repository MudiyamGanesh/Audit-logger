"""FastAPI application entry point for the Audit Logger ML Service."""

from contextlib import asynccontextmanager
import re
import uuid
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from starlette.types import ASGIApp, Message, Receive, Scope, Send
from .config import settings
from .core.logging import correlation_id_var, logger
from .core.exceptions import (
    MLServiceException,
    ml_service_exception_handler,
    validation_exception_handler,
    unhandled_exception_handler,
)
from .models.artifact_manager import ModelArtifactManager
from .api.health import router as health_router
from .api.features import router as features_router
from .api.train import router as train_router
from .api.predict import router as predict_router
from .api.investigation import router as investigation_router


class RequestBodySizeLimitMiddleware:
    """Bound request bodies before they reach FastAPI routing or validation."""

    def __init__(self, app: ASGIApp, max_bytes: int = 10 * 1024 * 1024):
        self.app = app
        self.max_bytes = max_bytes

    async def _error_response(self, scope: Scope, receive: Receive, send: Send, status_code: int, code: str, message: str) -> None:
        response = JSONResponse(
            status_code=status_code,
            content={
                "status": "error",
                "error": {"code": code, "message": message, "details": {}},
            },
        )
        await response(scope, receive, send)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        content_lengths = [
            value for name, value in scope.get("headers", [])
            if name.lower() == b"content-length"
        ]
        if content_lengths:
            try:
                parsed_lengths = [int(value) for value in content_lengths]
            except ValueError:
                await self._error_response(scope, receive, send, 400, "INVALID_CONTENT_LENGTH", "Invalid Content-Length header")
                return
            if any(length < 0 for length in parsed_lengths) or len(set(parsed_lengths)) != 1:
                await self._error_response(scope, receive, send, 400, "INVALID_CONTENT_LENGTH", "Invalid Content-Length header")
                return
            if parsed_lengths[0] > self.max_bytes:
                await self._error_response(
                    scope, receive, send, 413, "PAYLOAD_TOO_LARGE",
                    f"Request body exceeds maximum allowed size of {self.max_bytes} bytes",
                )
                return

        # Read incrementally and stop on the first byte over the cap. The bytearray
        # can never grow beyond max_bytes; oversized streams are rejected before
        # FastAPI parses the request or invokes an endpoint.
        buffered_messages: list[Message] = []
        received_bytes = 0
        while True:
            message = await receive()
            if message["type"] == "http.disconnect":
                buffered_messages.append(message)
                break
            if message["type"] != "http.request":
                continue

            body_chunk = message.get("body", b"")
            if received_bytes + len(body_chunk) > self.max_bytes:
                await self._error_response(
                    scope, receive, send, 413, "PAYLOAD_TOO_LARGE",
                    f"Request body exceeds maximum allowed size of {self.max_bytes} bytes",
                )
                return

            received_bytes += len(body_chunk)
            buffered_messages.append(message)
            if not message.get("more_body", False):
                break

        message_index = 0

        async def replay_receive() -> Message:
            nonlocal message_index
            if message_index < len(buffered_messages):
                next_message = buffered_messages[message_index]
                message_index += 1
                return next_message
            return await receive()

        await self.app(scope, replay_receive, send)


class CorrelationIdMiddleware:
    """Propagate a validated Express request ID into ML service responses and logs."""

    _request_id_pattern = re.compile(r"^[A-Za-z0-9_-]{16,64}$")

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        header_value = next(
            (value.decode("latin-1") for name, value in scope.get("headers", []) if name.lower() == b"x-request-id"),
            "",
        )
        request_id = header_value.strip() if self._request_id_pattern.fullmatch(header_value.strip()) else str(uuid.uuid4())
        token = correlation_id_var.set(request_id)

        async def send_with_request_id(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                headers = [(name, value) for name, value in headers if name.lower() != b"x-request-id"]
                headers.append((b"x-request-id", request_id.encode("ascii")))
                message["headers"] = headers
            await send(message)

        try:
            await self.app(scope, receive, send_with_request_id)
        finally:
            correlation_id_var.reset(token)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle manager."""
    logger.info(f"Starting Audit Logger ML Service v1.0.0 on {settings.host}:{settings.port}")
    logger.info(f"Environment: {settings.environment} | Model: {settings.model_name}")

    # Fail-closed startup check in production deployment
    if settings.environment == "production":
        secret = settings.ml_service_secret
        if not secret or len(secret) < 32 or secret in settings.KNOWN_INSECURE_SECRETS:
            raise RuntimeError(
                "ML Service startup aborted in production: ML_SERVICE_SECRET is missing, insecure, or unconfigured."
            )

    # Ensure artifact directory exists and attempt to load active model
    try:
        mgr = ModelArtifactManager()
        active_ver = mgr.get_active_version()
        if active_ver:
            model = mgr.load_model(active_ver)
            logger.info(f"Loaded active model version [{active_ver}] at startup")
        else:
            logger.info("No active model found in artifact directory. Service ready for training.")
    except Exception as e:
        logger.warning(f"Could not load initial active model: {e}")

    yield

    logger.info("Shutting down Audit Logger ML Service")


def create_app() -> FastAPI:
    """Create and configure FastAPI application instance."""
    app = FastAPI(
        title="Audit Logger ML Anomaly Detection Service",
        version="1.0.0",
        description="Independent Python FastAPI anomaly detection service utilizing scikit-learn Isolation Forest.",
        lifespan=lifespan,
    )

    # Enforce the 10 MB cap on streamed request bytes, independently of headers.
    app.add_middleware(RequestBodySizeLimitMiddleware, max_bytes=10 * 1024 * 1024)

    # CORS Middleware (constrained to local / trusted origins)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000", "http://localhost:5001"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.add_middleware(CorrelationIdMiddleware)

    # Centralized Exception Handlers
    app.add_exception_handler(MLServiceException, ml_service_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)

    # Mount Route Routers
    app.include_router(health_router)
    app.include_router(features_router)
    app.include_router(train_router)
    app.include_router(predict_router)
    app.include_router(investigation_router)

    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("src.main:app", host=settings.host, port=settings.port, reload=True)
