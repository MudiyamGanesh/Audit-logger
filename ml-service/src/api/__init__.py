"""API route routers for the ML service."""

from .health import router as health_router
from .features import router as features_router
from .train import router as train_router
from .predict import router as predict_router

__all__ = ["health_router", "features_router", "train_router", "predict_router"]
