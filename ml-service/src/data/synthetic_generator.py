"""Deterministic synthetic audit log generator for anomaly detection training and evaluation."""

import random
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional, Tuple
from ..schemas.audit import AuditEvent
from ..schemas.features import FeatureVector
from ..features.vectorizer import FeatureVectorizer


@dataclass
class LabeledWindow:
    """A feature window with ground-truth label and scenario attribution."""
    vector: FeatureVector
    events: List[AuditEvent]
    is_anomaly: bool
    scenario: str  # "NORMAL", "MASS_DELETION", "BULK_CREATION", etc.


@dataclass
class SyntheticDataset:
    """Container for generated labeled windows and raw audit events."""
    labeled_windows: List[LabeledWindow] = field(default_factory=list)

    @property
    def vectors(self) -> List[FeatureVector]:
        return [w.vector for w in self.labeled_windows]

    @property
    def labels(self) -> List[int]:
        """Binary labels: 0 for NORMAL, 1 for ANOMALY."""
        return [1 if w.is_anomaly else 0 for w in self.labeled_windows]

    @property
    def scenarios(self) -> List[str]:
        return [w.scenario for w in self.labeled_windows]

    @property
    def all_events(self) -> List[AuditEvent]:
        events = []
        for w in self.labeled_windows:
            events.extend(w.events)
        return events


