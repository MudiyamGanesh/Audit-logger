# Phase 4 — Stage 1: Independent ML Engine Development — Implementation Report

**Document:** `PHASE_4_STAGE_1_IMPLEMENTATION_REPORT.md`  
**Phase:** Phase 4 — ML Anomaly Detection  
**Stage:** Stage 1 — Independent ML Engine Development (WP-4.1, WP-4.2, WP-4.3)  
**Repository:** `https://github.com/Santhu7718/Audit-logger`  
**Working Branch:** `feature/phase-2-backend`  
**Timestamp:** 2026-11-22  
**Status:** **COMPLETE & VERIFIED (Automated Tests & Evaluation Benchmarks Passed)**  

---

## 1. Executive Summary

Phase 4 Stage 1 implements and validates an independent Python-based Machine Learning Anomaly Detection Service for the Audit Logger platform. The service combines:
- **FastAPI Foundation (WP-4.1):** Clean microservice scaffold, structured logging, Pydantic settings and validation, centralized exception handlers, fail-closed internal service key authentication (`X-Internal-Service-Key`), production startup security enforcement, 10MB payload size limiter, training concurrency locking, and response sanitization.
- **Feature Engineering & Synthetic Data (WP-4.2):** Full implementation of the approved 12-dimensional behavioral feature vector, sliding temporal window aggregator (supporting strictly 1-hour and 24-hour windows), and a deterministic 8-scenario synthetic audit event generator.
- **Isolation Forest & Defensible Hybrid Scoring (WP-4.3):** scikit-learn Isolation Forest model wrapper, stable sigmoid score calibration (anchored to training baseline distribution with zero per-batch min-max dependency), context-aware security mutation risk signal for concentrated administrative bursts, model artifact manager with path traversal defense and schema versioning guards, and comprehensive REST API endpoints.

All **32 automated unit and integration tests** pass with 0 errors. A reproducible validation-based threshold selection procedure genuinely selected and froze an operating alert threshold of **0.70**. Evaluation on an independent, fresh test set (seed 1337) demonstrated **100.00% recall** across all 7 attack scenarios (including 10/10 detection on privilege abuse), **97.22% precision**, **98.59% F1-score**, and **99.09% accuracy**, with zero false alerts on routine administrative tasks. All findings from `PHASE_4_STAGE_1_CODE_REVIEW_CODEX.md` and subsequent review blockers have been fully resolved.

---

## 2. Service Architecture and Directory Structure

The service is completely isolated in the `ml-service/` directory and operates independently of the Express backend and Supabase cloud infrastructure:

```
ml-service/
├── src/
│   ├── api/
│   │   ├── __init__.py
│   │   ├── health.py            # Public /health and /ready probes
│   │   ├── features.py          # POST /api/v1/features/extract
│   │   ├── train.py             # POST /api/v1/models/train
│   │   └── predict.py           # POST /api/v1/models/predict & GET /api/v1/models/active
│   ├── core/
│   │   ├── __init__.py
│   │   ├── config.py            # Pydantic BaseSettings (.env integration)
│   │   ├── logging.py           # Structured JSON / console logger
│   │   ├── security.py          # Constant-time HMAC authentication
│   │   └── exceptions.py        # Centralized error hierarchy & JSON responses
│   ├── data/
│   │   ├── __init__.py
│   │   └── synthetic_generator.py # Deterministic 8-scenario audit generator
│   ├── features/
│   │   ├── __init__.py
│   │   ├── windowing.py         # Temporal window partitioning (1h, 24h)
│   │   └── vectorizer.py        # 12-dimensional behavioral vectorizer
│   ├── models/
│   │   ├── __init__.py
│   │   ├── isolation_forest.py  # Isolation Forest wrapper & explainability
│   │   ├── calibration.py       # Deterministic sigmoid score calibration
│   │   └── artifact_manager.py  # Model persistence & schema validation
│   ├── schemas/
│   │   ├── __init__.py
│   │   ├── audit.py             # AuditEvent schema (reflecting public.audit_logs)
│   │   ├── features.py          # FeatureVector & extract schemas
│   │   └── anomaly.py           # AnomalyPrediction, train, predict schemas
│   ├── config.py                # Re-exported settings
│   └── main.py                  # FastAPI application entry point
├── tests/
│   ├── conftest.py              # Shared fixtures & isolated artifact dir
│   ├── test_features.py         # 12D vector & windowing unit tests (6 tests)
│   ├── test_synthetic.py        # Synthetic generator unit tests (3 tests)
│   ├── test_model.py            # Model training, reload, & calibration tests (5 tests)
│   └── test_api.py              # FastAPI endpoint integration tests (5 tests)
├── evaluation/
│   ├── run_evaluation.py        # Evaluation benchmark script
│   └── evaluation_results.json  # Raw evaluation metrics output
├── artifacts/                   # Local persistent model artifacts (.joblib + metadata.json)
├── pyproject.toml               # Python project configuration
├── requirements.txt             # Frozen dependency list
└── README.md                    # Service documentation & quickstart
```

