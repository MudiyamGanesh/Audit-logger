"""FastAPI application entry point for the Audit Logger ML Service."""

from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from .config import settings
from .core.logging import logger
from .core.exceptions import (
    MLServiceException,
    ml_service_exception_handler,
    validation_exception_handler,
    unhandled_exception_handler,
)
from .models.artifact_manager import ModelArtifactManager
from .api.health import router as health_router
from .api.features import router as features_router
from .api.train import router as train_router
from .api.predict import router as predict_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle manager."""
    logger.info(f"Starting Audit Logger ML Service v1.0.0 on {settings.host}:{settings.port}")
    logger.info(f"Environment: {settings.environment} | Model: {settings.model_name}")

    # Fail-closed startup check in production deployment
    if settings.environment == "production":
        secret = settings.ml_service_secret
        if not secret or len(secret) < 32 or secret in settings.KNOWN_INSECURE_SECRETS:
            raise RuntimeError(
                "ML Service startup aborted in production: ML_SERVICE_SECRET is missing, insecure, or unconfigured."
            )

    # Ensure artifact directory exists and attempt to load active model
    try:
        mgr = ModelArtifactManager()
        active_ver = mgr.get_active_version()
        if active_ver:
            model = mgr.load_model(active_ver)
            logger.info(f"Loaded active model version [{active_ver}] at startup")
        else:
            logger.info("No active model found in artifact directory. Service ready for training.")
    except Exception as e:
        logger.warning(f"Could not load initial active model: {e}")

    yield

    logger.info("Shutting down Audit Logger ML Service")


def create_app() -> FastAPI:
    """Create and configure FastAPI application instance."""
    app = FastAPI(
        title="Audit Logger ML Anomaly Detection Service",
        version="1.0.0",
        description="Independent Python FastAPI anomaly detection service utilizing scikit-learn Isolation Forest.",
        lifespan=lifespan,
    )

    # Request body size limit middleware (max 10MB to prevent DoS)
    @app.middleware("http")
    async def limit_request_size(request: Request, call_next):
        max_bytes = 10 * 1024 * 1024  # 10 MB
        content_length = request.headers.get("content-length")
        if content_length and int(content_length) > max_bytes:
            return JSONResponse(
                status_code=413,
                content={
                    "status": "error",
                    "error": {
                        "code": "PAYLOAD_TOO_LARGE",
                        "message": f"Request body exceeds maximum allowed size of {max_bytes} bytes",
                        "details": {}
                    }
                }
            )
        return await call_next(request)

    # CORS Middleware (constrained to local / trusted origins)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000", "http://localhost:5001"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Centralized Exception Handlers
    app.add_exception_handler(MLServiceException, ml_service_exception_handler)
    app.add_exception_handler(RequestValidationError, validation_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)

    # Mount Route Routers
    app.include_router(health_router)
    app.include_router(features_router)
    app.include_router(train_router)
    app.include_router(predict_router)

    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("src.main:app", host=settings.host, port=settings.port, reload=True)
