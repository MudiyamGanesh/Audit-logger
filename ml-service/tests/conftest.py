"""Pytest shared fixtures and test configuration."""

import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path
import pytest
from dotenv import load_dotenv
from fastapi.testclient import TestClient

# Load local environment for live testing if available
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
load_dotenv(Path(__file__).resolve().parent.parent.parent / ".env")

from src.main import create_app
from src.config import settings
from src.schemas.audit import AuditEvent
from src.data.synthetic_generator import SyntheticAuditGenerator

# Explicit test secret with sufficient entropy (> 32 chars)
TEST_SERVICE_SECRET = "test-explicit-internal-service-secret-32-chars-long!"


@pytest.fixture(autouse=True)
def configure_test_secret(monkeypatch):
    """Ensure a valid explicit test secret is configured by default for tests."""
    monkeypatch.setattr(settings, "ml_service_secret", TEST_SERVICE_SECRET)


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
    """Valid internal authentication headers using explicit test credentials."""
    return {"X-Internal-Service-Key": TEST_SERVICE_SECRET}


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
