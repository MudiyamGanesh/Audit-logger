"""Configuration settings for ML Anomaly Detection Service."""

from pathlib import Path
from typing import ClassVar, Optional, Set
from dotenv import load_dotenv
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

load_dotenv()


class Settings(BaseSettings):
    """Application settings loaded from environment or .env file."""

    # Server Configuration
    host: str = "0.0.0.0"
    port: int = 8000
    environment: str = "development"
    log_level: str = "INFO"

    # Known insecure defaults rejected in all environments
    KNOWN_INSECURE_SECRETS: ClassVar[Set[str]] = {
        "development-internal-ml-secret-key-32chars",
        "secret",
        "changeme",
        "password",
        "admin",
        "12345678",
        "default",
    }

    # Internal Security Boundary (Shared secret with Express backend)
    # Must be explicitly configured via environment variable ML_SERVICE_SECRET.
    # Default is None to enforce fail-closed behavior if unconfigured.
    ml_service_secret: Optional[str] = None

    @field_validator("ml_service_secret")
    @classmethod
    def validate_secret_entropy(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            clean = v.strip()
            if len(clean) < 32:
                raise ValueError("ML_SERVICE_SECRET must be at least 32 characters in length")
            if clean in cls.KNOWN_INSECURE_SECRETS:
                raise ValueError("ML_SERVICE_SECRET cannot be a known default or insecure literal")
            return clean
        return None

    # Model & Feature Specification
    model_name: str = "IsolationForest"
    model_version: str = "v1.0.0"
    feature_schema_version: str = "1.0"
    feature_dim: int = 12

    # Isolation Forest Hyperparameters
    contamination: float = 0.05
    n_estimators: int = 100
    max_samples: str = "auto"
    random_state: int = 42

    # Severity Classification Thresholds (Continuous anomaly_score in [0.0, 1.0])
    threshold_critical: float = 0.85
    threshold_high: float = 0.70
    threshold_medium: float = 0.55
    threshold_low: float = 0.40

    # Model Artifact Storage Directory
    artifact_dir: Path = Path(__file__).resolve().parent.parent / "artifacts"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
