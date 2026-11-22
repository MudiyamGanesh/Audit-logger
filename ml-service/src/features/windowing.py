"""Temporal window aggregation for audit events."""

from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple
from collections import defaultdict
from ..schemas.audit import AuditEvent


class TimeWindowAggregator:
    """Partitions audit log events into chronological user-specific time windows."""

    @staticmethod
    def floor_timestamp_to_window(dt: datetime, window_hours: int) -> datetime:
        """Truncate a datetime to the start of its containing window boundary (UTC)."""
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        else:
            dt = dt.astimezone(timezone.utc)

        # Truncate to hours
        hour = (dt.hour // window_hours) * window_hours
        return dt.replace(hour=hour, minute=0, second=0, microsecond=0)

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
        if window_hours <= 0:
            window_hours = 1

        window_map: Dict[Tuple[Optional[str], datetime, datetime], List[AuditEvent]] = defaultdict(list)

        for event in events:
            actor = event.actor_id
            if user_id_filter and actor != user_id_filter:
                continue

            dt = event.timestamp
            w_start = cls.floor_timestamp_to_window(dt, window_hours)
            w_end = w_start + timedelta(hours=window_hours)

            window_map[(actor, w_start, w_end)].append(event)

        # Sort events chronologically within each window
        for key in window_map:
            window_map[key].sort(key=lambda e: e.timestamp)

        return window_map