class SyntheticAuditGenerator:
    """Generates synthetic audit log streams with reproducible normal and anomalous patterns."""

    DEFAULT_USER_IDS = [
        f"00000000-0000-4000-8000-{i:012d}" for i in range(1, 11)
    ]
    DEFAULT_IPS = [
        f"192.168.1.{i}" for i in range(10, 30)
    ]

    def __init__(self, seed: int = 42):
        self.seed = seed
        self.rng = random.Random(seed)

    def reseed(self, seed: int) -> None:
        """Reset RNG seed for deterministic reproduction."""
        self.seed = seed
        self.rng = random.Random(seed)

    def _generate_event(
        self,
        actor_id: str,
        action: str,
        entity_type: str,
        timestamp: datetime,
        ip_address: str,
        entity_id: Optional[str] = None
    ) -> AuditEvent:
        return AuditEvent(
            id=str(uuid.UUID(int=self.rng.getrandbits(128), version=4)),
            actor_id=actor_id,
            actor_email_snapshot=f"user_{actor_id[-4:]}@auditlogger.internal",
            actor_role_snapshot="USER",
            action=action,
            entity_type=entity_type,
            entity_id=entity_id or str(uuid.UUID(int=self.rng.getrandbits(128), version=4)),
            ip_address=ip_address,
            timestamp=timestamp
        )

    # -------------------------------------------------------------------------
    # Scenario 1: Representative Normal User Activity
    # -------------------------------------------------------------------------
    def generate_normal_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Normal daytime operator editing, creating, and reading documents at human cadence."""
        window_end = window_start + timedelta(hours=window_hours)
        n_events = self.rng.randint(4, 18)

        # Normal business hours: 09:00 - 17:00 UTC, weekdays
        base_time = window_start.replace(minute=self.rng.randint(0, 15))
        current_time = base_time
        ip = self.rng.choice(self.DEFAULT_IPS[:5])

        events: List[AuditEvent] = []
        entity_pool = [str(uuid.UUID(int=self.rng.getrandbits(128), version=4)) for _ in range(3)]

        for _ in range(n_events):
            delta_seconds = self.rng.randint(30, 240)
            current_time += timedelta(seconds=delta_seconds)
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=self.rng.randint(5, 60))

            # Action distribution: 20% create, 65% update, 15% read
            r = self.rng.random()
            if r < 0.20:
                action = "CREATE"
            elif r < 0.85:
                action = "UPDATE"
            else:
                action = "READ"

            ent = self.rng.choice(entity_pool)
            events.append(self._generate_event(actor_id, action, "documents", current_time, ip, ent))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, window_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=False, scenario="NORMAL")

    # -------------------------------------------------------------------------
    # Scenario 2: Bulk Document Creation
    # -------------------------------------------------------------------------
    def generate_bulk_creation_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Rapid automated creation of dozens of resources."""
        window_end = window_start + timedelta(hours=window_hours)
        n_events = self.rng.randint(50, 110)
        current_time = window_start + timedelta(minutes=5)
        ip = self.rng.choice(self.DEFAULT_IPS)

        events: List[AuditEvent] = []
        for _ in range(n_events):
            delta = self.rng.uniform(2.0, 15.0)
            current_time += timedelta(seconds=delta)
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=10)

            # 90% CREATE
            action = "CREATE" if self.rng.random() < 0.90 else "UPDATE"
            events.append(self._generate_event(actor_id, action, "documents", current_time, ip))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, window_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=True, scenario="BULK_CREATION")

    # -------------------------------------------------------------------------
    # Scenario 3: Unusual Document Access (Data Harvesting)
    # -------------------------------------------------------------------------
    def generate_unusual_access_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Exfiltration / harvesting pattern: reading hundreds of distinct documents rapidly."""
        window_end = window_start + timedelta(hours=window_hours)
        n_events = self.rng.randint(60, 130)
        current_time = window_start + timedelta(minutes=2)
        ip = self.rng.choice(self.DEFAULT_IPS)

        events: List[AuditEvent] = []
        for _ in range(n_events):
            current_time += timedelta(seconds=self.rng.uniform(1.0, 8.0))
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=10)

            action = "EXPORT" if self.rng.random() < 0.30 else "READ"
            events.append(self._generate_event(actor_id, action, "documents", current_time, ip))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, window_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=True, scenario="UNUSUAL_ACCESS")

    # -------------------------------------------------------------------------
    # Scenario 4: Unusual Modification Velocity
    # -------------------------------------------------------------------------
    def generate_unusual_modification_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Scripted modification pattern: constantly mutating documents at unnatural rates."""
        window_end = window_start + timedelta(hours=window_hours)
        n_events = self.rng.randint(55, 120)
        current_time = window_start + timedelta(minutes=1)
        ip = self.rng.choice(self.DEFAULT_IPS)

        events: List[AuditEvent] = []
        entities = [str(uuid.UUID(int=self.rng.getrandbits(128), version=4)) for _ in range(15)]
        for _ in range(n_events):
            current_time += timedelta(seconds=self.rng.uniform(2.0, 12.0))
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=5)

            events.append(self._generate_event(actor_id, "UPDATE", "documents", current_time, ip, self.rng.choice(entities)))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, window_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=True, scenario="UNUSUAL_MODIFICATION")

    # -------------------------------------------------------------------------
    # Scenario 5: Mass Deletion Pattern
    # -------------------------------------------------------------------------
    def generate_mass_deletion_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Destructive attack: deleting dozens of documents/attachments in minutes."""
        window_end = window_start + timedelta(hours=window_hours)
        n_events = self.rng.randint(25, 60)
        current_time = window_start + timedelta(minutes=10)
        ip = self.rng.choice(self.DEFAULT_IPS)

        events: List[AuditEvent] = []
        for _ in range(n_events):
            current_time += timedelta(seconds=self.rng.uniform(1.0, 15.0))
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=10)

            action = self.rng.choice(["DELETE", "SOFT_DELETE", "ATTACHMENT_DELETE"])
            events.append(self._generate_event(actor_id, action, "documents", current_time, ip))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, window_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=True, scenario="MASS_DELETION")

    # -------------------------------------------------------------------------
    # Scenario 6: Unusual Privilege-Modification Pattern
    # -------------------------------------------------------------------------
    def generate_privilege_abuse_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Privilege escalation / account tampering: modifying roles, permissions, invitations."""
        window_end = window_start + timedelta(hours=window_hours)
        n_events = self.rng.randint(6, 18)
        current_time = window_start + timedelta(minutes=5)
        ip = self.rng.choice(self.DEFAULT_IPS)

        events: List[AuditEvent] = []
        for _ in range(n_events):
            current_time += timedelta(seconds=self.rng.randint(30, 180))
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=15)

            action = self.rng.choice(["PERMISSION_CHANGE", "SUSPEND", "INVITE", "ACTIVATE"])
            events.append(self._generate_event(actor_id, action, "profiles", current_time, ip))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, window_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=True, scenario="PRIVILEGE_ABUSE")

    # -------------------------------------------------------------------------
    # Scenario 7: Failed-Authentication Pattern (Brute Force)
    # -------------------------------------------------------------------------
    def generate_failed_auth_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Credential stuffing / brute-force authentication storm."""
        window_end = window_start + timedelta(hours=window_hours)
        n_events = self.rng.randint(15, 45)
        current_time = window_start + timedelta(minutes=15)
        # Often originates from multiple distinct IPs in a distributed attack
        attack_ips = [f"203.0.113.{i}" for i in range(1, 8)]

        events: List[AuditEvent] = []
        for _ in range(n_events):
            current_time += timedelta(seconds=self.rng.uniform(1.0, 10.0))
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=5)

            ip = self.rng.choice(attack_ips)
            action = self.rng.choice(["LOGIN_FAILURE", "ACCESS_DENIED"])
            events.append(self._generate_event(actor_id, action, "auth_session", current_time, ip))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, window_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=True, scenario="FAILED_AUTH")

    # -------------------------------------------------------------------------
    # Scenario 8: Unusual Activity Timing (Nocturnal / Weekend Access)
    # -------------------------------------------------------------------------
    def generate_off_hours_window(
        self,
        actor_id: str,
        window_start: datetime,
        window_hours: int = 1
    ) -> LabeledWindow:
        """Activity completely outside business hours (e.g. 02:00-03:00 UTC)."""
        # Force window start to 02:00 UTC
        off_hours_start = window_start.replace(hour=2, minute=0, second=0, microsecond=0)
        window_end = off_hours_start + timedelta(hours=window_hours)

        n_events = self.rng.randint(20, 50)
        current_time = off_hours_start + timedelta(minutes=5)
        ip = self.rng.choice(self.DEFAULT_IPS)

        events: List[AuditEvent] = []
        for _ in range(n_events):
            current_time += timedelta(seconds=self.rng.uniform(10.0, 60.0))
            if current_time >= window_end:
                current_time = window_end - timedelta(seconds=10)

            action = self.rng.choice(["READ", "EXPORT", "UPDATE"])
            events.append(self._generate_event(actor_id, action, "documents", current_time, ip))

        events.sort(key=lambda e: e.timestamp)
        vec = FeatureVectorizer.vectorize_window(events, actor_id, off_hours_start, window_end)
        return LabeledWindow(vector=vec, events=events, is_anomaly=True, scenario="OFF_HOURS_TIMING")

    # -------------------------------------------------------------------------
    # Dataset Assembly & Split Generation
    # -------------------------------------------------------------------------
    def generate_dataset(
        self,
        n_normal: int = 200,
        n_per_anomaly: int = 10,
        base_date: Optional[datetime] = None
    ) -> SyntheticDataset:
        """Generate a complete synthetic dataset with normal and anomalous scenarios."""
        base = base_date or datetime(2026, 11, 1, 9, 0, 0, tzinfo=timezone.utc)
        dataset = SyntheticDataset()

        # 1. Normal windows
        for i in range(n_normal):
            actor = self.DEFAULT_USER_IDS[i % len(self.DEFAULT_USER_IDS)]
            day_offset = (i // 8)  # 8 business hours per day
            hour_offset = 9 + (i % 8)  # 09:00 to 16:00
            w_start = (base + timedelta(days=day_offset)).replace(hour=hour_offset, minute=0, second=0, microsecond=0)
            # Skip weekends for normal data
            while w_start.weekday() in (5, 6):
                w_start += timedelta(days=1)

            window = self.generate_normal_window(actor, w_start)
            dataset.labeled_windows.append(window)

        # Anomaly generators map
        anomaly_generators = [
            ("BULK_CREATION", self.generate_bulk_creation_window),
            ("UNUSUAL_ACCESS", self.generate_unusual_access_window),
            ("UNUSUAL_MODIFICATION", self.generate_unusual_modification_window),
            ("MASS_DELETION", self.generate_mass_deletion_window),
            ("PRIVILEGE_ABUSE", self.generate_privilege_abuse_window),
            ("FAILED_AUTH", self.generate_failed_auth_window),
            ("OFF_HOURS_TIMING", self.generate_off_hours_window),
        ]

        # 2. Anomalous windows
        anomaly_idx = 0
        for scenario_name, gen_func in anomaly_generators:
            for _ in range(n_per_anomaly):
                actor = self.DEFAULT_USER_IDS[anomaly_idx % len(self.DEFAULT_USER_IDS)]
                w_start = base + timedelta(days=30 + (anomaly_idx // 4), hours=(anomaly_idx % 24))
                window = gen_func(actor, w_start)
                dataset.labeled_windows.append(window)
                anomaly_idx += 1

        # Shuffle windows deterministically
        self.rng.shuffle(dataset.labeled_windows)
        return dataset

    def generate_train_val_test_splits(
        self,
        n_train_normal: int = 300,
        n_val_normal: int = 50,
        n_val_anomaly_per_scenario: int = 4,
        n_test_normal: int = 100,
        n_test_anomaly_per_scenario: int = 8
    ) -> Tuple[SyntheticDataset, SyntheticDataset, SyntheticDataset]:
        """
        Generate separate training, validation, and evaluation datasets with zero leakage.
        - Training: 100% normal activity (unsupervised baseline).
        - Validation: normal + small anomaly set for calibration verification.
        - Test: separate normal + comprehensive anomaly scenarios for evaluation.
        """
        # Ensure separate time baselines (4 months apart) to completely prevent window overlap
        train_base = datetime(2026, 1, 1, 9, 0, 0, tzinfo=timezone.utc)
        val_base = datetime(2026, 5, 1, 9, 0, 0, tzinfo=timezone.utc)
        test_base = datetime(2026, 9, 1, 9, 0, 0, tzinfo=timezone.utc)

        # Train set (pure normal)
        train_gen = SyntheticAuditGenerator(seed=self.seed)
        train_dataset = train_gen.generate_dataset(n_normal=n_train_normal, n_per_anomaly=0, base_date=train_base)

        # Val set
        val_gen = SyntheticAuditGenerator(seed=self.seed + 1)
        val_dataset = val_gen.generate_dataset(
            n_normal=n_val_normal, n_per_anomaly=n_val_anomaly_per_scenario, base_date=val_base
        )

        # Test set
        test_gen = SyntheticAuditGenerator(seed=self.seed + 2)
        test_dataset = test_gen.generate_dataset(
            n_normal=n_test_normal, n_per_anomaly=n_test_anomaly_per_scenario, base_date=test_base
        )

        return train_dataset, val_dataset, test_dataset
