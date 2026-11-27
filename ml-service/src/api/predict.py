"""Anomaly inference and model inspection endpoints."""

from typing import Any, Dict, List
from fastapi import APIRouter, Depends
from ..core.security import verify_internal_api_key
from ..schemas.audit import AuditEvent
from ..schemas.anomaly import PredictRequest, PredictResponse
from ..features.vectorizer import FeatureVectorizer
from ..models.artifact_manager import ModelArtifactManager
from ..core.exceptions import InvalidInputError, ModelNotFoundError

router = APIRouter(prefix="/api/v1/models", tags=["Inference & Diagnostics"])


@router.post(
    "/predict",
    response_model=PredictResponse,
    summary="Perform anomaly detection inference on feature vectors or events",
    dependencies=[Depends(verify_internal_api_key)]
)
async def predict_anomalies(request: PredictRequest):
    """
    Evaluate feature vectors or events using the specified (or active) model version.
    Returns calibrated anomaly scores, severity tiers, and top contributing feature factors.
    """
    mgr = ModelArtifactManager()

    if request.model_version:
        model = mgr.load_model(request.model_version)
    else:
        model = ModelArtifactManager.get_active_model()
        if model is None or not model.is_trained:
            active_version = mgr.get_active_version()
            if not active_version:
                raise ModelNotFoundError("No active model available for inference. Please train or load a model first.")
            model = mgr.load_model(active_version)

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
        raise InvalidInputError("Either 'events' or 'features' must be provided in the predict request")

    predictions = model.predict_vectors(vectors)
    anomalies_count = sum(1 for p in predictions if p.is_anomaly)

    return PredictResponse(
        status="success",
        model_name=model.model_name,
        model_version=model.model_version,
        total_evaluated=len(predictions),
        anomalies_detected_count=anomalies_count,
        predictions=predictions
    )


@router.get(
    "/active",
    summary="Get active model metadata",
    dependencies=[Depends(verify_internal_api_key)]
)
async def get_active_model_metadata():
    """Inspect active model metadata, hyperparameters, and calibration distribution."""
    mgr = ModelArtifactManager()
    model = ModelArtifactManager.get_active_model()

    if model is None or not model.is_trained:
        ver = mgr.get_active_version()
        if not ver:
            raise ModelNotFoundError("No active model found")
        model = mgr.load_model(ver)

    return {
        "status": "success",
        "model_name": model.model_name,
        "model_version": model.model_version,
        "feature_schema_version": model.feature_schema_version,
        "feature_dim": model.feature_dim,
        "is_trained": model.is_trained,
        "hyperparameters": {
            "n_estimators": model.n_estimators,
            "max_samples": model.max_samples,
            "contamination": model.contamination,
            "random_state": model.random_state,
        },
        "calibration": model.calibrator.to_dict(),
        "trained_at": model.trained_at.isoformat() if model.trained_at else None
    }


@router.get(
    "/list",
    summary="List all persisted models",
    dependencies=[Depends(verify_internal_api_key)]
)
async def list_persisted_models():
    """List all model artifacts saved in the artifact store."""
    mgr = ModelArtifactManager()
    return {
        "status": "success",
        "models": mgr.list_models()
    }
