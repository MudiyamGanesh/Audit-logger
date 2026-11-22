"""Controlled evaluation experiment runner for Isolation Forest anomaly detection."""

import json
from pathlib import Path
from typing import Any, Dict
import numpy as np

from src.data.synthetic_generator import SyntheticAuditGenerator
from src.models.isolation_forest import IsolationForestModel


def run_evaluation_experiment(seed: int = 42) -> Dict[str, Any]:
    """
    Execute controlled evaluation benchmark using reproducible synthetic datasets.
    Zero data leakage: Model trains on pure normal baseline, evaluated on unseen normal + anomaly scenarios.
    """
    print(f"=== Starting ML Anomaly Detection Evaluation Experiment (Seed: {seed}) ===")

    generator = SyntheticAuditGenerator(seed=seed)
    train_dataset, val_dataset, test_dataset = generator.generate_train_val_test_splits(
        n_train_normal=400,
        n_val_normal=60,
        n_val_anomaly_per_scenario=5,
        n_test_normal=150,
        n_test_anomaly_per_scenario=10  # 7 scenarios * 10 = 70 anomalous test windows
    )

    print(f"Training dataset: {len(train_dataset.vectors)} normal windows")
    print(f"Validation dataset: {len(val_dataset.vectors)} windows ({sum(val_dataset.labels)} anomalies)")
    print(f"Evaluation test dataset: {len(test_dataset.vectors)} windows ({sum(test_dataset.labels)} anomalies)")

    # 1. Train model on normal baseline
    X_train = np.array([v.feature_vector for v in train_dataset.vectors], dtype=np.float64)
    model = IsolationForestModel(
        model_name="IsolationForest-Eval",
        model_version="eval-v1.0",
        contamination=0.05,
        n_estimators=100,
        random_state=seed
    )
    model.fit(X_train)
    print("Model training complete.")

    # 2. Evaluate on unseen test dataset
    predictions = model.predict_vectors(test_dataset.vectors)
    y_true = np.array(test_dataset.labels)
    y_pred = np.array([1 if p.is_anomaly else 0 for p in predictions])
    scenarios = test_dataset.scenarios

    # 3. Compute overall confusion matrix and metrics
    tp = int(np.sum((y_true == 1) & (y_pred == 1)))
    tn = int(np.sum((y_true == 0) & (y_pred == 0)))
    fp = int(np.sum((y_true == 0) & (y_pred == 1)))
    fn = int(np.sum((y_true == 1) & (y_pred == 0)))

    total_samples = len(y_true)
    normal_samples = int(np.sum(y_true == 0))
    anomalous_samples = int(np.sum(y_true == 1))

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * (precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0
    accuracy = (tp + tn) / total_samples if total_samples > 0 else 0.0

    # 4. Scenario-specific metrics
    scenario_breakdown: Dict[str, Dict[str, Any]] = {}
    unique_scenarios = sorted(list(set(scenarios)))

    for scen in unique_scenarios:
        mask = np.array([s == scen for s in scenarios])
        scen_total = int(np.sum(mask))
        scen_detected = int(np.sum((mask) & (y_pred == 1)))

        if scen == "NORMAL":
            fpr = scen_detected / scen_total if scen_total > 0 else 0.0
            scenario_breakdown[scen] = {
                "total": scen_total,
                "flagged_as_anomaly": scen_detected,
                "correct_normal": scen_total - scen_detected,
                "false_positive_rate": round(fpr, 4),
                "accuracy": round(1.0 - fpr, 4)
            }
        else:
            detection_rate = scen_detected / scen_total if scen_total > 0 else 0.0
            scenario_breakdown[scen] = {
                "total": scen_total,
                "detected": scen_detected,
                "missed": scen_total - scen_detected,
                "detection_rate": round(detection_rate, 4)
            }

    results = {
        "summary": {
            "total_evaluation_samples": total_samples,
            "normal_samples": normal_samples,
            "anomalous_samples": anomalous_samples,
            "true_positives": tp,
            "true_negatives": tn,
            "false_positives": fp,
            "false_negatives": fn,
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "accuracy": round(accuracy, 4),
            "confusion_matrix": [
                [tn, fp],
                [fn, tp]
            ]
        },
        "scenario_breakdown": scenario_breakdown,
        "calibration_params": model.calibrator.to_dict()
    }

    # Print summary table
    print("\n" + "=" * 50)
    print("           EVALUATION METRICS SUMMARY")
    print("=" * 50)
    print(f"Total Evaluation Samples: {total_samples}")
    print(f"  - Normal Samples:       {normal_samples}")
    print(f"  - Anomalous Samples:    {anomalous_samples}")
    print("-" * 50)
    print(f"True Positives (TP):      {tp}")
    print(f"True Negatives (TN):      {tn}")
    print(f"False Positives (FP):     {fp}")
    print(f"False Negatives (FN):     {fn}")
    print("-" * 50)
    print(f"Precision:                {precision:.4f} ({precision * 100:.2f}%)")
    print(f"Recall:                   {recall:.4f} ({recall * 100:.2f}%)")
    print(f"F1-Score:                 {f1:.4f} ({f1 * 100:.2f}%)")
    print(f"Accuracy:                 {accuracy:.4f} ({accuracy * 100:.2f}%)")
    print("=" * 50)
    print("\nConfusion Matrix:")
    print("                Predicted Normal | Predicted Anomaly")
    print(f"Actual Normal  :      {tn:5d}      |      {fp:5d}")
    print(f"Actual Anomaly :      {fn:5d}      |      {tp:5d}")
    print("\nScenario Breakdown:")
    for scen, metrics in scenario_breakdown.items():
        if scen == "NORMAL":
            print(f"  - {scen:22s}: Total: {metrics['total']:2d} | FP: {metrics['flagged_as_anomaly']:2d} | FPR: {metrics['false_positive_rate'] * 100:.1f}%")
        else:
            print(f"  - {scen:22s}: Total: {metrics['total']:2d} | Detected: {metrics['detected']:2d} | Detection Rate: {metrics['detection_rate'] * 100:.1f}%")
    print("=" * 50)

    # Save to JSON
    output_path = Path(__file__).parent / "evaluation_results.json"
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
    print(f"Results saved to: {output_path}")

    return results


if __name__ == "__main__":
    run_evaluation_experiment(seed=42)
