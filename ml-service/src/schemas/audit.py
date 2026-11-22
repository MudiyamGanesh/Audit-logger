"""Schema for raw audit logs reflecting public.audit_logs structure."""

from datetime import datetime, timezone
from typing import Any, Dict, Optional, Set
from pydantic import BaseModel, Field, field_validator

# Actions currently emitted by backend (documents.js, auth.js)
BACKEND_EMITTED_ACTIONS: Set[str] = {
    "CREATE",
    "UPDATE",
    "SOFT_DELETE",
    "HARD_DELETE",
    "RESTORE",
    "ATTACHMENT_UPLOAD",
    "ATTACHMENT_DELETE",
    "INVITE",
    "REVOKE_INVITATION",
    "ACTIVATE",
    "SUSPEND",
    "REACTIVATE",
    "ROLE_CHANGE",
}

# Integration dependencies: actions planned for emission in future stages (e.g. read logging, auth gateway)
INTEGRATION_DEPENDENCY_ACTIONS: Set[str] = {
    "READ",
    "EXPORT",
    "LOGIN_SUCCESS",
    "LOGIN_FAILURE",
    "ACCESS_DENIED",
    "PERMISSION_CHANGE",
}


class AuditEvent(BaseModel):
    """Normalized audit log event representation matching public.audit_logs."""

    id: Optional[str] = None
    actor_id: Optional[str] = None
    actor_email_snapshot: Optional[str] = None
    actor_name_snapshot: Optional[str] = None
    actor_role_snapshot: Optional[str] = None
    action: str = Field(..., description="Action verb (e.g. CREATE, UPDATE, ROLE_CHANGE, etc.)")
    entity_type: str = Field(..., description="Target domain entity: documents, profiles, attachments, etc.")
    entity_id: Optional[str] = None
    old_data: Optional[Dict[str, Any]] = None
    new_data: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    correlation_id: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    timestamp: datetime = Field(..., description="UTC-aware timestamp of the event")

    @field_validator("timestamp")
    @classmethod
    def ensure_utc_timestamp(cls, v: datetime) -> datetime:
        """Enforce timezone-awareness; naive timestamps are explicitly localized to UTC."""
        if v.tzinfo is None:
            return v.replace(tzinfo=timezone.utc)
        return v.astimezone(timezone.utc)

    @field_validator("action")
    @classmethod
    def normalize_action(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("entity_type")
    @classmethod
    def normalize_entity_type(cls, v: str) -> str:
        return v.strip().lower()

    model_config = {
        "json_schema_extra": {
            "example": {
                "id": "11111111-2222-3333-4444-555555555555",
                "actor_id": "33333333-3333-4333-8333-333333333333",
                "actor_email_snapshot": "operator@organization.com",
                "actor_role_snapshot": "USER",
                "action": "UPDATE",
                "entity_type": "documents",
                "entity_id": "doc-uuid-1234",
                "ip_address": "192.168.1.100",
                "timestamp": "2026-11-22T10:15:30Z"
            }
        }
    }
