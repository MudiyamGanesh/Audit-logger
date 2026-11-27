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
        AuditEvent(id="5", actor_id="admin-1", action="ROLE_CHANGE", entity_type="profiles", timestamp=t + timedelta(seconds=40)),
    ]

    vec = FeatureVectorizer.vectorize_window(events, "admin-1", t, t + timedelta(hours=1))
    # f5 is security_mutation_count (INVITE + SUSPEND + ROLE_CHANGE = 3)
    assert vec.feature_vector[5] == 3.0
    # f6 is failed_auth_count
    assert vec.feature_vector[6] == 2.0


def test_mixed_naive_and_timezone_aware_sorting():
    """Events with naive and aware datetimes must sort cleanly without TypeError (F4S1-06)."""
    naive_dt = datetime(2026, 11, 22, 10, 15, 0)
    aware_dt = datetime(2026, 11, 22, 10, 30, 0, tzinfo=timezone.utc)

    e1 = AuditEvent(id="1", actor_id="u1", action="CREATE", entity_type="documents", timestamp=naive_dt)
    e2 = AuditEvent(id="2", actor_id="u1", action="UPDATE", entity_type="documents", timestamp=aware_dt)

    # Must not raise TypeError: can't compare offset-naive and offset-aware datetimes
    windows = TimeWindowAggregator.partition_into_windows([e2, e1], window_hours=1)
    assert len(windows) == 1
    events_in_window = list(windows.values())[0]
    assert events_in_window[0].id == "1"
    assert events_in_window[1].id == "2"


def test_missing_ip_and_entity_cardinality_returns_zero():
    """Missing or empty IPs and entity IDs must produce 0.0 cardinality, not 1.0 (F4S1-07)."""
    t = datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc)
    events = [
        AuditEvent(id="1", actor_id="u1", action="READ", entity_type="documents", timestamp=t, ip_address=None, entity_id=None),
        AuditEvent(id="2", actor_id="u1", action="READ", entity_type="documents", timestamp=t + timedelta(seconds=10), ip_address="", entity_id=""),
    ]

    vec = FeatureVectorizer.vectorize_window(events, "u1", t, t + timedelta(hours=1))
    # f9 is distinct_ip_count
    assert vec.feature_vector[9] == 0.0
    # f10 is distinct_entities_count
    assert vec.feature_vector[10] == 0.0


def test_invalid_window_hours_raises_value_error():
    """TimeWindowAggregator must reject non-(1, 24) window hours (F4S1-08)."""
    t = datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc)
    with pytest.raises(ValueError):
        TimeWindowAggregator.floor_timestamp_to_window(t, window_hours=6)

    with pytest.raises(ValueError):
        TimeWindowAggregator.partition_into_windows([], window_hours=12)


def test_revoke_invitation_action_mapping_and_security_mutation():
    """Verify REVOKE_INVITATION is an emitted action and increments security_mutation_count."""
    from src.schemas.audit import BACKEND_EMITTED_ACTIONS
    assert "REVOKE_INVITATION" in BACKEND_EMITTED_ACTIONS
    assert "REVOKE_INVITATION" in FeatureVectorizer.SECURITY_MUTATIONS

    t = datetime(2026, 11, 22, 10, 0, 0, tzinfo=timezone.utc)
    event = AuditEvent(
        id="revoke-1",
        actor_id="admin-1",
        action="REVOKE_INVITATION",
        entity_type="profiles",
        timestamp=t
    )
    vec = FeatureVectorizer.vectorize_window([event], "admin-1", t, t + timedelta(hours=1))
    assert vec.feature_vector[5] == 1.0  # f5 security_mutation_count
