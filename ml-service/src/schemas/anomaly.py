"""Schemas for ML model inference, score calibration, and anomaly outputs."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator
from .features import FeatureVector


class SeverityLevel(str, Enum):
    """Severity classification matching database chk_anomaly_severity constraint."""
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class AnomalyStatus(str, Enum):
    """Lifecycle status matching database chk_anomaly_status constraint."""
    DETECTED = "DETECTED"
    INVESTIGATING = "INVESTIGATING"
    CONFIRMED_INCIDENT = "CONFIRMED_INCIDENT"
    FALSE_POSITIVE = "FALSE_POSITIVE"
    RESOLVED = "RESOLVED"


class ContributingFactor(BaseModel):
    """Top feature deviation contributing to the anomaly score."""
    feature: str
    observed: float
    baseline_mean: Optional[float] = None
    deviation_sigma: Optional[float] = None


class AnomalyPrediction(BaseModel):
    """Comprehensive anomaly prediction output for a feature window."""

    user_id: Optional[str] = None
    window_start: datetime
    window_end: datetime
    is_anomaly: bool = Field(..., description="Whether the window breached detection threshold")
    raw_score: float = Field(..., description="Raw Isolation Forest decision function value")
    anomaly_score: float = Field(..., ge=0.0, le=1.0, description="Calibrated continuous score in [0.0, 1.0]")
    severity: Optional[SeverityLevel] = Field(None, description="Assigned severity tier if anomalous")
    model_name: str = "IsolationForest"
    model_version: str = "v1.0.0"
    feature_snapshot: Dict[str, Any] = Field(default_factory=dict, description="Feature values & contributing factors")
    supporting_evidence: List[str] = Field(default_factory=list, description="Referenced audit log UUIDs")
    metadata: Dict[str, Any] = Field(default_factory=dict)
    detected_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TrainModelRequest(BaseModel):
    """Request payload for model training."""

    events: Optional[List[Dict[str, Any]]] = Field(None, max_length=10000, description="Audit events to extract features from (max 10,000)")
    features: Optional[List[FeatureVector]] = Field(None, max_length=10000, description="Pre-extracted feature vectors for training (max 10,000)")
    contamination: Optional[float] = Field(None, ge=0.001, le=0.20, description="Expected anomaly fraction")
    n_estimators: Optional[int] = Field(None, ge=10, le=300, description="Number of isolation trees")
    random_state: Optional[int] = Field(None, description="Seed for deterministic training")
    model_version: Optional[str] = Field(
        None,
        pattern=r"^[a-zA-Z0-9_\-\.]{1,64}$",
        description="Optional version identifier (alphanumeric, dash, underscore, dot, max 64 chars)"
    )

    @field_validator("model_version")
    @classmethod
    def validate_model_version(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and (".." in v or "/" in v or "\\" in v):
            raise ValueError("model_version must not contain relative traversal sequences or slashes")
        return v


class TrainModelResponse(BaseModel):
    """Response containing training results and calibration metrics."""

    status: str = "success"
    model_name: str
    model_version: str
    samples_trained: int
    feature_dim: int
    calibration_params: Dict[str, Any]
    trained_at: datetime


class PredictRequest(BaseModel):
    """Request payload for anomaly inference."""

    events: Optional[List[Dict[str, Any]]] = Field(None, max_length=10000, description="Raw audit events to evaluate (max 10,000)")
    features: Optional[List[FeatureVector]] = Field(None, max_length=10000, description="Pre-extracted feature vectors to evaluate (max 10,000)")
    model_version: Optional[str] = Field(
        None,
        pattern=r"^[a-zA-Z0-9_\-\.]{1,64}$",
        description="Target model version (alphanumeric, dash, underscore, dot, max 64 chars)"
    )

    @field_validator("model_version")
    @classmethod
    def validate_model_version(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and (".." in v or "/" in v or "\\" in v):
            raise ValueError("model_version must not contain relative traversal sequences or slashes")
        return v


class PredictResponse(BaseModel):
    """Response containing anomaly predictions."""

    status: str = "success"
    model_name: str
    model_version: str
    total_evaluated: int
    anomalies_detected_count: int
    predictions: List[AnomalyPrediction]
