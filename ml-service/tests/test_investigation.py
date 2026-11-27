"""Tests for Phase 5 LangGraph AI Incident Reasoning & Investigation Subsystem."""

from datetime import datetime, timezone
import json
import os
from unittest.mock import MagicMock, patch
import pytest
from fastapi.testclient import TestClient

from src.main import app
from src.investigation.evidence import (
    correlate_evidence,
    normalize_evidence,
    verify_evidence_integrity,
)
from src.investigation.graph import (
    create_investigation_graph,
    run_investigation,
)
from src.investigation.provider import (
    AIInferenceError,
    DEFAULT_FALLBACK_MODEL,
    DEFAULT_PRIMARY_MODEL,
    GroqProvider,
)
from src.investigation.report import generate_investigation_report
from src.investigation.schemas import (
    AIReasoningOutput,
    EvidenceType,
    FactualFinding,
    FindingCategory,
    IncidentCategory,
    IncidentContext,
    IncidentSeverity,
    IncidentStatus,
    InvestigationInput,
    RawEvidenceItem,
    VerificationStatus,
    VerifiedFinding,
)
from src.investigation.verifier import verify_ai_findings


@pytest.fixture
def sample_incident() -> IncidentContext:
    return IncidentContext(
        id="11111111-2222-3333-4444-555555555555",
        title="Unauthorized Document Exfiltration Spree",
        description="Actor deleted 45 documents and downloaded 20 attachments in 10 minutes",
        severity=IncidentSeverity.HIGH,
        status=IncidentStatus.OPEN,
        category=IncidentCategory.DATA_EXFILTRATION,
        created_at=datetime.now(timezone.utc),
    )


@pytest.fixture
def sample_raw_evidence() -> list[RawEvidenceItem]:
    now = datetime.now(timezone.utc)
    return [
        RawEvidenceItem(
            evidence_type=EvidenceType.ANOMALY_DETECTION,
            source_record_id="anom-001",
            timestamp=now,
            actor_id="actor-alice-uuid",
            action="ANOMALY_DETECTED",
            payload={"anomaly_score": 0.92, "severity": "HIGH", "model_name": "IsolationForest"},
        ),
        RawEvidenceItem(
            evidence_type=EvidenceType.AUDIT_LOG,
            source_record_id="audit-001",
            timestamp=now,
            actor_id="actor-alice-uuid",
            action="DOCUMENT_DELETE",
            entity_type="documents",
            entity_id="doc-123",
            ip_address="198.51.100.42",
            payload={"filename": "quarterly_budget.xlsx"},
        ),
        RawEvidenceItem(
            evidence_type=EvidenceType.AUDIT_LOG,
            source_record_id="audit-002",
            timestamp=now,
            actor_id="actor-alice-uuid",
            action="ATTACHMENT_DOWNLOAD",
            entity_type="document_attachments",
            entity_id="att-456",
            ip_address="198.51.100.42",
            payload={"size_bytes": 10485760},
        ),
    ]


def test_evidence_normalization_and_correlation(sample_raw_evidence):
    """Test Node C and Node D evidence transformation and deterministic metrics."""
    normalized = normalize_evidence(sample_raw_evidence)
    assert len(normalized) == 3
    assert all(ev.evidence_id.startswith("EVD-") for ev in normalized)

    # Check deterministic ID format
    assert normalized[0].evidence_id.startswith("EVD-ANOM-")
    assert normalized[1].evidence_id.startswith("EVD-AUD-")

    # Correlate
    correlation = correlate_evidence(normalized)
    assert correlation.total_events == 3
    assert correlation.distinct_actors == ["actor-alice-uuid"]
    assert "198.51.100.42" in correlation.distinct_ips
    assert correlation.action_frequencies.get("DOCUMENT_DELETE") == 1
    assert correlation.action_frequencies.get("ATTACHMENT_DOWNLOAD") == 1


def test_deterministic_pre_verification(sample_raw_evidence):
    """Test Node E pre-LLM evidence integrity checks."""
    normalized = normalize_evidence(sample_raw_evidence)
    is_valid, errors = verify_evidence_integrity(normalized)
    assert is_valid is True
    assert len(errors) == 0

    # Test empty evidence rejection
    empty_valid, empty_errors = verify_evidence_integrity([])
    assert empty_valid is False
    assert "empty" in empty_errors[0].lower()


