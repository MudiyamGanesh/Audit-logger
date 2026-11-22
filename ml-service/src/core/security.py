"""Internal service authentication and security boundary."""

import hmac
from typing import Optional
from fastapi import Header, Depends
from ..config import settings
from .exceptions import AuthenticationError


async def verify_internal_api_key(
    x_internal_service_key: Optional[str] = Header(None, alias="X-Internal-Service-Key")
) -> str:
    """Validate internal service key using constant-time comparison to prevent timing attacks."""
    configured_secret = settings.ml_service_secret

    # Fail closed if server has no configured secret or secret is invalid
    if not configured_secret or len(configured_secret.strip()) < 32:
        raise AuthenticationError(
            message="Internal service authentication is unconfigured or unavailable. Access denied."
        )

    if not x_internal_service_key or not x_internal_service_key.strip():
        raise AuthenticationError(message="Missing required header: X-Internal-Service-Key")

    if not hmac.compare_digest(x_internal_service_key.strip(), configured_secret.strip()):
        raise AuthenticationError(message="Invalid internal service key provided")

    return x_internal_service_key
