"""Integration tests for FastAPI REST API endpoints."""

from datetime import datetime, timezone
import asyncio
import json
import pytest
from fastapi import Depends, Request
from fastapi.testclient import TestClient
from src.schemas.features import FEATURE_DIM
from src.data.synthetic_generator import SyntheticAuditGenerator


def test_health_endpoint(test_client):
    """GET /health must be public and return healthy service status."""
    res = test_client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "healthy"
    assert data["service"] == "audit-logger-ml"


def test_readiness_endpoint(test_client):
    """GET /ready returns readiness status based on model availability."""
    res = test_client.get("/ready")
    assert res.status_code == 200
    data = res.json()
    assert "ready" in data


def test_request_correlation_id_is_echoed_and_validated(test_client):
    request_id = "stage2-request-123456789"
    response = test_client.get("/health", headers={"X-Request-Id": request_id})
    assert response.status_code == 200
    assert response.headers["x-request-id"] == request_id

    invalid = test_client.get("/health", headers={"X-Request-Id": "bad id"})
    assert invalid.status_code == 200
    assert invalid.headers["x-request-id"] != "bad id"
    assert len(invalid.headers["x-request-id"]) == 36


def test_request_correlation_id_is_attached_to_ml_logs(test_client, caplog):
    import logging

    request_id = "stage2-log-request-123456"
    with caplog.at_level(logging.WARNING, logger="audit_logger_ml"):
        response = test_client.post(
            "/api/v1/features/extract",
            headers={"X-Request-Id": request_id},
            json={"events": []}
        )
    assert response.status_code == 401
    assert response.headers["x-request-id"] == request_id
    assert any(getattr(record, "correlation_id", None) == request_id for record in caplog.records)


def test_auth_enforcement_on_protected_endpoints(test_client):
    """Protected endpoints must reject requests lacking X-Internal-Service-Key."""
    # 1. Feature extract
    res = test_client.post("/api/v1/features/extract", json={"events": []})
    assert res.status_code == 401

    # 2. Model train
    res = test_client.post("/api/v1/models/train", json={"events": []})
    assert res.status_code == 401

    # 3. Model predict
    res = test_client.post("/api/v1/models/predict", json={"features": []})
    assert res.status_code == 401

    # Invalid key
    res = test_client.post(
        "/api/v1/features/extract",
        headers={"X-Internal-Service-Key": "invalid-secret"},
        json={"events": []}
    )
    assert res.status_code == 401


def test_auth_missing_empty_invalid_credentials(test_client, monkeypatch):
    """Ensure missing, empty, invalid, and unconfigured credentials fail securely."""
    # Empty string
    res = test_client.post(
        "/api/v1/features/extract",
        headers={"X-Internal-Service-Key": ""},
        json={"events": []}
    )
    assert res.status_code == 401

    # Invalid entropy / mismatch
    res = test_client.post(
        "/api/v1/features/extract",
        headers={"X-Internal-Service-Key": "too-short"},
        json={"events": []}
    )
    assert res.status_code == 401

    # Server unconfigured secret (fail closed)
    from src.config import settings
    monkeypatch.setattr(settings, "ml_service_secret", None)
    res = test_client.post(
        "/api/v1/features/extract",
        headers={"X-Internal-Service-Key": "some-random-key-attempting-access-32chars"},
        json={"events": []}
    )
    assert res.status_code == 401
    assert "unavailable" in res.json()["error"]["message"].lower() or "unconfigured" in res.json()["error"]["message"].lower()


def test_valid_internal_secret_can_initialize_ml_settings():
    """A strong configured internal secret must not crash Pydantic settings startup."""
    from src.config import Settings

    configured = Settings(ml_service_secret="stage2-internal-secret-strong-random-material-2026")
    assert configured.ml_service_secret == "stage2-internal-secret-strong-random-material-2026"

    with pytest.raises(ValueError, match="known default or insecure"):
        Settings(ml_service_secret="development-internal-ml-secret-key-32chars")


def test_model_version_path_traversal_rejection(test_client, auth_headers):
    """API must reject path traversal sequences in model_version (F4S1-04)."""
    res = test_client.post(
        "/api/v1/models/train",
        headers=auth_headers,
        json={
            "features": [],
            "model_version": "../../etc/shadow"
        }
    )
    assert res.status_code == 422

    res2 = test_client.post(
        "/api/v1/models/predict",
        headers=auth_headers,
        json={
            "features": [],
            "model_version": "subdir/../../escaped"
        }
    )
    assert res2.status_code == 422


