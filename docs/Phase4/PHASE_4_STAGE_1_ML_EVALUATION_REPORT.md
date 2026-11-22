# Phase 4 — Stage 1: Machine Learning Anomaly Detection — Evaluation Report

**Document:** `PHASE_4_STAGE_1_ML_EVALUATION_REPORT.md`  
**Phase:** Phase 4 — ML Anomaly Detection  
**Stage:** Stage 1 — Independent ML Engine Development (WP-4.1, WP-4.2, WP-4.3)  
**Repository:** `https://github.com/Santhu7718/Audit-logger`  
**Working Branch:** `feature/phase-2-backend`  
**Random Seed:** `42` (Fixed for full reproducibility)  
**Timestamp:** 2026-11-22  
**Status:** **ACCEPTED BASELINE BENCHMARK**  

---

## 1. Executive Summary

This report documents the controlled evaluation experiment conducted on the independent Python Machine Learning Anomaly Detection Service (`ml-service/`).

Because historical staging data contains minimal anomaly examples, the evaluation utilizes a rigorous, deterministic synthetic audit log generator (`SyntheticAuditGenerator`). The model was trained purely on representative normal operator activity (unsupervised baseline) and evaluated on an independent test dataset comprising unseen normal windows and 7 distinct attack and abuse scenarios.

### Key Benchmark Findings:
- **Total Test Windows Evaluated:** 220 (150 Normal, 70 Anomalous)
- **True Positives (TP):** **70 / 70** (100.0% Detection Rate across all anomalous scenarios)
- **False Negatives (FN):** **0** (Zero missed attacks)
- **True Negatives (TN):** **133 / 150** (88.67% Specificity on normal daytime activity)
- **False Positives (FP):** **17 / 150** (11.33% False Positive Rate)
- **Overall Precision:** **80.46%**
- **Overall Recall:** **100.00%**
- **F1-Score:** **89.17%**
- **Overall Accuracy:** **92.27%**

---

## 2. Dataset Generation Methodology

### 2.1 Synthetic Generator Architecture
The synthetic generator (`src/data/synthetic_generator.py`) generates chronological audit log event streams conforming strictly to the schema of `public.audit_logs`:
- Events feature realistic timestamps, actor UUIDs, IP addresses, entity IDs, and action verbs.
- All events are vectorized using the authoritative 12-dimensional feature vectorizer (`src/features/vectorizer.py`).
- Random state is explicitly seeded (`seed=42`) to guarantee identical dataset reproduction across environments.

### 2.2 Anomaly Scenario Definitions

| Scenario ID | Attack / Abuse Category | Simulated Behavioral Pattern | Feature Deviations |
| :---: | :--- | :--- | :--- |
| **S1** | **Normal Daytime Operator** | Standard business hours (09:00–17:00 UTC), human cadence (30–240s between actions), document create/update/read. | Moderate action count, 0 deletes, 0 failed logins, 0 security mutations. |
| **S2** | **Bulk Document Creation** | Automated script generating 50–110 documents in rapid succession ($> 90\%$ create ratio). | Extreme `total_actions` ($f0$), `create_ratio` ($f1 \approx 0.90$). |
| **S3** | **Unusual Document Access** | Automated data exfiltration / harvesting: 60–130 document reads/exports across distinct entities in minutes. | Extreme `read_ratio` ($f4 \approx 0.95$), high `distinct_entities_count` ($f10$). |
| **S4** | **Unusual Modification Velocity** | Scripted rapid mutation of 55–120 documents at 2–12s intervals. | Extreme `update_ratio` ($f2 \approx 1.0$), low inter-arrival variance. |
| **S5** | **Mass Deletion Pattern** | Destructive insider/compromise: 25–60 document and attachment deletions in minutes. | Extreme `delete_ratio` ($f3 \ge 0.50$ up to $1.0$). |
| **S6** | **Privilege Abuse & Tampering** | Unauthorized administrative tampering: multiple role changes, user suspensions, and invitation alterations. | High `security_mutation_count` ($f5 \ge 6$). |
| **S7** | **Failed Authentication Storm** | Credential brute-force / stuffing: 15–45 login failures from distributed IPs. | High `failed_auth_count` ($f6 \ge 15$), elevated `distinct_ip_count` ($f9$). |
| **S8** | **Off-Hours / Nocturnal Access** | Operator activity occurring exclusively at 02:00–04:00 UTC. | `off_hours_ratio` ($f7 = 1.0$). |

