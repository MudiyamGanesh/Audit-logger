"""Model training endpoint."""

import asyncio
from datetime import datetime, timezone
import numpy as np
from fastapi import APIRouter, Depends
from ..core.security import verify_internal_api_key
from ..schemas.audit import AuditEvent
from ..schemas.anomaly import TrainModelRequest, TrainModelResponse
from ..features.vectorizer import FeatureVectorizer
from ..models.isolation_forest import IsolationForestModel
from ..models.artifact_manager import ModelArtifactManager
from ..core.exceptions import InvalidInputError, MLServiceException
from ..config import settings

router = APIRouter(prefix="/api/v1/models", tags=["Model Lifecycle"])

# Global training lock to prevent race conditions and CPU exhaustion
_TRAINING_LOCK = asyncio.Lock()


@router.post(
    "/train",
    response_model=TrainModelResponse,
    summary="Train a new Isolation Forest model on baseline data",
    dependencies=[Depends(verify_internal_api_key)]
)
async def train_model(request: TrainModelRequest):
    """
    Train an Isolation Forest model using either raw audit events or pre-computed feature vectors.
    Computes calibration parameters from training data and saves artifact to storage.
    Enforces concurrency lock and offloads fitting to a background thread.
    """
    if _TRAINING_LOCK.locked():
        raise MLServiceException(
            message="Model training is already in progress. Concurrent training runs are prohibited.",
            code="CONCURRENT_TRAINING_CONFLICT",
            status_code=429
        )

    async with _TRAINING_LOCK:
        vectors = []

        if request.features:
            vectors = request.features
        elif request.events:
            audit_events = [
                e if isinstance(e, AuditEvent) else AuditEvent.model_validate(e)
                for e in request.events
            ]
            vectors = FeatureVectorizer.extract_from_events(audit_events, window_hours=1)
        else:
            raise InvalidInputError("Either 'events' or 'features' must be provided in the training request")

        if len(vectors) < 5:
            raise InvalidInputError(f"Insufficient training samples: got {len(vectors)}, need at least 5")

        X = np.array([v.feature_vector for v in vectors], dtype=np.float64)

        ver = request.model_version or f"v1.0.{int(datetime.now(timezone.utc).timestamp())}"
        model = IsolationForestModel(
            model_name=settings.model_name,
            model_version=ver,
            feature_schema_version=settings.feature_schema_version,
            n_estimators=request.n_estimators or settings.n_estimators,
            contamination=request.contamination or settings.contamination,
            random_state=request.random_state if request.random_state is not None else settings.random_state,
        )

        # Offload CPU-bound training to worker thread to keep asyncio event loop responsive
        await asyncio.to_thread(model.fit, X)

        # Persist artifact
        mgr = ModelArtifactManager()
        mgr.save_model(model, version=ver)

        return TrainModelResponse(
            status="success",
            model_name=model.model_name,
            model_version=ver,
            samples_trained=len(vectors),
            feature_dim=model.feature_dim,
            calibration_params=model.calibrator.to_dict(),
            trained_at=model.trained_at or datetime.now(timezone.utc)
        )