def test_validation_error_sanitization(test_client, auth_headers):
    """Validation handler must strip raw input to prevent sensitive data leakage (F4S1-10)."""
    sensitive_payload = {
        "events": "NOT_A_LIST",
        "super_secret_field": "CONFIDENTIAL_PII_12345"
    }
    res = test_client.post(
        "/api/v1/features/extract",
        headers=auth_headers,
        json=sensitive_payload
    )
    assert res.status_code == 422
    data = res.json()
    assert data["status"] == "error"
    assert data["error"]["code"] == "VALIDATION_ERROR"
    # Ensure raw input is stripped
    res_text = res.text
    assert "CONFIDENTIAL_PII_12345" not in res_text
    for detail in data["error"]["details"]:
        assert "input" not in detail


def test_window_hours_validation(test_client, auth_headers):
    """window_hours must be strictly 1 or 24 (F4S1-08)."""
    # Invalid window_hours: 5
    res = test_client.post(
        "/api/v1/features/extract",
        headers=auth_headers,
        json={"events": [], "window_hours": 5}
    )
    assert res.status_code == 422

    # Valid window_hours: 1
    res = test_client.post(
        "/api/v1/features/extract",
        headers=auth_headers,
        json={"events": [], "window_hours": 1}
    )
    assert res.status_code == 200

    # Valid window_hours: 24
    res = test_client.post(
        "/api/v1/features/extract",
        headers=auth_headers,
        json={"events": [], "window_hours": 24}
    )
    assert res.status_code == 200


def test_training_concurrency_lock(test_client, auth_headers):
    """Concurrent training calls must be rejected with 429 (F4S1-05)."""
    from src.api import train
    assert not train._TRAINING_LOCK.locked()

    # Simulate active training lock
    import asyncio
    asyncio.run(train._TRAINING_LOCK.acquire())
    try:
        res = test_client.post(
            "/api/v1/models/train",
            headers=auth_headers,
            json={"features": []}
        )
        assert res.status_code == 429
        assert res.json()["error"]["code"] == "CONCURRENT_TRAINING_CONFLICT"
    finally:
        train._TRAINING_LOCK.release()


def _run_body_limit_asgi_request(headers, chunks):
    """Drive the real ASGI app with explicit request chunks and headers."""
    from src.main import create_app
    from src.core.security import verify_internal_api_key

    app = create_app()
    endpoint_calls = []

    async def body_probe(request: Request):
        endpoint_calls.append(True)
        body = await request.body()
        return {"body_length": len(body)}

    app.add_api_route(
        "/test/body-limit",
        body_probe,
        methods=["POST"],
        dependencies=[Depends(verify_internal_api_key)],
    )

    async def invoke():
        request_messages = [
            {
                "type": "http.request",
                "body": chunk,
                "more_body": index < len(chunks) - 1,
            }
            for index, chunk in enumerate(chunks)
        ] or [{"type": "http.request", "body": b"", "more_body": False}]
        receive_index = 0
        sent_messages = []

        async def receive():
            nonlocal receive_index
            if receive_index < len(request_messages):
                message = request_messages[receive_index]
                receive_index += 1
                return message
            return {"type": "http.disconnect"}

        async def send(message):
            sent_messages.append(message)

        scope = {
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.3"},
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/test/body-limit",
            "raw_path": b"/test/body-limit",
            "query_string": b"",
            "root_path": "",
            "headers": headers,
            "client": ("127.0.0.1", 12345),
            "server": ("testserver", 80),
        }
        await app(scope, receive, send)
        status = next(m["status"] for m in sent_messages if m["type"] == "http.response.start")
        response_body = b"".join(
            m.get("body", b"") for m in sent_messages if m["type"] == "http.response.body"
        )
        return status, json.loads(response_body), endpoint_calls

    return asyncio.run(invoke())


def test_content_length_over_10mb_rejected_before_endpoint():
    """A declared oversized body is rejected before route invocation."""
    from tests.conftest import TEST_SERVICE_SECRET

    status, payload, endpoint_calls = _run_body_limit_asgi_request(
        [
            (b"host", b"testserver"),
            (b"x-internal-service-key", TEST_SERVICE_SECRET.encode()),
            (b"content-length", str(10 * 1024 * 1024 + 1).encode()),
        ],
        [b"small body"],
    )
    assert status == 413
    assert payload["error"]["code"] == "PAYLOAD_TOO_LARGE"
    assert endpoint_calls == []