def test_finding_verifier_grounding(sample_raw_evidence):
    """Test Node G anti-hallucination verification against cited evidence IDs."""
    normalized = normalize_evidence(sample_raw_evidence)
    valid_id_1 = normalized[0].evidence_id
    valid_id_2 = normalized[1].evidence_id

    # Simulated model output with one grounded finding and one hallucinated finding
    ai_output = AIReasoningOutput(
        attack_pattern_or_hypothesis="Malicious Insider Exfiltration",
        confidence_score=0.88,
        severity=IncidentSeverity.HIGH,
        factual_findings=[
            FactualFinding(
                finding_id="FND-01",
                description="Actor deleted confidential financial spreadsheet.",
                category=FindingCategory.DIRECT_OBSERVATION,
                cited_evidence_ids=[valid_id_2],
            ),
            FactualFinding(
                finding_id="FND-02",
                description="Actor escalated privileges using root backdoor.",
                category=FindingCategory.DIRECT_OBSERVATION,
                cited_evidence_ids=["EVD-AUD-HALLUCINATED99"],
            ),
        ],
        root_cause_analysis="Compromised user credentials utilized from external IP.",
        threat_indicators=[],
        recommended_remediations=["Revoke actor session."],
        uncertainties=["Source VPN log unavailable."],
    )

    verified, stats = verify_ai_findings(ai_output, normalized)
    assert len(verified) == 2
    assert stats["verified_claims"] == 1
    assert stats["unsupported_claims"] == 1
    assert stats["hallucinated_id_count"] == 1

    # First finding must be VERIFIED
    assert verified[0].finding_id == "FND-01"
    assert verified[0].verification_status == VerificationStatus.VERIFIED

    # Second finding must be UNSUPPORTED
    assert verified[1].finding_id == "FND-02"
    assert verified[1].verification_status == VerificationStatus.UNSUPPORTED
    assert "non-existent evidence" in verified[1].verification_notes


def test_report_generation(sample_incident, sample_raw_evidence):
    """Test Node H structured report formatting."""
    normalized = normalize_evidence(sample_raw_evidence)
    correlation = correlate_evidence(normalized)

    ai_output = AIReasoningOutput(
        attack_pattern_or_hypothesis="Rapid Document Exfiltration",
        confidence_score=0.95,
        severity=IncidentSeverity.CRITICAL,
        factual_findings=[
            FactualFinding(
                finding_id="FND-01",
                description="Mass deletion detected.",
                category=FindingCategory.DIRECT_OBSERVATION,
                cited_evidence_ids=[normalized[0].evidence_id],
            )
        ],
        root_cause_analysis="Credential theft",
        threat_indicators=[],
        recommended_remediations=["Isolate host"],
        uncertainties=[],
    )
    verified, _ = verify_ai_findings(ai_output, normalized)

    report = generate_investigation_report(
        incident=sample_incident,
        ai_output=ai_output,
        verified_findings=verified,
        correlation=correlation,
        evidence_list=normalized,
        model_name="qwen/qwen3.8-27b",
        workflow_version="v1.0.0",
    )

    assert sample_incident.title in report.title
    assert "Rapid Document Exfiltration" in report.summary
    assert "FND-01" in report.detailed_findings
    assert report.root_cause_analysis == "Credential theft"
    assert len(report.recommended_remediations) > 0


def test_groq_provider_fallback_mechanism():
    """Test that GroqProvider falls back to backup model when primary fails."""
    provider = GroqProvider(api_key="gsk_dummy_test_key_minimum_length_for_groq_client_here")

    mock_success_response = {
        "attack_pattern_or_hypothesis": "Test Attack",
        "confidence_score": 0.85,
        "severity": "HIGH",
        "factual_findings": [],
        "root_cause_analysis": "Test Root Cause",
        "threat_indicators": [],
        "recommended_remediations": [],
        "uncertainties": [],
    }

    # Simulate primary model failing and fallback model succeeding
    def fake_chat(model, system_prompt, user_prompt, temperature=0.2):
        if model == provider.primary_model:
            raise ValueError(f"Simulated failure on primary model {model}")
        return json.dumps(mock_success_response), {"prompt_tokens": 50, "completion_tokens": 50}

    with patch.object(provider, "_execute_chat_completion", side_effect=fake_chat):
        parsed, model_used, usage = provider.generate_investigation_reasoning(
            system_prompt="sys",
            evidence_prompt="ev",
            correlation_id="test-corr-id",
        )
        assert model_used == provider.fallback_model
        assert usage["is_fallback"] is True
        assert parsed.attack_pattern_or_hypothesis == "Test Attack"


