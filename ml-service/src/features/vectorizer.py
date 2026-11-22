"""Deterministic 12-dimensional feature extraction pipeline."""

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import numpy as np
from ..schemas.audit import AuditEvent
from ..schemas.features import FeatureVector, FEATURE_NAMES, FEATURE_DIM
from .windowing import TimeWindowAggregator


class FeatureVectorizer:
    """
    Extracts 12-dimensional behavioral vectors from audit log events.
    
    Feature units and types:
    - f0 (total_actions): Raw event count in observation window.
    - f1-f4 (ratios): Normalized fraction in [0.0, 1.0] of total actions.
    - f5-f6 (counts): Raw frequency counts of security mutations and failed auth events.
    - f7-f8 (ratios): Normalized fraction in [0.0, 1.0] of off-hours and weekend actions.
    - f9-f10 (cardinalities): Count of observed unique IPs and unique entity IDs (0.0 if none).
    - f11 (inter_arrival_variance): Population variance of consecutive delta-times (seconds squared).
    """

    CREATE_ACTIONS = {"CREATE", "ATTACHMENT_UPLOAD"}
    UPDATE_ACTIONS = {"UPDATE", "RESTORE"}
    DELETE_ACTIONS = {"DELETE", "SOFT_DELETE", "HARD_DELETE", "ATTACHMENT_DELETE"}
    READ_ACTIONS = {"READ", "EXPORT"}
    SECURITY_MUTATIONS = {"PERMISSION_CHANGE", "ROLE_CHANGE", "INVITE", "REVOKE_INVITATION", "ACTIVATE", "SUSPEND", "REACTIVATE"}
    FAILED_AUTH_ACTIONS = {"LOGIN_FAILURE", "ACCESS_DENIED"}

    @classmethod
    def vectorize_window(
        cls,
        events: List[AuditEvent],
        user_id: Optional[str],
        window_start: datetime,
        window_end: datetime,
        metadata: Optional[Dict[str, Any]] = None
    ) -> FeatureVector:
        """Transform events within a single window into a validated 12D FeatureVector."""
        if not events:
            # Empty window vector: all zeros
            return FeatureVector(
                user_id=user_id,
                window_start=window_start,
                window_end=window_end,
                activity_counts={"TOTAL": 0},
                feature_vector=[0.0] * FEATURE_DIM,
                metadata=metadata or {"window_size_hours": (window_end - window_start).total_seconds() / 3600.0}
            )

        total_actions = len(events)
        activity_counts: Dict[str, int] = {}

        create_count = 0
        update_count = 0
        delete_count = 0
        read_count = 0
        security_mutations = 0
        failed_auth_count = 0
        off_hours_count = 0
        weekend_count = 0
        unique_ips = set()
        unique_entities = set()

        # Normalize all event timestamps to UTC-aware datetimes before sorting
        for e in events:
            if e.timestamp.tzinfo is None:
                e.timestamp = e.timestamp.replace(tzinfo=timezone.utc)
            else:
                e.timestamp = e.timestamp.astimezone(timezone.utc)

        # Sort events chronologically to compute inter-arrival variance safely
        sorted_events = sorted(events, key=lambda e: e.timestamp)
        timestamps_seconds: List[float] = []

        for e in sorted_events:
            action = e.action.upper()
            activity_counts[action] = activity_counts.get(action, 0) + 1

            if action in cls.CREATE_ACTIONS:
                create_count += 1
            if action in cls.UPDATE_ACTIONS:
                update_count += 1
            if action in cls.DELETE_ACTIONS:
                delete_count += 1
            if action in cls.READ_ACTIONS:
                read_count += 1

            # Security mutations: explicit verbs or administrative profile tampering
            if action in cls.SECURITY_MUTATIONS or (e.entity_type == "profiles" and action in ("UPDATE", "DELETE", "ROLE_CHANGE")):
                security_mutations += 1

            # Failed authentication
            if action in cls.FAILED_AUTH_ACTIONS:
                failed_auth_count += 1

            # Temporal features (evaluated in UTC)
            ts = e.timestamp
            timestamps_seconds.append(ts.timestamp())

            if ts.hour < 8 or ts.hour >= 19:
                off_hours_count += 1

            if ts.weekday() in (5, 6):  # 5 = Saturday, 6 = Sunday
                weekend_count += 1

            if e.ip_address:
                unique_ips.add(e.ip_address)
            if e.entity_id:
                unique_entities.add(e.entity_id)

        # Compute inter-arrival variance (units: seconds squared)
        if len(timestamps_seconds) >= 2:
            deltas = np.diff(timestamps_seconds)
            inter_arrival_variance = float(np.var(deltas, ddof=0))
        else:
            inter_arrival_variance = 0.0

        activity_counts["TOTAL"] = total_actions

        # Assemble 12-dimensional vector in exact approved order
        f0_total_actions = float(total_actions)
        f1_create_ratio = float(create_count) / total_actions
        f2_update_ratio = float(update_count) / total_actions
        f3_delete_ratio = float(delete_count) / total_actions
        f4_read_ratio = float(read_count) / total_actions
        f5_security_mutations = float(security_mutations)
        f6_failed_auth_count = float(failed_auth_count)
        f7_off_hours_ratio = float(off_hours_count) / total_actions
        f8_weekend_ratio = float(weekend_count) / total_actions
        f9_distinct_ip_count = float(len(unique_ips))
        f10_distinct_entities_count = float(len(unique_entities))
        f11_inter_arrival_variance = float(inter_arrival_variance)

        vector_12d = [
            f0_total_actions,
            round(f1_create_ratio, 6),
            round(f2_update_ratio, 6),
            round(f3_delete_ratio, 6),
            round(f4_read_ratio, 6),
            f5_security_mutations,
            f6_failed_auth_count,
            round(f7_off_hours_ratio, 6),
            round(f8_weekend_ratio, 6),
            f9_distinct_ip_count,
            f10_distinct_entities_count,
            round(f11_inter_arrival_variance, 6),
        ]

        # Extract referenced audit log IDs for forensic evidence linking
        evidence_ids = [e.id for e in events if e.id]

        meta = metadata.copy() if metadata else {}
        meta["evidence_ids"] = evidence_ids
        meta["window_size_hours"] = (window_end - window_start).total_seconds() / 3600.0

        return FeatureVector(
            user_id=user_id,
            window_start=window_start,
            window_end=window_end,
            activity_counts=activity_counts,
            feature_vector=vector_12d,
            metadata=meta
        )

    @classmethod
    def extract_from_events(
        cls,
        events: List[AuditEvent],
        window_hours: int = 1,
        user_id_filter: Optional[str] = None
    ) -> List[FeatureVector]:
        """Aggregate and vectorize all events across temporal sliding windows."""
        partitioned = TimeWindowAggregator.partition_into_windows(
            events, window_hours=window_hours, user_id_filter=user_id_filter
        )

        vectors: List[FeatureVector] = []
        for (actor, w_start, w_end), window_events in sorted(partitioned.items(), key=lambda x: (x[0][1], str(x[0][0]))):
            v = cls.vectorize_window(window_events, user_id=actor, window_start=w_start, window_end=w_end)
            vectors.append(v)

        return vectors
