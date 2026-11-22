"""Configuration settings for ML Anomaly Detection Service."""

from pathlib import Path
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment or .env file."""

    # Server Configuration
    host: str = "0.0.0.0"
    port: int = 8000
    environment: str = "development"
    log_level: str = "INFO"

    # Internal Security Boundary (Shared secret with Express backend)
    ml_service_secret: str = "development-internal-ml-secret-key-32chars"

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
