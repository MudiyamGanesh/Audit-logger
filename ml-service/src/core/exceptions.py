"""Centralized exception classes and FastAPI exception handlers."""

from typing import Any, Dict, Optional
from fastapi import Request, status
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from .logging import logger


class MLServiceException(Exception):
    """Base exception for all ML service errors."""

    def __init__(self, message: str, code: str = "ML_SERVICE_ERROR", status_code: int = 500, details: Optional[Dict[str, Any]] = None):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details or {}


class AuthenticationError(MLServiceException):
    """Raised when internal service authentication fails."""

    def __init__(self, message: str = "Invalid or missing internal service key", details: Optional[Dict[str, Any]] = None):
        super().__init__(message=message, code="UNAUTHORIZED", status_code=status.HTTP_401_UNAUTHORIZED, details=details)


class ModelNotFoundError(MLServiceException):
    """Raised when an active model artifact cannot be found."""

    def __init__(self, message: str = "No trained model artifact found", details: Optional[Dict[str, Any]] = None):
        super().__init__(message=message, code="MODEL_NOT_FOUND", status_code=status.HTTP_404_NOT_FOUND, details=details)


class IncompatibleModelError(MLServiceException):
    """Raised when a model's feature schema does not match current specifications."""

    def __init__(self, message: str = "Model feature schema incompatible", details: Optional[Dict[str, Any]] = None):
        super().__init__(message=message, code="INCOMPATIBLE_MODEL", status_code=status.HTTP_400_BAD_REQUEST, details=details)


class FeatureExtractionError(MLServiceException):
    """Raised when feature extraction fails on invalid or corrupt event records."""

    def __init__(self, message: str = "Failed to extract features from audit logs", details: Optional[Dict[str, Any]] = None):
        super().__init__(message=message, code="FEATURE_EXTRACTION_ERROR", status_code=status.HTTP_400_BAD_REQUEST, details=details)


class InvalidInputError(MLServiceException):
    """Raised when input parameters, vector dimensions, or data structures are invalid."""

    def __init__(self, message: str = "Invalid input data", details: Optional[Dict[str, Any]] = None):
        super().__init__(message=message, code="INVALID_INPUT", status_code=422, details=details)


async def ml_service_exception_handler(request: Request, exc: MLServiceException) -> JSONResponse:
    """Format custom ML service exceptions into standardized JSON responses."""
    logger.warning(f"ML Service Exception: [{exc.code}] {exc.message} - Path: {request.url.path}")
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "status": "error",
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details
            }
        }
    )


async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    """Format Pydantic request validation exceptions into standardized JSON, sanitizing raw input payload."""
    sanitized_errors = []
    for err in exc.errors():
        clean_err = {
            "type": err.get("type"),
            "loc": err.get("loc"),
            "msg": err.get("msg"),
        }
        # Stringify any context objects to ensure clean JSON serialization and eliminate input leaks
        if "ctx" in err and isinstance(err["ctx"], dict):
            clean_err["ctx"] = {k: str(v) for k, v in err["ctx"].items()}
        sanitized_errors.append(clean_err)

    logger.warning(f"Request validation error on {request.url.path}: {sanitized_errors}")
    return JSONResponse(
        status_code=422,
        content={
            "status": "error",
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request body validation failed",
                "details": sanitized_errors
            }
        }
    )


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all handler for unexpected internal exceptions."""
    logger.exception(f"Unhandled server error on {request.url.path}: {str(exc)}")
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "status": "error",
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred in the ML service",
                "details": {}
            }
        }
    )
