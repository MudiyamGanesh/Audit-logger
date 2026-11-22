"""Unit tests for Isolation Forest model training, calibration, and artifact management."""

import numpy as np
import pytest
from src.models.isolation_forest import IsolationForestModel
from src.models.calibration import ScoreCalibrator
from src.models.artifact_manager import ModelArtifactManager
from src.data.synthetic_generator import SyntheticAuditGenerator
from src.core.exceptions import InvalidInputError, IncompatibleModelError


def test_model_training_and_inference(temp_artifact_dir):
    """Verify end-to-end model training, score generation, and prediction output."""
    gen = SyntheticAuditGenerator(seed=42)
    train_ds = gen.generate_dataset(n_normal=80, n_per_anomaly=0)

    X_train = np.array([v.feature_vector for v in train_ds.vectors], dtype=np.float64)
    model = IsolationForestModel(model_version="test-v1.0", random_state=42)
    model.fit(X_train)

    assert model.is_trained
    assert model.model is not None
    assert model.calibrator is not None

    # Predict on test data
    test_ds = gen.generate_dataset(n_normal=10, n_per_anomaly=2)
    preds = model.predict_vectors(test_ds.vectors)

    assert len(preds) == len(test_ds.vectors)
    for p in preds:
        assert 0.0 <= p.anomaly_score <= 1.0
        assert isinstance(p.raw_score, float)
        assert isinstance(p.is_anomaly, bool)
        assert "values" in p.feature_snapshot
        assert "contributing_factors" in p.feature_snapshot


def test_score_calibration_stability_across_batches():
    """Verify that calibrated anomaly scores do NOT depend on batch composition."""
    gen = SyntheticAuditGenerator(seed=42)
    train_ds = gen.generate_dataset(n_normal=60, n_per_anomaly=0)
    X_train = np.array([v.feature_vector for v in train_ds.vectors], dtype=np.float64)

    model = IsolationForestModel(random_state=42)
    model.fit(X_train)

    test_ds = gen.generate_dataset(n_normal=20, n_per_anomaly=5)
    vectors = test_ds.vectors
    target_vec = vectors[0]

    # Evaluate target vector alone in a batch of 1
    single_pred = model.predict_vectors([target_vec])[0]

    # Evaluate target vector inside a diverse batch of 25
    batch_preds = model.predict_vectors(vectors)
    batch_target_pred = batch_preds[0]

    # CRITICAL: Score must be exactly identical down to 6 decimals!
    assert single_pred.raw_score == batch_target_pred.raw_score
    assert single_pred.anomaly_score == batch_target_pred.anomaly_score
    assert single_pred.severity == batch_target_pred.severity
    assert single_pred.is_anomaly == batch_target_pred.is_anomaly


def test_artifact_save_and_reload(temp_artifact_dir):
    """Verify model serialization and deserialization from disk."""
    gen = SyntheticAuditGenerator(seed=42)
    train_ds = gen.generate_dataset(n_normal=40, n_per_anomaly=0)
    X_train = np.array([v.feature_vector for v in train_ds.vectors], dtype=np.float64)

    model = IsolationForestModel(model_version="persist-v1.0", random_state=42)
    model.fit(X_train)

    mgr = ModelArtifactManager(artifact_dir=temp_artifact_dir)
    saved_dir = mgr.save_model(model, version="persist-v1.0")
    assert (saved_dir / "model.joblib").exists()
    assert (saved_dir / "metadata.json").exists()

    # Reload model from disk
    loaded_model = mgr.load_model("persist-v1.0")
    assert loaded_model.is_trained
    assert loaded_model.model_version == "persist-v1.0"
    assert loaded_model.feature_schema_version == model.feature_schema_version

    # Ensure predictions from loaded model match original model
    test_vec = train_ds.vectors[0]
    p_orig = model.predict_vectors([test_vec])[0]
    p_loaded = loaded_model.predict_vectors([test_vec])[0]

    assert p_orig.raw_score == p_loaded.raw_score
    assert p_orig.anomaly_score == p_loaded.anomaly_score


def test_invalid_input_matrix_rejected():
    """Model must reject matrices with invalid dimensions or insufficient samples."""
    model = IsolationForestModel()

    # Wrong feature dimension (5 instead of 12)
    X_invalid = np.ones((20, 5))
    with pytest.raises(InvalidInputError):
        model.fit(X_invalid)

    # Insufficient samples (< 5)
    X_few = np.ones((2, 12))
    with pytest.raises(InvalidInputError):
        model.fit(X_few)


def test_incompatible_feature_schema_rejection(temp_artifact_dir):
    """Artifact manager must reject models with mismatching schema version."""
    mgr = ModelArtifactManager(artifact_dir=temp_artifact_dir)
    version_dir = temp_artifact_dir / "incompatible-v1.0"
    version_dir.mkdir(parents=True)

    # Write dummy joblib and incompatible metadata
    import joblib, json
    joblib.dump({"dummy": True}, version_dir / "model.joblib")
    with open(version_dir / "metadata.json", "w") as f:
        json.dump({
            "model_name": "Test",
            "model_version": "incompatible-v1.0",
            "feature_schema_version": "99.0",  # Incompatible!
            "feature_dim": 12
        }, f)

    with pytest.raises(IncompatibleModelError):
        mgr.load_model("incompatible-v1.0")


def test_artifact_path_traversal_defense(temp_artifact_dir):
    """Artifact manager must prevent path traversal when saving or loading (F4S1-04)."""
    mgr = ModelArtifactManager(artifact_dir=temp_artifact_dir)

    # Test directory traversal resolution
    with pytest.raises(InvalidInputError):
        mgr.resolve_safe_version_dir("../../etc")

    with pytest.raises(InvalidInputError):
        mgr.resolve_safe_version_dir("nested/../../escape")

    # Test version identifier pattern validation
    with pytest.raises(InvalidInputError):
        mgr.validate_version_identifier("bad;version!")

    with pytest.raises(InvalidInputError):
        mgr.validate_version_identifier("version with spaces")

    with pytest.raises(InvalidInputError):
        mgr.validate_version_identifier("../traversal")

    # Valid version identifiers should pass
    mgr.validate_version_identifier("v1.0.0")
    mgr.validate_version_identifier("model-2026_01.1")
