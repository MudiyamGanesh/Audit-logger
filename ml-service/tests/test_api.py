"""Integration tests for FastAPI REST API endpoints."""

from datetime import datetime, timezone
import pytest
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
