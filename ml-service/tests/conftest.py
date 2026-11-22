"""Pytest shared fixtures and test configuration."""

import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from src.main import create_app
from src.config import settings
from src.schemas.audit import AuditEvent
from src.data.synthetic_generator import SyntheticAuditGenerator


@pytest.fixture
def temp_artifact_dir(monkeypatch):
    """Provide an isolated temporary artifact directory for tests."""
    temp_dir = tempfile.mkdtemp(prefix="ml_test_artifacts_")
    monkeypatch.setattr(settings, "artifact_dir", Path(temp_dir))
    yield Path(temp_dir)
    shutil.rmtree(temp_dir, ignore_errors=True)


@pytest.fixture
def test_client(temp_artifact_dir):
    """FastAPI test client with isolated artifact directory."""
    app = create_app()
    with TestClient(app) as client:
        yield client


@pytest.fixture
def auth_headers():
    """Valid internal authentication headers."""
    return {"X-Internal-Service-Key": settings.ml_service_secret}


@pytest.fixture
def sample_events():
    """Deterministic sample events for testing feature extraction."""
    gen = SyntheticAuditGenerator(seed=42)
    window = gen.generate_normal_window(
        actor_id="33333333-3333-4333-8333-333333333333",
        window_start=datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc),
        window_hours=1
    )
    return window.events