def test_chunked_over_10mb_rejected_before_endpoint():
    """Chunked bytes without Content-Length are counted and stopped over the cap."""
    from tests.conftest import TEST_SERVICE_SECRET

    status, payload, endpoint_calls = _run_body_limit_asgi_request(
        [
            (b"host", b"testserver"),
            (b"x-internal-service-key", TEST_SERVICE_SECRET.encode()),
            (b"transfer-encoding", b"chunked"),
        ],
        [b"x" * (10 * 1024 * 1024), b"y"],
    )
    assert status == 413
    assert payload["error"]["code"] == "PAYLOAD_TOO_LARGE"
    assert endpoint_calls == []


def test_chunked_request_within_10mb_reaches_endpoint():
    """A streamed body within the limit is replayed unchanged to the route."""
    from tests.conftest import TEST_SERVICE_SECRET

    chunks = [b"valid ", b"streamed request"]
    status, payload, endpoint_calls = _run_body_limit_asgi_request(
        [
            (b"host", b"testserver"),
            (b"x-internal-service-key", TEST_SERVICE_SECRET.encode()),
            (b"transfer-encoding", b"chunked"),
        ],
        chunks,
    )
    assert status == 200
    assert payload["body_length"] == sum(map(len, chunks))
    assert endpoint_calls == [True]


def test_production_startup_secret_fail_closed(monkeypatch):
    """In production environment, service startup must fail if secret is missing or insecure."""
    from src.main import create_app
    from src.config import settings

    monkeypatch.setattr(settings, "environment", "production")
    monkeypatch.setattr(settings, "ml_service_secret", None)

    app = create_app()
    with pytest.raises(RuntimeError) as exc_info:
        with TestClient(app):
            pass
    assert "production" in str(exc_info.value).lower()


def test_feature_extraction_endpoint(test_client, auth_headers):
    """POST /api/v1/features/extract extracts valid 12D vectors from audit events."""
    gen = SyntheticAuditGenerator(seed=42)
    window = gen.generate_normal_window(
        actor_id="user-1234",
        window_start=datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc),
        window_hours=1
    )

    events_payload = [e.model_dump(mode="json") for e in window.events]
    res = test_client.post(
        "/api/v1/features/extract",
        headers=auth_headers,
        json={"events": events_payload, "window_hours": 1}
    )

    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert len(data["features"]) >= 1
    assert len(data["features"][0]["feature_vector"]) == FEATURE_DIM


def test_end_to_end_train_and_predict_flow(test_client, auth_headers):
    """Verify train model endpoint followed by predict endpoint."""
    gen = SyntheticAuditGenerator(seed=42)
    train_ds = gen.generate_dataset(n_normal=50, n_per_anomaly=0)

    # 1. Train model via API
    features_payload = [v.model_dump(mode="json") for v in train_ds.vectors]
    train_res = test_client.post(
        "/api/v1/models/train",
        headers=auth_headers,
        json={
            "features": features_payload,
            "model_version": "api-test-v1.0",
            "contamination": 0.05
        }
    )

    assert train_res.status_code == 200
    train_data = train_res.json()
    assert train_data["status"] == "success"
    assert train_data["model_version"] == "api-test-v1.0"
    assert train_data["samples_trained"] == 50

    # 2. Check active model metadata
    active_res = test_client.get("/api/v1/models/active", headers=auth_headers)
    assert active_res.status_code == 200
    active_data = active_res.json()
    assert active_data["model_version"] == "api-test-v1.0"
    assert active_data["is_trained"] is True

    # 3. Predict via API
    test_ds = gen.generate_dataset(n_normal=5, n_per_anomaly=2)
    test_features = [v.model_dump(mode="json") for v in test_ds.vectors]

    predict_res = test_client.post(
        "/api/v1/models/predict",
        headers=auth_headers,
        json={"features": test_features}
    )

    assert predict_res.status_code == 200
    pred_data = predict_res.json()
    assert pred_data["status"] == "success"
    assert pred_data["total_evaluated"] == len(test_features)
    assert len(pred_data["predictions"]) == len(test_features)

    # 4. Readiness check should now report ready = True
    ready_res = test_client.get("/ready")
    assert ready_res.status_code == 200
    assert ready_res.json()["ready"] is True
