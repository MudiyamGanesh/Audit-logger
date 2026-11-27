"""Evidence normalization, deterministic correlation, and pre-LLM verification."""

from datetime import datetime, timezone
import hashlib
from typing import Dict, List, Optional, Tuple

from .schemas import (
    CorrelationSummary,
    EvidenceType,
    NormalizedEvidence,
    RawEvidenceItem,
)


def _generate_evidence_id(evidence_type: EvidenceType, source_id: str, index: int) -> str:
    """Generates a short, deterministic, collision-resistant evidence ID."""
    prefix_map = {
        EvidenceType.AUDIT_LOG: "AUD",
        EvidenceType.ANOMALY_DETECTION: "ANOM",
        EvidenceType.USER_FEATURE: "FEAT",
        EvidenceType.DIFF_SNAPSHOT: "DIFF",
        EvidenceType.EXTERNAL_LOG: "EXT",
    }
    type_code = prefix_map.get(evidence_type, "EVD")
    raw_hash = hashlib.sha256(f"{evidence_type.value}:{source_id}:{index}".encode("utf-8")).hexdigest()[:8]
    return f"EVD-{type_code}-{raw_hash.upper()}"


def normalize_evidence(raw_items: List[RawEvidenceItem]) -> List[NormalizedEvidence]:
    """
    Normalizes raw evidence items into uniform, chronologically ordered NormalizedEvidence objects
    with unique deterministic IDs.
    """
    normalized: List[NormalizedEvidence] = []

    for index, item in enumerate(raw_items):
        ev_id = _generate_evidence_id(item.evidence_type, item.source_record_id, index)

        # Ensure timezone-aware timestamp
        ts = item.timestamp or datetime.now(timezone.utc)
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)

        # Generate readable summary
        action = item.action or (item.payload.get("action") if isinstance(item.payload, dict) else "UNKNOWN_ACTION")
        actor = item.actor_id or "anonymous"
        entity = item.entity_type or "system"

        if item.evidence_type == EvidenceType.ANOMALY_DETECTION:
            score = item.payload.get("anomaly_score", "N/A")
            severity = item.payload.get("severity", "UNKNOWN")
            model = item.payload.get("model_name", "ML")
            summary = f"Anomaly detected by {model} (Score: {score}, Severity: {severity}) for actor {actor}"
        elif item.evidence_type == EvidenceType.USER_FEATURE:
            win_start = item.payload.get("window_start", "N/A")
            summary = f"Hourly feature vector computed for window {win_start} for actor {actor}"
        elif item.evidence_type == EvidenceType.DIFF_SNAPSHOT:
            summary = f"Diff snapshot captured for {entity} {item.entity_id or ''} by actor {actor}"
        else:
            summary = f"Audit event {action} on {entity} by actor {actor}"
            if item.ip_address:
                summary += f" from IP {item.ip_address}"

        snapshot = dict(item.payload or {})
        if item.ip_address and "ip_address" not in snapshot:
            snapshot["ip_address"] = item.ip_address
        if item.entity_type and "entity_type" not in snapshot:
            snapshot["entity_type"] = item.entity_type
        if item.entity_id and "entity_id" not in snapshot:
            snapshot["entity_id"] = item.entity_id

        normalized.append(
            NormalizedEvidence(
                evidence_id=ev_id,
                evidence_type=item.evidence_type,
                source_record_id=item.source_record_id,
                timestamp=ts,
                actor_id=item.actor_id,
                action=str(action),
                summary=summary,
                snapshot=snapshot,
            )
        )

    # Sort strictly chronologically
    normalized.sort(key=lambda ev: ev.timestamp)
    return normalized


def correlate_evidence(evidence_list: List[NormalizedEvidence]) -> CorrelationSummary:
    """Computes deterministic correlation across normalized evidence items."""
    if not evidence_list:
        return CorrelationSummary()

    actors = set()
    ips = set()
    entities = set()
    action_counts: Dict[str, int] = {}
    actor_timeline: Dict[str, List[str]] = {}

    for ev in evidence_list:
        if ev.actor_id:
            actors.add(ev.actor_id)
            actor_timeline.setdefault(ev.actor_id, []).append(ev.evidence_id)
        
        # Check snapshot for ip_address or entity
        ip = ev.snapshot.get("ip_address")
        if ip:
            ips.add(str(ip))
        
        ent = ev.snapshot.get("entity_id") or ev.snapshot.get("entity_type")
        if ent:
            entities.add(str(ent))

        action_counts[ev.action] = action_counts.get(ev.action, 0) + 1

    earliest = evidence_list[0].timestamp
    latest = evidence_list[-1].timestamp
    duration = (latest - earliest).total_seconds()

    return CorrelationSummary(
        total_events=len(evidence_list),
        distinct_actors=sorted(list(actors)),
        distinct_ips=sorted(list(ips)),
        distinct_entities=sorted(list(entities)),
        earliest_event=earliest,
        latest_event=latest,
        duration_seconds=duration,
        action_frequencies=action_counts,
        actor_timeline=actor_timeline,
    )


def verify_evidence_integrity(evidence_list: List[NormalizedEvidence]) -> Tuple[bool, List[str]]:
    """
    Deterministic Pre-LLM Verification (Node E).
    Validates evidence completeness, well-formedness, and schema adherence.
    """
    errors: List[str] = []

    if not evidence_list:
        errors.append("Evidence collection is empty. Cannot investigate an incident with zero evidence.")
        return False, errors

    has_anchor = any(
        ev.evidence_type in (EvidenceType.ANOMALY_DETECTION, EvidenceType.AUDIT_LOG)
        for ev in evidence_list
    )
    if not has_anchor:
        errors.append("Evidence collection lacks anchor records (must contain at least one AUDIT_LOG or ANOMALY_DETECTION).")

    for ev in evidence_list:
        if not ev.evidence_id or not ev.evidence_id.startswith("EVD-"):
            errors.append(f"Invalid evidence identifier: {ev.evidence_id}")
        if not ev.source_record_id:
            errors.append(f"Missing source_record_id for evidence {ev.evidence_id}")

    return len(errors) == 0, errors
