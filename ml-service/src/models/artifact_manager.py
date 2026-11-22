"""Model artifact persistence, validation, and versioned artifact loading."""

import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional
import joblib
import numpy as np
from ..config import settings
from ..schemas.features import FEATURE_NAMES, FEATURE_DIM
from .isolation_forest import IsolationForestModel
from .calibration import ScoreCalibrator
from ..core.exceptions import ModelNotFoundError, IncompatibleModelError, InvalidInputError
from ..core.logging import logger

VERSION_PATTERN = re.compile(r"^[a-zA-Z0-9_\-\.]{1,64}$")


class ModelArtifactManager:
    """Manages local filesystem storage, metadata inspection, and artifact loading."""

    _active_model: Optional[IsolationForestModel] = None

    def __init__(self, artifact_dir: Optional[Path] = None):
        self.artifact_dir = Path(artifact_dir or settings.artifact_dir).resolve()
        self.artifact_dir.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def validate_version_identifier(version: str) -> None:
        """Enforce strict format and anti-path-traversal rules on version strings."""
        if not version or not isinstance(version, str):
            raise InvalidInputError("Model version identifier must be a non-empty string")
        if not VERSION_PATTERN.match(version) or ".." in version or "/" in version or "\\" in version:
            raise InvalidInputError(
                f"Invalid model version identifier '{version}'. Must match ^[a-zA-Z0-9_\\-\\.]{{1,64}}$ without directory traversal."
            )

    def resolve_safe_version_dir(self, version: str) -> Path:
        """Resolve artifact directory path and verify containment within artifact_dir."""
        self.validate_version_identifier(version)
        target_dir = (self.artifact_dir / version).resolve()
        try:
            target_dir.relative_to(self.artifact_dir)
        except ValueError:
            raise InvalidInputError(f"Path traversal detected: version '{version}' escapes artifact directory")
        return target_dir

    def save_model(
        self,
        model_wrapper: IsolationForestModel,
        version: Optional[str] = None
    ) -> Path:
        """Serialize model binary and metadata to versioned artifact folder."""
        if not model_wrapper.is_trained or model_wrapper.model is None:
            raise ValueError("Cannot persist an untrained model")

        ver = version or model_wrapper.model_version
        version_dir = self.resolve_safe_version_dir(ver)
        version_dir.mkdir(parents=True, exist_ok=True)

        model_path = version_dir / "model.joblib"
        metadata_path = version_dir / "metadata.json"

        # 1. Save scikit-learn binary
        joblib.dump(model_wrapper.model, model_path)

        # 2. Save comprehensive metadata
        metadata: Dict[str, Any] = {
            "model_name": model_wrapper.model_name,
            "model_version": ver,
            "feature_schema_version": model_wrapper.feature_schema_version,
            "feature_dim": model_wrapper.feature_dim,
            "feature_names": FEATURE_NAMES,
            "hyperparameters": {
                "n_estimators": model_wrapper.n_estimators,
                "max_samples": model_wrapper.max_samples,
                "contamination": model_wrapper.contamination,
                "random_state": model_wrapper.random_state,
            },
            "calibration": model_wrapper.calibrator.to_dict(),
            "baseline_feature_means": (
                [round(float(m), 6) for m in model_wrapper.baseline_feature_means]
                if model_wrapper.baseline_feature_means is not None else []
            ),
            "baseline_feature_stds": (
                [round(float(s), 6) for s in model_wrapper.baseline_feature_stds]
                if model_wrapper.baseline_feature_stds is not None else []
            ),
            "trained_at": model_wrapper.trained_at.isoformat() if model_wrapper.trained_at else None,
        }

        with open(metadata_path, "w", encoding="utf-8") as f:
            json.dump(metadata, f, indent=2)

        # Also write / update active pointer
        active_pointer = self.artifact_dir / "active.json"
        with open(active_pointer, "w", encoding="utf-8") as f:
            json.dump({"active_version": ver}, f, indent=2)

        ModelArtifactManager._active_model = model_wrapper
        logger.info(f"Model artifact [{ver}] persisted successfully to {version_dir}")
        return version_dir

    def load_model(self, version: Optional[str] = None) -> IsolationForestModel:
        """Load and validate a persisted model artifact."""
        ver = version or self.get_active_version()
        if not ver:
            raise ModelNotFoundError("No active model version configured or found in storage")

        version_dir = self.resolve_safe_version_dir(ver)
        model_path = version_dir / "model.joblib"
        metadata_path = version_dir / "metadata.json"

        if not model_path.exists() or not metadata_path.exists():
            raise ModelNotFoundError(f"Model artifact [{ver}] does not exist at {version_dir}")

        with open(metadata_path, "r", encoding="utf-8") as f:
            metadata = json.load(f)

        # Schema compatibility guards
        loaded_schema = metadata.get("feature_schema_version")
        if loaded_schema != settings.feature_schema_version:
            raise IncompatibleModelError(
                f"Model [{ver}] has feature schema version '{loaded_schema}', but service requires '{settings.feature_schema_version}'"
            )

        loaded_dim = metadata.get("feature_dim")
        if loaded_dim != FEATURE_DIM:
            raise IncompatibleModelError(
                f"Model [{ver}] expects {loaded_dim} features, but service expects {FEATURE_DIM}"
            )

        # Reconstruct calibrator
        calibrator_data = metadata.get("calibration", {})
        calibrator = ScoreCalibrator.from_dict(calibrator_data)

        # Load scikit-learn model binary
        sklearn_model = joblib.load(model_path)

        hp = metadata.get("hyperparameters", {})
        wrapper = IsolationForestModel(
            model_name=metadata.get("model_name", settings.model_name),
            model_version=ver,
            feature_schema_version=loaded_schema,
            n_estimators=hp.get("n_estimators", settings.n_estimators),
            max_samples=hp.get("max_samples", settings.max_samples),
            contamination=hp.get("contamination", settings.contamination),
            random_state=hp.get("random_state", settings.random_state),
            calibrator=calibrator,
        )

        wrapper.model = sklearn_model
        wrapper.is_trained = True
        if metadata.get("baseline_feature_means"):
            wrapper.baseline_feature_means = np.array(metadata["baseline_feature_means"], dtype=np.float64)
        if metadata.get("baseline_feature_stds"):
            wrapper.baseline_feature_stds = np.array(metadata["baseline_feature_stds"], dtype=np.float64)

        ModelArtifactManager._active_model = wrapper
        logger.info(f"Model [{ver}] successfully loaded into memory")
        return wrapper

    def get_active_version(self) -> Optional[str]:
        """Read the active model version from active.json pointer."""
        pointer_path = self.artifact_dir / "active.json"
        if pointer_path.exists():
            try:
                with open(pointer_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    return data.get("active_version")
            except Exception as e:
                logger.warning(f"Failed to read active model pointer: {e}")

        # Fallback: scan for any directory in artifact_dir matching safe version pattern
        dirs = [
            d.name for d in self.artifact_dir.iterdir()
            if d.is_dir() and VERSION_PATTERN.match(d.name) and (d / "model.joblib").exists()
        ]
        return sorted(dirs)[-1] if dirs else None

    @classmethod
    def get_active_model(cls) -> Optional[IsolationForestModel]:
        """Return the current in-memory active model."""
        return cls._active_model

    @classmethod
    def set_active_model(cls, model: IsolationForestModel) -> None:
        """Explicitly set the in-memory active model."""
        cls._active_model = model

    def list_models(self) -> List[Dict[str, Any]]:
        """List all available models in the artifact store."""
        models = []
        for d in self.artifact_dir.iterdir():
            if d.is_dir() and VERSION_PATTERN.match(d.name) and (d / "metadata.json").exists():
                try:
                    with open(d / "metadata.json", "r", encoding="utf-8") as f:
                        meta = json.load(f)
                        models.append(meta)
                except Exception as e:
                    logger.warning(f"Error reading model metadata in {d}: {e}")
        return models
