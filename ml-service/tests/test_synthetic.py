"""Unit tests for reproducible synthetic audit dataset generator."""

from datetime import datetime, timezone
import pytest
from src.data.synthetic_generator import SyntheticAuditGenerator, SyntheticDataset
from src.schemas.features import FEATURE_DIM


def test_reproducible_generation():
    """Identical seeds must generate identical events and feature vectors."""
    gen1 = SyntheticAuditGenerator(seed=42)
    ds1 = gen1.generate_dataset(n_normal=20, n_per_anomaly=2)

    gen2 = SyntheticAuditGenerator(seed=42)
    ds2 = gen2.generate_dataset(n_normal=20, n_per_anomaly=2)

    assert len(ds1.labeled_windows) == len(ds2.labeled_windows)
    for w1, w2 in zip(ds1.labeled_windows, ds2.labeled_windows):
        assert w1.scenario == w2.scenario
        assert w1.is_anomaly == w2.is_anomaly
        assert w1.vector.feature_vector == w2.vector.feature_vector


def test_all_supported_anomaly_scenarios():
    """Verify that all 7 anomaly scenarios are produced with valid labels and 12D vectors."""
    gen = SyntheticAuditGenerator(seed=123)
    ds = gen.generate_dataset(n_normal=10, n_per_anomaly=2)

    scenarios = set(ds.scenarios)
    expected_scenarios = {
        "NORMAL",
        "BULK_CREATION",
        "UNUSUAL_ACCESS",
        "UNUSUAL_MODIFICATION",
        "MASS_DELETION",
        "PRIVILEGE_ABUSE",
        "FAILED_AUTH",
        "OFF_HOURS_TIMING",
    }
    assert scenarios == expected_scenarios

    # Every window must have a valid 12D feature vector
    for w in ds.labeled_windows:
        assert len(w.vector.feature_vector) == FEATURE_DIM
        if w.scenario == "NORMAL":
            assert not w.is_anomaly
        else:
            assert w.is_anomaly


def test_dataset_train_val_test_splits_isolation():
    """Verify split separation with zero data leakage."""
    gen = SyntheticAuditGenerator(seed=999)
    train_ds, val_ds, test_ds = gen.generate_train_val_test_splits(
        n_train_normal=50,
        n_val_normal=20,
        n_val_anomaly_per_scenario=2,
        n_test_normal=30,
        n_test_anomaly_per_scenario=3
    )

    # Train must be 100% normal
    assert all(label == 0 for label in train_ds.labels)
    assert len(train_ds.vectors) == 50

    # Val must contain normal + anomalies
    assert sum(val_ds.labels) == 2 * 7  # 14 anomalies

    # Test must contain normal + anomalies
    assert sum(test_ds.labels) == 3 * 7  # 21 anomalies
    assert len(test_ds.vectors) == 30 + 21

    # Ensure windows in train, val, and test do not share time windows
    train_times = {w.vector.window_start for w in train_ds.labeled_windows}
    val_times = {w.vector.window_start for w in val_ds.labeled_windows}
    test_times = {w.vector.window_start for w in test_ds.labeled_windows}

    assert len(train_times.intersection(val_times)) == 0
    assert len(train_times.intersection(test_times)) == 0
    assert len(val_times.intersection(test_times)) == 0
