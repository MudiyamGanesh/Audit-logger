"""Schemas for ML model inference, score calibration, and anomaly outputs."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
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

    events: Optional[List[Dict[str, Any]]] = Field(None, description="Audit events to extract features from")
    features: Optional[List[FeatureVector]] = Field(None, description="Pre-extracted feature vectors for training")
    contamination: Optional[float] = Field(None, ge=0.001, le=0.5, description="Expected anomaly fraction")
    n_estimators: Optional[int] = Field(None, ge=10, le=500, description="Number of isolation trees")
    random_state: Optional[int] = Field(None, description="Seed for deterministic training")
    model_version: Optional[str] = Field(None, description="Optional version identifier")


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

    events: Optional[List[Dict[str, Any]]] = Field(None, description="Raw audit events to evaluate")
    features: Optional[List[FeatureVector]] = Field(None, description="Pre-extracted feature vectors to evaluate")
    model_version: Optional[str] = Field(None, description="Target model version (or active model by default)")


class PredictResponse(BaseModel):
    """Response containing anomaly predictions."""

    status: str = "success"
    model_name: str
    model_version: str
    total_evaluated: int
    anomalies_detected_count: int
    predictions: List[AnomalyPrediction]
