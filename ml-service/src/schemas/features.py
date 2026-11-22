"""Schemas for behavioral feature extraction and feature vectors."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator

# Authoritative 12-dimensional feature vector names in exact order
FEATURE_NAMES: List[str] = [
    "total_actions",
    "create_ratio",
    "update_ratio",
    "delete_ratio",
    "read_ratio",
    "security_mutation_count",
    "failed_auth_count",
    "off_hours_ratio",
    "weekend_ratio",
    "distinct_ip_count",
    "distinct_entities_count",
    "inter_arrival_variance",
]

FEATURE_DIM: int = len(FEATURE_NAMES)  # Exactly 12


class FeatureVector(BaseModel):
    """Represents an extracted sliding-window behavioral feature vector."""

    user_id: Optional[str] = Field(None, description="Actor profile UUID or entity ID")
    window_start: datetime = Field(..., description="Start of observation window")
    window_end: datetime = Field(..., description="End of observation window")
    activity_counts: Dict[str, int] = Field(default_factory=dict, description="Raw action frequency breakdown")
    feature_vector: List[float] = Field(..., description="12-dimensional numerical feature vector")
    metadata: Dict[str, Any] = Field(default_factory=dict, description="Window metadata and config")
    computed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @field_validator("feature_vector")
    @classmethod
    def validate_dimension(cls, v: List[float]) -> List[float]:
        if len(v) != FEATURE_DIM:
            raise ValueError(f"Feature vector must have exactly {FEATURE_DIM} dimensions, got {len(v)}")
        return v

    def to_feature_dict(self) -> Dict[str, float]:
        """Convert array vector to named dictionary."""
        return dict(zip(FEATURE_NAMES, self.feature_vector))


class ExtractFeaturesRequest(BaseModel):
    """Request payload for feature extraction."""

    events: List[Any] = Field(..., max_length=10000, description="List of raw audit log events (max 10,000)")
    window_hours: int = Field(1, description="Aggregation window size in hours (strictly 1 or 24)")
    user_id: Optional[str] = Field(None, description="Optional user filter")

    @field_validator("window_hours")
    @classmethod
    def validate_window_hours(cls, v: int) -> int:
        if v not in (1, 24):
            raise ValueError(f"window_hours must be strictly 1 or 24, got {v}")
        return v


class ExtractFeaturesResponse(BaseModel):
    """Response containing extracted feature vectors."""

    status: str = "success"
    features: List[FeatureVector]
    total_windows: int
    feature_dim: int = FEATURE_DIM
    feature_names: List[str] = FEATURE_NAMES
