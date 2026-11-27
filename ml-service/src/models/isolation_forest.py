"""Isolation Forest anomaly detection wrapper with explainability and score calibration."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import numpy as np
from sklearn.ensemble import IsolationForest
from ..config import settings
from ..schemas.features import FEATURE_NAMES, FEATURE_DIM, FeatureVector
from ..schemas.anomaly import AnomalyPrediction, ContributingFactor, SeverityLevel
from .calibration import ScoreCalibrator
from ..core.exceptions import InvalidInputError


class IsolationForestModel:
    """Production-grade Isolation Forest model wrapper."""

    def __init__(
        self,
        model_name: str = settings.model_name,
        model_version: str = settings.model_version,
        feature_schema_version: str = settings.feature_schema_version,
        n_estimators: int = settings.n_estimators,
        max_samples: Any = settings.max_samples,
        contamination: float = settings.contamination,
        random_state: int = settings.random_state,
        calibrator: Optional[ScoreCalibrator] = None,
    ):
        self.model_name = model_name
        self.model_version = model_version
        self.feature_schema_version = feature_schema_version
        self.feature_dim = FEATURE_DIM
        self.n_estimators = n_estimators
        self.max_samples = max_samples
        self.contamination = contamination
        self.random_state = random_state

        self.model: Optional[IsolationForest] = None
        self.calibrator: ScoreCalibrator = calibrator or ScoreCalibrator()
        self.baseline_feature_means: Optional[np.ndarray] = None
        self.baseline_feature_stds: Optional[np.ndarray] = None
        self.is_trained: bool = False
        self.trained_at: Optional[datetime] = None

    def fit(self, X: np.ndarray) -> "IsolationForestModel":
        """Train Isolation Forest model on normalized baseline feature vectors."""
        X_arr = np.asarray(X, dtype=np.float64)

        if X_arr.ndim != 2:
            raise InvalidInputError(f"Input feature matrix must be 2-dimensional (samples, features), got ndim={X_arr.ndim}")

        if X_arr.shape[1] != self.feature_dim:
            raise InvalidInputError(
                f"Input feature matrix has {X_arr.shape[1]} features, but model expects exactly {self.feature_dim}"
            )

        if X_arr.shape[0] < 5:
            raise InvalidInputError(f"Insufficient training samples: got {X_arr.shape[0]}, need at least 5")

        # Initialize scikit-learn IsolationForest (bounded single-worker CPU usage)
        self.model = IsolationForest(
            n_estimators=self.n_estimators,
            max_samples=self.max_samples,
            contamination=self.contamination,
            random_state=self.random_state,
            bootstrap=False,
            n_jobs=1
        )

        self.model.fit(X_arr)

        # Baseline feature metrics for explainability / deviation analysis
        self.baseline_feature_means = np.mean(X_arr, axis=0)
        self.baseline_feature_stds = np.std(X_arr, axis=0)

        # Compute raw training scores and fit calibrator
        raw_train_scores = self.model.decision_function(X_arr)
        self.calibrator = ScoreCalibrator.fit_from_training_scores(
            raw_scores=raw_train_scores,
            baseline_feature_means=self.baseline_feature_means,
            baseline_feature_stds=self.baseline_feature_stds
        )

        self.is_trained = True
        self.trained_at = datetime.now(timezone.utc)
        return self

    def predict_vectors(
        self,
        vectors: List[FeatureVector]
    ) -> List[AnomalyPrediction]:
        """Run batch inference on a list of FeatureVector instances."""
        if not self.is_trained or self.model is None:
            raise InvalidInputError("Cannot run inference on an untrained model")

        if not vectors:
            return []

        X = np.array([v.feature_vector for v in vectors], dtype=np.float64)
        return self.predict_matrix(X, vectors=vectors)

    def predict_matrix(
        self,
        X: np.ndarray,
        vectors: Optional[List[FeatureVector]] = None
    ) -> List[AnomalyPrediction]:
        """Run inference on a raw numpy matrix."""
        if not self.is_trained or self.model is None:
            raise InvalidInputError("Cannot run inference on an untrained model")

        X_arr = np.asarray(X, dtype=np.float64)
        if X_arr.ndim != 2 or X_arr.shape[1] != self.feature_dim:
            raise InvalidInputError(f"Feature matrix must have shape (N, {self.feature_dim}), got {X_arr.shape}")

        raw_scores = self.model.decision_function(X_arr)
        model_preds = self.model.predict(X_arr)  # -1 (outlier) or 1 (inlier)

        results: List[AnomalyPrediction] = []
        now_utc = datetime.now(timezone.utc)

        for i in range(len(X_arr)):
            raw_score = float(raw_scores[i])
            is_model_outlier = bool(model_preds[i] == -1)

            calibrated_base_score = self.calibrator.calibrate(raw_score)

            # Supplementary deterministic security-risk signal (observable audit semantics)
            # Evaluates concentration of privileged mutations (ROLE_CHANGE, SUSPEND, INVITE, REVOKE_INVITATION, etc.)
            # Normal baseline activity exhibits 0 security mutations.
            # Routine benign administrative operations (1-2 mutations) have zero boost (security_risk_signal = 0.0).
            # Concentrated security bursts (>=3 mutations) contribute a graduated, bounded risk signal.
            f5_sec_mutations = float(X_arr[i][5])
            f0_actions = max(float(X_arr[i][0]), 1.0)
            mutation_ratio = f5_sec_mutations / f0_actions

            security_risk_signal = 0.0
            if f5_sec_mutations >= 3:
                security_risk_signal = min(
                    0.25,
                    (f5_sec_mutations - 2) * 0.025 * (0.5 + 0.5 * mutation_ratio)
                )

            # Combined anomaly score in [0.0, 1.0]
            anomaly_score = min(1.0, round(calibrated_base_score + security_risk_signal, 6))
            is_anomaly_severity, severity = self.calibrator.classify_severity(anomaly_score)

            # Combined anomaly determination: either calibrated score breaches threshold OR model flags outlier
            is_anomaly = is_anomaly_severity or (is_model_outlier and anomaly_score >= 0.40)
            if is_anomaly and severity is None:
                severity = SeverityLevel.LOW

            # Context from vector if supplied
            vec = vectors[i] if vectors and i < len(vectors) else None
            user_id = vec.user_id if vec else None
            window_start = vec.window_start if vec else now_utc
            window_end = vec.window_end if vec else now_utc
            evidence_ids = vec.metadata.get("evidence_ids", []) if vec else []

            # Compute contributing factors (top 3 feature deviations from baseline)
            contributing = self._compute_contributing_factors(X_arr[i])

            feature_dict = dict(zip(FEATURE_NAMES, [float(v) for v in X_arr[i]]))
            feature_snapshot = {
                "values": feature_dict,
                "contributing_factors": [c.model_dump() for c in contributing]
            }

            results.append(AnomalyPrediction(
                user_id=user_id,
                window_start=window_start,
                window_end=window_end,
                is_anomaly=is_anomaly,
                raw_score=round(raw_score, 6),
                anomaly_score=anomaly_score,
                severity=severity if is_anomaly else None,
                model_name=self.model_name,
                model_version=self.model_version,
                feature_snapshot=feature_snapshot,
                supporting_evidence=evidence_ids,
                metadata={
                    "is_model_outlier": is_model_outlier,
                    "calibrated_base_score": calibrated_base_score,
                    "security_risk_signal": round(security_risk_signal, 4),
                    "feature_schema_version": self.feature_schema_version,
                },
                detected_at=now_utc
            ))

        return results

    def _compute_contributing_factors(self, x_sample: np.ndarray, top_k: int = 3) -> List[ContributingFactor]:
        """Identify features with highest positive deviation from baseline."""
        if self.baseline_feature_means is None or self.baseline_feature_stds is None:
            return []

        deviations = []
        for j in range(self.feature_dim):
            mean_j = float(self.baseline_feature_means[j])
            std_j = max(float(self.baseline_feature_stds[j]), 1e-4)
            obs = float(x_sample[j])
            # Focus on elevated features that drive anomalies (deletions, failures, off-hours, etc.)
            z = (obs - mean_j) / std_j
            deviations.append((FEATURE_NAMES[j], obs, mean_j, z))

        # Sort descending by z-score
        deviations.sort(key=lambda item: item[3], reverse=True)

        factors = []
        for name, obs, mean_val, z in deviations[:top_k]:
            if z > 0.5:  # Noticeable positive deviation
                factors.append(ContributingFactor(
                    feature=name,
                    observed=round(obs, 4),
                    baseline_mean=round(mean_val, 4),
                    deviation_sigma=round(z, 2)
                ))

        return factors