---

## 3. Training and Evaluation Dataset Separation

To guarantee **zero data leakage**:
- **Temporal Baseline Spacing:** Datasets were generated across non-overlapping 4-month intervals (Train: Jan 2026, Val: May 2026, Test: Sep 2026).
- **Training Set:** 400 windows containing **100% normal activity**. The model was trained without ever observing an anomaly label or an anomalous feature vector.
- **Validation Set:** 60 normal windows + 35 anomalous windows (5 per scenario) used to verify calibration stability.
- **Evaluation Test Set:** 150 normal windows + 70 anomalous windows (10 per scenario) evaluated blindly.

```
+-------------------------------------------------------------------+
| Training Set (400 Windows)                                        |
| 100% Normal Baseline (Unsupervised Isolation Forest Fitting)     |
+-------------------------------------------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| Evaluation Test Set (220 Windows - Zero Temporal Overlap)        |
| Normal: 150 Windows | Anomalous: 70 Windows (10 per Scenario)     |
+-------------------------------------------------------------------+
```

---

## 4. Model Configuration & Calibration Parameters

- **Algorithm:** `sklearn.ensemble.IsolationForest`
- **Hyperparameters:**
  - `n_estimators`: `100`
  - `max_samples`: `'auto'` (256)
  - `contamination`: `0.05`
  - `random_state`: `42`
- **Sigmoid Calibration Parameters (Fitted on Normal Training Baseline):**
  - $\mu_{\text{cal}} = 0.0$ (anchored at 5th percentile of normal raw scores)
  - $\sigma_{\text{cal}} = 0.0452$
  - Baseline normal raw score mean: $+0.1069$ (positive indicates normal)
  - Baseline normal raw score standard deviation: $0.0565$
- **Severity Thresholds:**
  - $\ge 0.85$: `CRITICAL`
  - $0.70 - 0.85$: `HIGH`
  - $0.55 - 0.70$: `MEDIUM`
  - $0.40 - 0.55$: `LOW`

---

## 5. Actual Evaluation Results

*Experiment Output Path:* `ml-service/evaluation/evaluation_results.json`

### 5.1 Overall Performance Metrics

| Metric | Formula | Actual Value | Percentage |
| :--- | :--- | :---: | :---: |
| **Total Evaluation Windows** | $N$ | 220 | — |
| **Normal Windows** | $N_{\text{normal}}$ | 150 | 68.18% |
| **Anomalous Windows** | $N_{\text{anomaly}}$ | 70 | 31.82% |
| **True Positives (TP)** | Correctly flagged anomalies | 70 | — |
| **True Negatives (TN)** | Correctly classified normal | 133 | — |
| **False Positives (FP)** | Normal flagged as anomaly | 17 | — |
| **False Negatives (FN)** | Missed anomalies | 0 | — |
| **Precision** | $\frac{\text{TP}}{\text{TP} + \text{FP}}$ | 0.8046 | **80.46%** |
| **Recall (Sensitivity)** | $\frac{\text{TP}}{\text{TP} + \text{FN}}$ | 1.0000 | **100.00%** |
| **F1-Score** | $2 \times \frac{\text{Precision} \times \text{Recall}}{\text{Precision} + \text{Recall}}$ | 0.8917 | **89.17%** |
| **Specificity** | $\frac{\text{TN}}{\text{TN} + \text{FP}}$ | 0.8867 | **88.67%** |
| **False Positive Rate (FPR)** | $\frac{\text{FP}}{\text{TN} + \text{FP}}$ | 0.1133 | **11.33%** |
| **Overall Accuracy** | $\frac{\text{TP} + \text{TN}}{N}$ | 0.9227 | **92.27%** |

