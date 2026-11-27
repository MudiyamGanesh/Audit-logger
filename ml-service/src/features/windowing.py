"""Temporal window aggregation for audit events."""

from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple
from collections import defaultdict
from ..schemas.audit import AuditEvent


class TimeWindowAggregator:
    """Partitions audit log events into chronological user-specific time windows."""

    @staticmethod
    def floor_timestamp_to_window(dt: datetime, window_hours: int) -> datetime:
        """Truncate a datetime to the start of its containing window boundary (UTC).
        
        window_hours must be strictly 1 or 24.
        """
        if window_hours not in (1, 24):
            raise ValueError(f"window_hours must be strictly 1 or 24, got {window_hours}")

        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            dt = dt.astimezone(timezone.utc)

        # Truncate to hours
        if window_hours == 24:
            return dt.replace(hour=0, minute=0, second=0, microsecond=0)
        else:
            return dt.replace(minute=0, second=0, microsecond=0)

    @classmethod
    def partition_into_windows(
        cls,
        events: List[AuditEvent],
        window_hours: int = 1,
        user_id_filter: Optional[str] = None
    ) -> Dict[Tuple[Optional[str], datetime, datetime], List[AuditEvent]]:
        """
        Group events by (actor_id, window_start, window_end).
        Returns a mapping of window keys to chronological event lists.
        """
        if window_hours not in (1, 24):
            raise ValueError(f"window_hours must be strictly 1 or 24, got {window_hours}")

        window_map: Dict[Tuple[Optional[str], datetime, datetime], List[AuditEvent]] = defaultdict(list)

        for event in events:
            actor = event.actor_id
            if user_id_filter and actor != user_id_filter:
                continue

            dt = event.timestamp
            w_start = cls.floor_timestamp_to_window(dt, window_hours)
            w_end = w_start + timedelta(hours=window_hours)

            window_map[(actor, w_start, w_end)].append(event)

        # Sort events chronologically within each window using normalized UTC
        def _get_utc(e: AuditEvent) -> datetime:
            ts = e.timestamp
            return ts.astimezone(timezone.utc) if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)

        for key in window_map:
            window_map[key].sort(key=_get_utc)

        return window_map