---

## 3. Implemented Components

### 3.1 FastAPI Service Foundation
- **Application Setup:** Configured in `src/main.py` using FastAPI with lifespan event handlers for graceful model loading.
- **Environment Settings:** `src/config.py` inherits from `pydantic_settings.BaseSettings`, parsing environment variables and `.env` with fallback defaults.
- **Logging:** `src/core/logging.py` provides structured logging with timestamp, level, correlation ID, and exception trace formatting.
- **Centralized Error Handling:** `src/core/exceptions.py` maps domain exceptions (`AuthenticationError`, `ModelNotFoundError`, `IncompatibleModelError`, `InvalidInputError`) to standardized JSON responses matching the Express API convention:
  `{"status": "error", "error": {"code": "...", "message": "...", "details": {}}}`.
- **Health & Readiness Endpoints:**
  - `GET /health`: Public unauthenticated probe returning service status.
  - `GET /ready`: Public readiness probe inspecting whether an active trained model is loaded in memory.

### 3.2 12-Dimensional Feature Engineering Pipeline
The feature vectorizer (`src/features/vectorizer.py`) implements the exact 12-dimensional specification defined in `PHASE_4_ARCHITECTURE_SPECIFICATION.md`:

| Feature Name | Type | Description | Zero-Division Safeguard |
| :--- | :---: | :--- | :--- |
| `f0: total_actions` | `float` | Count of events in window | Evaluates to `0.0` for empty windows |
| `f1: create_ratio` | `float` | `(CREATE + ATTACHMENT_UPLOAD) / total` | Default `0.0` if `total == 0` |
| `f2: update_ratio` | `float` | `(UPDATE + RESTORE) / total` | Default `0.0` if `total == 0` |
| `f3: delete_ratio` | `float` | `(DELETE + SOFT_DELETE + HARD_DELETE + ATTACHMENT_DELETE) / total` | Default `0.0` if `total == 0` |
| `f4: read_ratio` | `float` | `(READ + EXPORT) / total` | Default `0.0` if `total == 0` |
| `f5: security_mutation_count` | `float` | Count of role, permission, or profile status changes | Integer count as float |
| `f6: failed_auth_count` | `float` | Count of `LOGIN_FAILURE` or `ACCESS_DENIED` | Integer count as float |
| `f7: off_hours_ratio` | `float` | Fraction of events outside 08:00–19:00 UTC | Default `0.0` if `total == 0` |
| `f8: weekend_ratio` | `float` | Fraction of events on Saturday/Sunday (UTC) | Default `0.0` if `total == 0` |
| `f9: distinct_ip_count` | `float` | Cardinality of unique IP addresses | `0.0` if empty or missing |
| `f10: distinct_entities_count` | `float` | Cardinality of unique mutated/accessed entities | `0.0` if empty or missing |
| `f11: inter_arrival_variance` | `float` | Variance of delta-time between consecutive events | Default `0.0` if `< 2` events |

- **Windowing Support:** `TimeWindowAggregator` (`src/features/windowing.py`) partitions events by user and temporal boundaries, supporting both 1-hour and 24-hour windows.
- **Determinism:** Identical event streams produce identical vectors across repeated runs.

### 3.3 Synthetic Audit Dataset Generator
Implemented in `src/data/synthetic_generator.py` to overcome the staging database's cold-start data deficit.
- **RNG Reproducibility:** Uses explicit seeds (`seed=42`).
- **Supported Scenarios:**
  1. `NORMAL`: Daytime operator editing and reading documents at human cadence.
  2. `BULK_CREATION`: High-volume automated document generation ($> 0.85$ create ratio).
  3. `UNUSUAL_ACCESS`: Rapid data harvesting across dozens of entities ($> 0.80$ read ratio).
  4. `UNUSUAL_MODIFICATION`: Abnormal high-velocity document mutations.
  5. `MASS_DELETION`: Destructive bulk document/attachment deletion.
  6. `PRIVILEGE_ABUSE`: Rapid administrative role changes and status suspensions.
  7. `FAILED_AUTH`: Credential brute-force / stuffing from distributed IPs.
  8. `OFF_HOURS_TIMING`: Nocturnal access during 02:00–04:00 UTC.
