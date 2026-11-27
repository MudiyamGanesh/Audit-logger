"""Pydantic schemas for Phase 5 AI Incident Reasoning and Investigation."""

from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


class IncidentSeverity(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class IncidentStatus(str, Enum):
    OPEN = "OPEN"
    IN_INVESTIGATION = "IN_INVESTIGATION"
    CONTAINED = "CONTAINED"
    RESOLVED = "RESOLVED"
    CLOSED = "CLOSED"


class IncidentCategory(str, Enum):
    UNAUTHORIZED_ACCESS = "UNAUTHORIZED_ACCESS"
    DATA_EXFILTRATION = "DATA_EXFILTRATION"
    SUSPICIOUS_MUTATION = "SUSPICIOUS_MUTATION"
    PRIVILEGE_ABUSE = "PRIVILEGE_ABUSE"
    RATE_ANOMALY = "RATE_ANOMALY"
    OTHER = "OTHER"


class EvidenceType(str, Enum):
    AUDIT_LOG = "AUDIT_LOG"
    ANOMALY_DETECTION = "ANOMALY_DETECTION"
    USER_FEATURE = "USER_FEATURE"
    DIFF_SNAPSHOT = "DIFF_SNAPSHOT"
    EXTERNAL_LOG = "EXTERNAL_LOG"


class FindingCategory(str, Enum):
    DIRECT_OBSERVATION = "DIRECT_OBSERVATION"
    SUPPORTED_INFERENCE = "SUPPORTED_INFERENCE"
    HYPOTHESIS = "HYPOTHESIS"


class VerificationStatus(str, Enum):
    VERIFIED = "VERIFIED"
    UNSUPPORTED = "UNSUPPORTED"
    REJECTED = "REJECTED"


class RawEvidenceItem(BaseModel):
    """Raw evidence record passed to the investigation pipeline."""
    evidence_type: EvidenceType
    source_record_id: str
    timestamp: Optional[datetime] = None
    actor_id: Optional[str] = None
    action: Optional[str] = None
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    ip_address: Optional[str] = None
    payload: Dict[str, Any] = Field(default_factory=dict)


class IncidentContext(BaseModel):
    """Metadata of the target incident under investigation."""
    id: str
    title: str
    description: str
    severity: IncidentSeverity
    status: IncidentStatus = IncidentStatus.OPEN
    category: IncidentCategory = IncidentCategory.OTHER
    assigned_to: Optional[str] = None
    created_at: Optional[datetime] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class NormalizedEvidence(BaseModel):
    """Normalized, canonical evidence item assigned a deterministic evidence ID."""
    evidence_id: str
    evidence_type: EvidenceType
    source_record_id: str
    timestamp: datetime
    actor_id: Optional[str] = None
    action: str
    summary: str
    snapshot: Dict[str, Any] = Field(default_factory=dict)


class CorrelationSummary(BaseModel):
    """Deterministic correlation metrics across the normalized evidence set."""
    total_events: int = 0
    distinct_actors: List[str] = Field(default_factory=list)
    distinct_ips: List[str] = Field(default_factory=list)
    distinct_entities: List[str] = Field(default_factory=list)
    earliest_event: Optional[datetime] = None
    latest_event: Optional[datetime] = None
    duration_seconds: float = 0.0
    action_frequencies: Dict[str, int] = Field(default_factory=dict)
    actor_timeline: Dict[str, List[str]] = Field(default_factory=dict)


class FactualFinding(BaseModel):
    """Individual factual claim emitted by the AI reasoning model."""
    finding_id: Optional[str] = None
    description: str
    category: FindingCategory = FindingCategory.SUPPORTED_INFERENCE
    cited_evidence_ids: List[str] = Field(default_factory=list)

    @field_validator("finding_id", mode="before")
    @classmethod
    def default_finding_id(cls, v: Any) -> str:
        if not v or not str(v).strip():
            import uuid
            return f"FND-{uuid.uuid4().hex[:8]}"
        return str(v).strip()

    @field_validator("category", mode="before")
    @classmethod
    def normalize_category(cls, v: Any) -> FindingCategory:
        if isinstance(v, str):
            v_upper = v.upper().replace(" ", "_").strip()
            for cat in FindingCategory:
                if cat.value == v_upper:
                    return cat
        return FindingCategory.SUPPORTED_INFERENCE


class VerifiedFinding(BaseModel):
    """Factual finding after deterministic evidence-grounding verification."""
    finding_id: str
    description: str
    category: FindingCategory
    cited_evidence_ids: List[str] = Field(default_factory=list)
    verification_status: VerificationStatus
    verification_notes: Optional[str] = None


class ThreatIndicator(BaseModel):
    """Indicator of Compromise (IoC) or suspicious pattern."""
    type: str = "SUSPICIOUS_PATTERN"
    value: str
    context: Optional[str] = ""

    @field_validator("value", mode="before")
    @classmethod
    def coerce_value_to_str(cls, v: Any) -> str:
        return str(v) if v is not None else ""

    @field_validator("context", mode="before")
    @classmethod
    def coerce_context(cls, v: Any) -> str:
        return str(v) if v is not None else ""


class AIReasoningOutput(BaseModel):
    """Structured response schema expected from the Groq LLM."""
    attack_pattern_or_hypothesis: str
    confidence_score: float = Field(ge=0.0, le=1.0)
    severity: IncidentSeverity
    factual_findings: List[FactualFinding] = Field(default_factory=list)
    root_cause_analysis: str
    threat_indicators: List[ThreatIndicator] = Field(default_factory=list)
    recommended_remediations: List[str] = Field(default_factory=list)
    uncertainties: List[str] = Field(default_factory=list)

    @field_validator("confidence_score", mode="before")
    @classmethod
    def normalize_confidence(cls, v: Any) -> float:
        try:
            val = float(v)
            if 1.0 < val <= 100.0:
                val = val / 100.0
            return max(0.0, min(1.0, val))
        except (ValueError, TypeError):
            return 0.5

    @field_validator("severity", mode="before")
    @classmethod
    def normalize_severity(cls, v: Any) -> IncidentSeverity:
        if isinstance(v, str):
            v_upper = v.upper().strip()
            for sev in IncidentSeverity:
                if sev.value == v_upper:
                    return sev
        return IncidentSeverity.MEDIUM

    @field_validator("factual_findings", mode="before")
    @classmethod
    def normalize_factual_findings(cls, v: Any) -> List[Any]:
        if not isinstance(v, list):
            return []
        normalized = []
        for idx, item in enumerate(v):
            if isinstance(item, str):
                normalized.append({
                    "finding_id": f"FND-0{idx+1}",
                    "description": item,
                    "category": "DIRECT_OBSERVATION",
                    "cited_evidence_ids": []
                })
            elif isinstance(item, dict):
                desc = item.get("description") or item.get("event") or item.get("finding") or item.get("claim") or str(item)
                normalized.append({
                    "finding_id": item.get("finding_id") or f"FND-0{idx+1}",
                    "description": desc,
                    "category": item.get("category") or "DIRECT_OBSERVATION",
                    "cited_evidence_ids": item.get("cited_evidence_ids") or []
                })
            else:
                normalized.append(item)
        return normalized

    @field_validator("threat_indicators", mode="before")
    @classmethod
    def normalize_threat_indicators(cls, v: Any) -> List[Any]:
        if not isinstance(v, list):
            return []
        normalized = []
        for item in v:
            if isinstance(item, str):
                normalized.append({
                    "type": "SUSPICIOUS_PATTERN",
                    "value": item,
                    "context": "Identified by AI reasoning"
                })
            elif isinstance(item, dict):
                val = item.get("value") or item.get("indicator") or item.get("name") or str(item)
                typ = item.get("type") or "SUSPICIOUS_PATTERN"
                ctx = item.get("context") or ""
                normalized.append({
                    "type": typ,
                    "value": val,
                    "context": ctx
                })
            else:
                normalized.append(item)
        return normalized


class InvestigationReportData(BaseModel):
    """Complete incident investigation report ready for persistence."""
    title: str
    summary: str
    detailed_findings: str
    root_cause_analysis: Optional[str] = None
    recommended_remediations: List[str] = Field(default_factory=list)
    threat_indicators: List[Dict[str, Any]] = Field(default_factory=list)


class InvestigationInput(BaseModel):
    """Input payload to start an investigation."""
    incident: IncidentContext
    evidence: List[RawEvidenceItem] = Field(default_factory=list)
    correlation_id: Optional[str] = None


class InvestigationResult(BaseModel):
    """Output payload from the LangGraph investigation workflow."""
    status: str  # COMPLETED | FAILED
    incident_id: str
    investigation_run_id: Optional[str] = None
    model_provider: str
    model_name: str
    workflow_version: str
    normalized_evidence: List[NormalizedEvidence] = Field(default_factory=list)
    verified_findings: List[VerifiedFinding] = Field(default_factory=list)
    report: Optional[InvestigationReportData] = None
    output_summary: Dict[str, Any] = Field(default_factory=dict)
    error_details: Optional[Dict[str, Any]] = None
    execution_time_ms: float = 0.0