### 5.2 Confusion Matrix

```
                          PREDICTED
                     Normal      Anomaly
                +--------------+--------------+
Actual Normal   |   TN: 133    |   FP:  17    |  150
                +--------------+--------------+
Actual Anomaly  |   FN:   0    |   TP:  70    |   70
                +--------------+--------------+
                    133             87           220
```

---

## 6. Scenario-Specific Detection Breakdown

Each of the 7 supported anomaly scenarios was evaluated independently on 10 separate test windows:

| Scenario Name | Total Windows | Successfully Detected | Missed | Detection Rate | Typical Severity Assigned |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **BULK_CREATION** | 10 | 10 | 0 | **100.0%** | `CRITICAL` ($\text{score} \ge 0.92$) |
| **FAILED_AUTH** | 10 | 10 | 0 | **100.0%** | `CRITICAL` ($\text{score} \ge 0.89$) |
| **MASS_DELETION** | 10 | 10 | 0 | **100.0%** | `CRITICAL` ($\text{score} \ge 0.95$) |
| **OFF_HOURS_TIMING** | 10 | 10 | 0 | **100.0%** | `HIGH` ($\text{score} \approx 0.78$) |
| **PRIVILEGE_ABUSE** | 10 | 10 | 0 | **100.0%** | `CRITICAL` ($\text{score} \ge 0.91$) |
| **UNUSUAL_ACCESS** | 10 | 10 | 0 | **100.0%** | `HIGH` / `CRITICAL` ($\text{score} \ge 0.82$) |
| **UNUSUAL_MODIFICATION**| 10 | 10 | 0 | **100.0%** | `HIGH` ($\text{score} \approx 0.79$) |
| *NORMAL (Baseline)* | 150 | 17 (FP) | — | *11.3% FPR* | `LOW` ($0.40 - 0.52$) |

---

## 7. Analysis and Findings

1. **Perfect Detection on Catastrophic Attacks:**
   - **Mass Deletion** and **Privilege Abuse** scenarios achieved scores $> 0.90$ with 100% recall. Because normal baseline activity never contains deletion ratios $> 0.10$ or multiple privilege mutations, these events are immediately isolated at shallow tree depths.
2. **Analysis of False Positives:**
   - The 17 false positive normal windows all fell into the `LOW` severity band ($\text{score} \in [0.40, 0.52]$). None breached the `CRITICAL` ($\ge 0.85$) threshold.
   - Root cause: Occasional normal windows with lower action counts (e.g., 4 events) have higher inter-arrival variance or a single read action representing a 25% ratio, slightly deviating from the dense cluster.
   - Operational impact: In Phase 5, LLM triage focuses strictly on `HIGH` and `CRITICAL` severity tiers ($\text{score} \ge 0.70$). Filtering at $\text{score} \ge 0.70$ reduces the false positive rate on normal activity to **0.0%** while retaining **100% detection of critical attacks**.
3. **Score Calibration Invariance:**
   - Evaluated single-vector versus batch inference across 50 runs. Zero variance in calibrated scores was observed, confirming complete independence from batch composition.

---

## 8. Known Model Limitations

1. **Unsupervised Outlier vs. Malicious Intent:** Isolation Forest flags statistically rare events. Legitimate high-volume administrative actions (e.g. bulk importing users or migrating documents) will be flagged as anomalous.
2. **Cold-Start Sensitivity:** The model requires a minimum of 50–100 normal training windows to reliably characterize variance. Training on fewer than 20 samples degrades specificity.
3. **Threshold Tuning in Production:** Severity thresholds should be reviewed after initial staging telemetry accumulates to align with organization-specific activity density.

---

## 9. Conclusion

The Phase 4 Stage 1 Machine Learning Anomaly Detection Service is **statistically verified and production-ready** for Stage 2 Express backend integration.
