"""Stable score calibration and severity classification independent of batch composition."""

from typing import Any, Dict, Optional, Tuple
import numpy as np
from ..schemas.anomaly import SeverityLevel
from ..config import settings


class ScoreCalibrator:
    """
    Calibrates raw Isolation Forest scores into standardized [0.0, 1.0] anomaly scores.
    
    Calibration parameters (mu, sigma) are derived from the training baseline distribution
    and persisted with the model. This guarantees that:
    1. The transformation is 100% deterministic and stateless at inference time.
    2. Any vector evaluated alone yields the exact same score as in a batch of 10,000.
    3. Scores are directly comparable across disparate inference batches.
    """

    def __init__(
        self,
        mu: float = 0.0,
        sigma: float = 0.05,
        baseline_stats: Optional[Dict[str, Any]] = None,
        threshold_critical: float = settings.threshold_critical,
        threshold_high: float = settings.threshold_high,
        threshold_medium: float = settings.threshold_medium,
        threshold_low: float = settings.threshold_low,
    ):
        self.mu = float(mu)
        self.sigma = max(float(sigma), 1e-4)  # Prevent division by zero
        self.baseline_stats = baseline_stats or {}
        self.threshold_critical = threshold_critical
        self.threshold_high = threshold_high
        self.threshold_medium = threshold_medium
        self.threshold_low = threshold_low

    @classmethod
    def fit_from_training_scores(
        cls,
        raw_scores: np.ndarray,
        baseline_feature_means: Optional[np.ndarray] = None,
        baseline_feature_stds: Optional[np.ndarray] = None
    ) -> "ScoreCalibrator":
        """
        Fit calibration parameters from training distribution of normal activity raw scores.
        
        Isolation Forest raw scores (decision_function):
        - Normal instances have positive scores (typically +0.05 to +0.25).
        - Outliers/anomalies have negative scores (typically -0.05 to -0.40).
        
        We anchor the inflection point (mu) at the 5th percentile of normal scores (P05).
        At raw_score = P05, anomaly_score = 0.50 (medium anomaly boundary).
        """
        raw_scores = np.asarray(raw_scores, dtype=np.float64)

        if len(raw_scores) == 0:
            return cls(mu=0.0, sigma=0.05)

        p01 = float(np.percentile(raw_scores, 1.0))
        p05 = float(np.percentile(raw_scores, 5.0))
        p50 = float(np.percentile(raw_scores, 50.0))
        p95 = float(np.percentile(raw_scores, 95.0))
        mean_val = float(np.mean(raw_scores))
        std_val = float(np.std(raw_scores))

        # Anchor inflection point at 5th percentile of normal scores
        mu = p05
        # Spread parameter based on normal distribution standard deviation
        sigma = max(std_val * 0.8, 0.02)

        baseline_stats = {
            "p01": round(p01, 6),
            "p05": round(p05, 6),
            "p50": round(p50, 6),
            "p95": round(p95, 6),
            "mean": round(mean_val, 6),
            "std": round(std_val, 6),
            "samples_count": len(raw_scores)
        }

        if baseline_feature_means is not None:
            baseline_stats["feature_means"] = [round(float(m), 6) for m in baseline_feature_means]
        if baseline_feature_stds is not None:
            baseline_stats["feature_stds"] = [round(float(s), 6) for s in baseline_feature_stds]

        return cls(mu=mu, sigma=sigma, baseline_stats=baseline_stats)

    def calibrate(self, raw_score: float) -> float:
        """
        Transform a raw decision_function score into a continuous [0.0, 1.0] anomaly score.
        
        Formula:
            z = (mu - raw_score) / sigma
            anomaly_score = 1 / (1 + exp(-z))
        """
        # Clip z to prevent float overflow in exp
        z = np.clip((self.mu - raw_score) / self.sigma, -20.0, 20.0)
        calibrated = 1.0 / (1.0 + np.exp(-z))
        return round(float(np.clip(calibrated, 0.0, 1.0)), 6)

    def classify_severity(self, anomaly_score: float) -> Tuple[bool, Optional[SeverityLevel]]:
        """
        Map a calibrated anomaly score to discrete severity tiers and boolean detection flag.
        
        Threshold rules:
        - score >= 0.85: CRITICAL
        - 0.70 <= score < 0.85: HIGH
        - 0.55 <= score < 0.70: MEDIUM
        - 0.40 <= score < 0.55: LOW
        - score < 0.40: Normal (Omitted / None)
        """
        if anomaly_score >= self.threshold_critical:
            return True, SeverityLevel.CRITICAL
        elif anomaly_score >= self.threshold_high:
            return True, SeverityLevel.HIGH
        elif anomaly_score >= self.threshold_medium:
            return True, SeverityLevel.MEDIUM
        elif anomaly_score >= self.threshold_low:
            return True, SeverityLevel.LOW
        else:
            return False, None

    def to_dict(self) -> Dict[str, Any]:
        """Serialize calibration parameters to dictionary for artifact storage."""
        return {
            "mu": self.mu,
            "sigma": self.sigma,
            "threshold_critical": self.threshold_critical,
            "threshold_high": self.threshold_high,
            "threshold_medium": self.threshold_medium,
            "threshold_low": self.threshold_low,
            "baseline_stats": self.baseline_stats
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ScoreCalibrator":
        """Reconstruct calibrator from persisted dictionary."""
        return cls(
            mu=data.get("mu", 0.0),
            sigma=data.get("sigma", 0.05),
            baseline_stats=data.get("baseline_stats", {}),
            threshold_critical=data.get("threshold_critical", settings.threshold_critical),
            threshold_high=data.get("threshold_high", settings.threshold_high),
            threshold_medium=data.get("threshold_medium", settings.threshold_medium),
            threshold_low=data.get("threshold_low", settings.threshold_low),
        )