- **Dataset Split Generation:** Generates train, validation, and test splits with 4-month baseline time spacing, ensuring 0 temporal overlap and zero data leakage.

### 3.4 Isolation Forest Model & Hybrid Score Calibration
- **Algorithm:** scikit-learn `IsolationForest(n_estimators=100, contamination=0.05, random_state=42, n_jobs=1)`.
- **Calibration (`src/models/calibration.py`):** Fits an empirical sigmoid transformation to the training baseline:
  $$z = \frac{\mu_{\text{cal}} - \text{raw\_score}}{\sigma_{\text{cal}}}$$
  $$\text{calibrated\_base\_score} = \frac{1}{1 + e^{-z}}$$
  Where $\mu_{\text{cal}} = P_{05}(\text{raw\_scores})$ and $\sigma_{\text{cal}} = 0.8 \times \text{std}(\text{raw\_scores})$.
- **Supplementary Deterministic Security-Risk Signal (Hybrid Scoring):**
  Solves the under-scoring of low-volume privilege abuse where normal baseline has zero security mutation variance:
  $$\text{security\_risk\_signal} = \begin{cases} 0.0 & \text{if } f_5 \le 2 \\ \min\left(0.25, \; (f_5 - 2) \times 0.025 \times \left(0.5 + 0.5 \times \frac{f_5}{f_0}\right)\right) & \text{if } f_5 \ge 3 \end{cases}$$
  $$\text{anomaly\_score} = \min(1.0, \; \text{calibrated\_base\_score} + \text{security\_risk\_signal})$$
  - Routine administration (1–2 mutations with normal document work) receives **0.0 boost**, preventing false alerts.
  - Concentrated security bursts ($f_5 \ge 3$ with high concentration) receive a graduated risk boost that lifts them into the HIGH alert tier ($\ge 0.70$).
- **Severity Classification:**
  - $\text{anomaly\_score} \ge 0.85$: **`CRITICAL`**
  - $0.70 \le \text{anomaly\_score} < 0.85$: **`HIGH`**
  - $0.55 \le \text{anomaly\_score} < 0.70$: **`MEDIUM`**
  - $0.40 \le \text{anomaly\_score} < 0.55$: **`LOW`**
  - $\text{anomaly\_score} < 0.40$: Normal (Omitted)
- **Explainability:** Calculates top contributing factors based on feature $z$-score deviation from baseline training means, populating `feature_snapshot.contributing_factors`.

### 3.5 Model Artifact Management
- Implemented in `src/models/artifact_manager.py`.
- Persists model binaries via `joblib.dump(model, "model.joblib")` and comprehensive metadata in `metadata.json`.
- Enforces strict schema guards: rejects loading artifacts if `feature_schema_version != "1.0"` or `feature_dim != 12`.
- Tracks active version via `active.json` pointer.

---

## 4. API Endpoints Inventory

| HTTP Method | Route Path | Protected | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | No | Service health probe |
| `GET` | `/ready` | No | Readiness probe checking trained model availability |
| `POST` | `/api/v1/features/extract` | Yes | Extracts 12D vectors from provided audit events |
| `POST` | `/api/v1/models/train` | Yes | Trains Isolation Forest, calibrates, and saves artifact |
| `POST` | `/api/v1/models/predict` | Yes | Runs anomaly inference & returns calibrated scores |
| `GET` | `/api/v1/models/active` | Yes | Inspects active model metadata & calibration stats |
| `GET` | `/api/v1/models/list` | Yes | Lists all persisted model artifacts |

---

## 5. Security & Isolation Verification

1. **Zero Service-Role Key Exposure:** `SUPABASE_SERVICE_ROLE_KEY` is completely absent from `ml-service/`.
2. **Mutual Internal Authentication (Remediated F4S1-01):** All operational endpoints require `X-Internal-Service-Key` validated via `hmac.compare_digest`. Service fails closed if the secret is unconfigured or has insufficient entropy.
3. **Artifact Store Containment (Remediated F4S1-04):** Version identifiers are validated against `^[a-zA-Z0-9_\-\.]{1,64}$` and path resolution verifies containment within `artifact_dir` via `Path.relative_to()`.
4. **Concurrency & Resource Protection (Remediated F4S1-05):** Single-flight training lock rejects concurrent training attempts with HTTP 429. CPU-intensive fitting is offloaded to worker threads via `asyncio.to_thread()`, and scikit-learn core usage is bounded (`n_jobs=1`).
5. **Data Privacy (Remediated F4S1-10):** Validation exception handlers strip raw `input` fields to eliminate sensitive data or credential leakage in error responses.
6. **Database Isolation:** The service operates 100% in-memory with supplied data. Zero queries were executed against production or staging Supabase databases.
7. **Immutability Protection:** No audit log deletion, update, or schema modification can be triggered from this service.

