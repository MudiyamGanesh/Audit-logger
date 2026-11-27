"""Deterministic AI Finding Verification (Node G) - Grounding and Anti-Hallucination."""

import logging
from typing import Any, Dict, List, Set, Tuple

from .schemas import (
    AIReasoningOutput,
    FactualFinding,
    FindingCategory,
    NormalizedEvidence,
    VerificationStatus,
    VerifiedFinding,
)

logger = logging.getLogger("audit_logger_ml.investigation.verifier")


def verify_ai_findings(
    ai_output: AIReasoningOutput,
    normalized_evidence: List[NormalizedEvidence],
) -> Tuple[List[VerifiedFinding], Dict[str, Any]]:
    """
    Validates model output against collected evidence.
    For every factual claim:
    - Confirms that referenced evidence IDs exist.
    - Rejects references to missing records.
    - Rejects direct observations lacking any evidence citation.
    - Returns list of VerifiedFinding and summary statistics.
    """
    valid_evidence_ids: Set[str] = {ev.evidence_id for ev in normalized_evidence}
    evidence_by_id: Dict[str, NormalizedEvidence] = {ev.evidence_id: ev for ev in normalized_evidence}

    verified_findings: List[VerifiedFinding] = []
    stats = {
        "total_claims": len(ai_output.factual_findings),
        "verified_claims": 0,
        "unsupported_claims": 0,
        "hallucinated_id_count": 0,
        "grounding_ratio": 0.0,
    }

    for finding in ai_output.factual_findings:
        cited_ids = finding.cited_evidence_ids or []
        invalid_ids = [cid for cid in cited_ids if cid not in valid_evidence_ids]
        valid_cited_ids = [cid for cid in cited_ids if cid in valid_evidence_ids]

        if invalid_ids:
            stats["hallucinated_id_count"] += len(invalid_ids)
            logger.warning(
                f"[investigation.verifier] Finding [{finding.finding_id}] cited non-existent evidence IDs: {invalid_ids}"
            )
            verified_findings.append(
                VerifiedFinding(
                    finding_id=finding.finding_id,
                    description=finding.description,
                    category=finding.category,
                    cited_evidence_ids=valid_cited_ids,
                    verification_status=VerificationStatus.UNSUPPORTED,
                    verification_notes=f"Unsupported: model cited non-existent evidence IDs ({', '.join(invalid_ids)})",
                )
            )
            stats["unsupported_claims"] += 1

        elif not valid_cited_ids and finding.category == FindingCategory.DIRECT_OBSERVATION:
            verified_findings.append(
                VerifiedFinding(
                    finding_id=finding.finding_id,
                    description=finding.description,
                    category=finding.category,
                    cited_evidence_ids=[],
                    verification_status=VerificationStatus.UNSUPPORTED,
                    verification_notes="Unsupported: direct observation claim must cite at least one verified evidence ID",
                )
            )
            stats["unsupported_claims"] += 1

        else:
            # Finding cites valid evidence IDs
            verified_findings.append(
                VerifiedFinding(
                    finding_id=finding.finding_id,
                    description=finding.description,
                    category=finding.category,
                    cited_evidence_ids=valid_cited_ids,
                    verification_status=VerificationStatus.VERIFIED,
                    verification_notes="Verified against collected evidence records",
                )
            )
            stats["verified_claims"] += 1

    if stats["total_claims"] > 0:
        stats["grounding_ratio"] = round(stats["verified_claims"] / stats["total_claims"], 3)
    else:
        stats["grounding_ratio"] = 1.0

    return verified_findings, stats
