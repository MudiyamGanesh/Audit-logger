"""FastAPI router for LangGraph AI Incident Reasoning & Investigation."""

import logging
from fastapi import APIRouter, Depends, Header, HTTPException, status

from ..core.security import verify_internal_api_key
from ..investigation.graph import run_investigation
from ..investigation.schemas import InvestigationInput, InvestigationResult

logger = logging.getLogger("audit_logger_ml.api.investigation")

router = APIRouter(prefix="/api/v1/investigations", tags=["AI Investigation"])


@router.post(
    "/run",
    response_model=InvestigationResult,
    summary="Execute LangGraph AI incident investigation workflow",
    dependencies=[Depends(verify_internal_api_key)],
)
async def run_incident_investigation(
    payload: InvestigationInput,
    x_request_id: str = Header(default=None, alias="X-Request-Id"),
):
    """
    Executes the multi-stage LangGraph AI investigation pipeline (Nodes A through I)
    using Groq LLM inference, deterministic evidence correlation, and grounding verification.
    Protected by internal service API key.
    """
    if x_request_id:
        payload.correlation_id = x_request_id

    logger.info(
        f"[api.investigation] Starting investigation run for incident [{payload.incident.id}] "
        f"with {len(payload.evidence)} evidence records | correlation_id={x_request_id}"
    )

    try:
        result = run_investigation(payload)
        logger.info(
            f"[api.investigation] Investigation completed for incident [{payload.incident.id}] "
            f"status={result.status} execution_time={result.execution_time_ms:.1f}ms"
        )
        return result
    except Exception as ex:
        logger.error(
            f"[api.investigation] Unhandled exception during investigation run: {ex}",
            exc_info=True,
        )
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Investigation workflow failed: {str(ex)}",
        )
