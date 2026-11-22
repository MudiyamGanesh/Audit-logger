"""Feature extraction endpoints."""

from fastapi import APIRouter, Depends
from ..core.security import verify_internal_api_key
from ..schemas.audit import AuditEvent
from ..schemas.features import ExtractFeaturesRequest, ExtractFeaturesResponse, FEATURE_NAMES, FEATURE_DIM
from ..features.vectorizer import FeatureVectorizer

router = APIRouter(prefix="/api/v1/features", tags=["Feature Extraction"])


@router.post(
    "/extract",
    response_model=ExtractFeaturesResponse,
    summary="Extract 12D behavioral feature vectors from audit events",
    dependencies=[Depends(verify_internal_api_key)]
)
async def extract_features(request: ExtractFeaturesRequest):
    """
    Transform raw audit logs into normalized 12-dimensional feature vectors.
    Protected by internal service API key.
    """
    # Parse event dictionaries into validated AuditEvent instances
    audit_events = [
        e if isinstance(e, AuditEvent) else AuditEvent.model_validate(e)
        for e in request.events
    ]

    vectors = FeatureVectorizer.extract_from_events(
        events=audit_events,
        window_hours=request.window_hours,
        user_id_filter=request.user_id
    )

    return ExtractFeaturesResponse(
        status="success",
        features=vectors,
        total_windows=len(vectors),
        feature_dim=FEATURE_DIM,
        feature_names=FEATURE_NAMES
    )