def test_langgraph_full_workflow_execution(sample_incident, sample_raw_evidence):
    """Test full LangGraph StateGraph execution with mocked LLM reasoning."""
    normalized = normalize_evidence(sample_raw_evidence)
    valid_ev_id = normalized[0].evidence_id

    mock_llm_output = AIReasoningOutput(
        attack_pattern_or_hypothesis="Insider Data Destruction",
        confidence_score=0.91,
        severity=IncidentSeverity.HIGH,
        factual_findings=[
            FactualFinding(
                finding_id="FND-01",
                description="Anomaly score was 0.92 indicating extreme activity.",
                category=FindingCategory.DIRECT_OBSERVATION,
                cited_evidence_ids=[valid_ev_id],
            )
        ],
        root_cause_analysis="Compromised session token",
        threat_indicators=[],
        recommended_remediations=["Disable account"],
        uncertainties=[],
    )

    with patch("src.investigation.graph.GroqProvider") as MockProviderCls:
        mock_instance = MockProviderCls.return_value
        mock_instance.generate_investigation_reasoning.return_value = (
            mock_llm_output,
            "qwen/qwen3.8-27b",
            {"prompt_tokens": 100, "completion_tokens": 80},
        )

        input_data = InvestigationInput(
            incident=sample_incident,
            evidence=sample_raw_evidence,
            correlation_id="corr-test-123",
        )
        result = run_investigation(input_data)

        assert result.status == "COMPLETED"
        assert result.incident_id == sample_incident.id
        assert len(result.normalized_evidence) == 3
        assert len(result.verified_findings) == 1
        assert result.verified_findings[0].verification_status == VerificationStatus.VERIFIED
        assert result.report is not None
        assert result.report.root_cause_analysis == "Compromised session token"


def test_api_endpoint_auth_and_execution(test_client, auth_headers, sample_incident, sample_raw_evidence):
    """Test FastAPI /api/v1/investigations/run endpoint auth enforcement and response contract."""
    client = test_client

    payload = {
        "incident": sample_incident.model_dump(mode="json"),
        "evidence": [ev.model_dump(mode="json") for ev in sample_raw_evidence],
    }

    # 1. Unauthenticated request without secret must be 401
    resp_unauth = client.post("/api/v1/investigations/run", json=payload)
    assert resp_unauth.status_code == 401

    # 2. Invalid secret must be 401
    resp_invalid = client.post(
        "/api/v1/investigations/run",
        json=payload,
        headers={"X-Internal-Service-Key": "wrong-secret-value-of-32-chars-long!"},
    )
    assert resp_invalid.status_code == 401

    # 3. Valid secret with mocked reasoning executes cleanly
    mock_llm_output = AIReasoningOutput(
        attack_pattern_or_hypothesis="Credential Theft",
        confidence_score=0.90,
        severity=IncidentSeverity.HIGH,
        factual_findings=[],
        root_cause_analysis="Phishing attack",
        threat_indicators=[],
        recommended_remediations=[],
        uncertainties=[],
    )

    with patch("src.investigation.graph.GroqProvider") as MockProviderCls:
        mock_instance = MockProviderCls.return_value
        mock_instance.generate_investigation_reasoning.return_value = (
            mock_llm_output,
            "qwen/qwen3.8-27b",
            {"prompt_tokens": 50, "completion_tokens": 50},
        )

        resp_valid = client.post(
            "/api/v1/investigations/run",
            json=payload,
            headers={**auth_headers, "X-Request-Id": "req-trace-456"},
        )
        assert resp_valid.status_code == 200
        data = resp_valid.json()
        assert data["status"] == "COMPLETED"
        assert data["incident_id"] == sample_incident.id
        assert data["model_name"] == "qwen/qwen3.8-27b"
        assert data["report"] is not None


@pytest.mark.skipif(
    not os.getenv("GROQ_API_KEY") or not os.getenv("GROQ_API_KEY").startswith("gsk_"),
    reason="Live Groq API key not configured in environment",
)
def test_live_groq_api_investigation_call(sample_incident, sample_raw_evidence):
    """Live integration test against Groq API using configured GROQ_API_KEY."""
    input_data = InvestigationInput(
        incident=sample_incident,
        evidence=sample_raw_evidence,
        correlation_id="live-groq-test-trace",
    )
    result = run_investigation(input_data)

    assert result.status == "COMPLETED"
    assert result.model_provider == "Groq"
    assert result.model_name in ("qwen/qwen3.8-27b", "openai/gpt-oss-120b")
    assert result.report is not None
    assert len(result.report.title) > 0
    assert len(result.report.summary) > 0
    assert result.report.root_cause_analysis is not None