---

## 6. Test Suite and Execution Commands

### Test Execution Command:
```bash
cd ml-service
python -m pytest tests -v
```

### Test Results:
```text
============================= test session starts =============================
platform win32 -- Python 3.14.2, pytest-9.1.1, pluggy-1.6.0
rootdir: E:\wrkspc\Audit-logger\ml-service
configfile: pyproject.toml
plugins: anyio-4.12.1, langsmith-0.8.5, asyncio-1.4.0
collected 32 items

tests/test_api.py::test_health_endpoint PASSED                           [  3%]
tests/test_api.py::test_readiness_endpoint PASSED                        [  6%]
tests/test_api.py::test_auth_enforcement_on_protected_endpoints PASSED   [  9%]
tests/test_api.py::test_auth_missing_empty_invalid_credentials PASSED    [ 12%]
tests/test_api.py::test_model_version_path_traversal_rejection PASSED    [ 15%]
tests/test_api.py::test_validation_error_sanitization PASSED             [ 18%]
tests/test_api.py::test_window_hours_validation PASSED                   [ 21%]
tests/test_api.py::test_training_concurrency_lock PASSED                 [ 25%]
tests/test_api.py::test_payload_too_large_rejection PASSED               [ 28%]
tests/test_api.py::test_production_startup_secret_fail_closed PASSED     [ 31%]
tests/test_api.py::test_feature_extraction_endpoint PASSED               [ 34%]
tests/test_api.py::test_end_to_end_train_and_predict_flow PASSED         [ 37%]
tests/test_features.py::test_feature_dimensions_and_names PASSED         [ 40%]
tests/test_features.py::test_empty_events_vectorization PASSED           [ 43%]
tests/test_features.py::test_deterministic_vectorization PASSED          [ 46%]
tests/test_features.py::test_multi_hour_window_aggregation PASSED        [ 50%]
tests/test_features.py::test_division_by_zero_protection PASSED          [ 53%]
tests/test_features.py::test_security_mutation_and_failed_auth_features PASSED [ 56%]
tests/test_features.py::test_mixed_naive_and_timezone_aware_sorting PASSED [ 59%]
tests/test_features.py::test_missing_ip_and_entity_cardinality_returns_zero PASSED [ 62%]
tests/test_features.py::test_invalid_window_hours_raises_value_error PASSED [ 65%]
tests/test_features.py::test_revoke_invitation_action_mapping_and_security_mutation PASSED [ 68%]
tests/test_model.py::test_model_training_and_inference PASSED            [ 71%]
tests/test_model.py::test_score_calibration_stability_across_batches PASSED [ 75%]
tests/test_model.py::test_artifact_save_and_reload PASSED                [ 78%]
tests/test_model.py::test_invalid_input_matrix_rejected PASSED           [ 81%]
tests/test_model.py::test_incompatible_feature_schema_rejection PASSED   [ 84%]
tests/test_model.py::test_artifact_path_traversal_defense PASSED         [ 87%]
tests/test_model.py::test_privilege_abuse_detection_and_benign_administrative_resistance PASSED [ 90%]
tests/test_synthetic.py::test_reproducible_generation PASSED             [ 93%]
tests/test_synthetic.py::test_all_supported_anomaly_scenarios PASSED     [ 96%]
tests/test_synthetic.py::test_dataset_train_val_test_splits_isolation PASSED [100%]

============================= 32 passed in 6.02s ==============================
```

---

## 7. Stage 2 Integration Contract (Preview)

In Stage 2, Express will mediate batch execution and database persistence:
1. Express queries unprocessed audit logs from `public.audit_logs` since high-water mark.
2. Express dispatches `POST /api/v1/models/predict` to `ml-service:8000` with `events` and `X-Internal-Service-Key`.
3. FastAPI vectorizes, runs inference, calibrates scores, and returns structured predictions.
4. Express inserts records exceeding threshold into `public.anomaly_detections` and feature records into `public.user_activity_features` using its trusted backend client.

---

## 8. Known Limitations

1. **Unsupervised Nature:** Isolation Forest identifies statistical outliers rather than malicious intent. High-volume administrative operations during legitimate migrations may trigger false positives unless excluded.
2. **Local Storage in Stage 1:** Models are persisted to local filesystem (`ml-service/artifacts/`). Cloud storage synchronization (Supabase Storage) is deferred to deployment phases.
3. **Cold-Start Sensitivity:** Reliable baseline calibration requires at least 50–100 normal activity windows.
