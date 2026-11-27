"""Health and readiness check endpoints."""

from fastapi import APIRouter
from ..models.artifact_manager import ModelArtifactManager
from ..config import settings

router = APIRouter(tags=["Health & Diagnostics"])


@router.get("/health", summary="Basic service health probe")
async def health_check():
    """Unauthenticated health probe for load balancers and orchestrators."""
    return {
        "status": "healthy",
        "service": "audit-logger-ml",
        "version": "1.0.0",
        "environment": settings.environment
    }


@router.get("/ready", summary="Service readiness probe")
async def readiness_check():
    """Readiness probe checking model availability."""
    active_model = ModelArtifactManager.get_active_model()
    if active_model is None or not active_model.is_trained:
        # Check if an artifact exists on disk that can be loaded
        mgr = ModelArtifactManager()
        active_version = mgr.get_active_version()
        if active_version:
            try:
                active_model = mgr.load_model(active_version)
            except Exception:
                active_model = None

    is_ready = active_model is not None and active_model.is_trained
    return {
        "ready": is_ready,
        "service": "audit-logger-ml",
        "model": {
            "name": active_model.model_name if is_ready else None,
            "version": active_model.model_version if is_ready else None,
            "is_trained": is_ready,
            "feature_dim": active_model.feature_dim if is_ready else settings.feature_dim
        } if is_ready else None
    }
