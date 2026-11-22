"""Unit tests for feature engineering, 12D vectors, and temporal windowing."""

from datetime import datetime, timedelta, timezone
import pytest
from src.schemas.audit import AuditEvent
from src.schemas.features import FEATURE_NAMES, FEATURE_DIM, FeatureVector
from src.features.vectorizer import FeatureVectorizer
from src.features.windowing import TimeWindowAggregator


def test_feature_dimensions_and_names():
    """Verify exact 12-dimensional vector composition and ordering."""
    assert len(FEATURE_NAMES) == 12
    assert FEATURE_DIM == 12
    expected_order = [
        "total_actions",
        "create_ratio",
        "update_ratio",
        "delete_ratio",
        "read_ratio",
        "security_mutation_count",
        "failed_auth_count",
        "off_hours_ratio",
        "weekend_ratio",
        "distinct_ip_count",
        "distinct_entities_count",
        "inter_arrival_variance",
    ]
    assert FEATURE_NAMES == expected_order


def test_empty_events_vectorization():
    """Empty window must safely return a valid 12D zero vector without error."""
    w_start = datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc)
    w_end = datetime(2026, 11, 22, 11, 0, 0, tzinfo=timezone.utc)

    vec = FeatureVectorizer.vectorize_window([], user_id="user-1", window_start=w_start, window_end=w_end)
    assert isinstance(vec, FeatureVector)
    assert len(vec.feature_vector) == 12
    assert vec.feature_vector == [0.0] * 12
    assert vec.activity_counts == {"TOTAL": 0}


def test_deterministic_vectorization(sample_events):
    """Identical input events must produce identical feature vectors."""
    w_start = datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc)
    w_end = datetime(2026, 11, 22, 11, 0, 0, tzinfo=timezone.utc)

    vec1 = FeatureVectorizer.vectorize_window(sample_events, "user-1", w_start, w_end)
    vec2 = FeatureVectorizer.vectorize_window(sample_events, "user-1", w_start, w_end)

    assert vec1.feature_vector == vec2.feature_vector
    assert vec1.activity_counts == vec2.activity_counts


def test_multi_hour_window_aggregation():
    """Support both 1-hour and 24-hour temporal aggregation windows."""
    base_time = datetime(2026, 11, 22, 0, 0, 0, tzinfo=timezone.utc)
    events = []

    # Distribute events across 12 hours
    for h in range(12):
        t = base_time + timedelta(hours=h, minutes=15)
        events.append(AuditEvent(
            id=f"evt-{h}",
            actor_id="user-1",
            action="UPDATE",
            entity_type="documents",
            timestamp=t
        ))

    # 1-hour windows: should produce 12 distinct windows
    vecs_1h = FeatureVectorizer.extract_from_events(events, window_hours=1)
    assert len(vecs_1h) == 12
    for v in vecs_1h:
        assert v.feature_vector[0] == 1.0  # 1 action per hour

    # 24-hour window: should consolidate into 1 window
    vecs_24h = FeatureVectorizer.extract_from_events(events, window_hours=24)
    assert len(vecs_24h) == 1
    assert vecs_24h[0].feature_vector[0] == 12.0  # 12 total actions in day window


def test_division_by_zero_protection():
    """Ensure ratios and statistics never raise ZeroDivisionError."""
    # Single event window
    t = datetime(2026, 11, 22, 14, 0, 0, tzinfo=timezone.utc)
    single_event = [AuditEvent(
        id="single-evt",
        actor_id="user-1",
        action="CREATE",
        entity_type="documents",
        timestamp=t
    )]

    vec = FeatureVectorizer.vectorize_window(
        single_event, "user-1", t, t + timedelta(hours=1)
    )

    assert vec.feature_vector[0] == 1.0  # total_actions
    assert vec.feature_vector[1] == 1.0  # create_ratio
    assert vec.feature_vector[2] == 0.0  # update_ratio
    assert vec.feature_vector[11] == 0.0  # variance with 1 event is 0.0


def test_security_mutation_and_failed_auth_features():
    """Verify security mutation and failed authentication counts."""
    t = datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc)
    events = [
        AuditEvent(id="1", actor_id="admin-1", action="INVITE", entity_type="profiles", timestamp=t),
        AuditEvent(id="2", actor_id="admin-1", action="SUSPEND", entity_type="profiles", timestamp=t + timedelta(seconds=10)),
        AuditEvent(id="3", actor_id="admin-1", action="LOGIN_FAILURE", entity_type="auth_session", timestamp=t + timedelta(seconds=20)),
        AuditEvent(id="4", actor_id="admin-1", action="LOGIN_FAILURE", entity_type="auth_session", timestamp=t + timedelta(seconds=30)),
    ]

    vec = FeatureVectorizer.vectorize_window(events, "admin-1", t, t + timedelta(hours=1))
    # f5 is security_mutation_count
    assert vec.feature_vector[5] == 2.0
    # f6 is failed_auth_count
    assert vec.feature_vector[6] == 2.0
