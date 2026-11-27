"""Report generation and synthesis (Node H) for Phase 5 AI Incident Investigation."""

from typing import Any, Dict, List, Optional

from .schemas import (
    AIReasoningOutput,
    CorrelationSummary,
    IncidentContext,
    InvestigationReportData,
    NormalizedEvidence,
    VerificationStatus,
    VerifiedFinding,
)


def generate_investigation_report(
    incident: IncidentContext,
    ai_output: AIReasoningOutput,
    verified_findings: List[VerifiedFinding],
    correlation: CorrelationSummary,
    evidence_list: List[NormalizedEvidence],
    model_name: str,
    workflow_version: str,
) -> InvestigationReportData:
    """
    Synthesizes verified findings, evidence correlation, and AI reasoning
    into a comprehensive, evidence-grounded incident investigation report.
    """
    title = f"AI Incident Investigation Report: {incident.title} [{incident.severity.value}]"

    # Human-readable concise summary without user IDs or UUIDs (Section 2)
    import re
    raw_hypothesis = (ai_output.attack_pattern_or_hypothesis or "Suspicious activity detected across audit records.").strip()
    clean_summary = re.sub(
        r'[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}',
        'user account',
        raw_hypothesis
    ).strip()
    if clean_summary and not clean_summary.endswith('.'):
        clean_summary += '.'
    summary = clean_summary

    # Clean and focused root cause analysis (Section 3)
    clean_root_cause = None
    if ai_output.root_cause_analysis:
        clean_root_cause = re.sub(
            r'[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}',
            'user account',
            ai_output.root_cause_analysis
        ).strip()
        clean_root_cause = re.sub(r'\(::1\)', 'internal network', clean_root_cause)

    # Short and clear Key Findings with minimal wording (Section 4)
    findings_sections = []
    if verified_findings:
        for f in verified_findings[:5]:
            desc = re.sub(
                r'[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}',
                'user account',
                f.description
            ).strip()
            if not desc.endswith('.'):
                desc += '.'
            category_title = f.category.value.replace('_', ' ').title()
            findings_sections.append(f"- **{f.finding_id} ({category_title}):** {desc}")
    else:
        findings_sections.append("- No anomalous operations confirmed.")

    detailed_findings_text = "\n".join(findings_sections)

    # Format threat indicators into JSON serializable list
    threat_indicators_list = [
        {"type": ti.type, "value": ti.value, "context": ti.context}
        for ti in ai_output.threat_indicators
    ]

    return InvestigationReportData(
        title=title,
        summary=summary,
        detailed_findings=detailed_findings_text,
        root_cause_analysis=clean_root_cause or ai_output.root_cause_analysis,
        recommended_remediations=ai_output.recommended_remediations or [
            "Review affected user accounts and rotate access tokens.",
            "Verify integrity of modified documents against recent snapshots.",
            "Inspect network origin IPs and update firewall allowlists."
        ],
        threat_indicators=threat_indicators_list,
    )
