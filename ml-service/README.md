# Audit Logger — Machine Learning Anomaly Detection Service

Independent Python FastAPI microservice providing unsupervised anomaly detection over audit activity logs using scikit-learn Isolation Forest.

Part of **Phase 4 (Stage 1)** of the Audit Logger enterprise compliance platform.

---

## 1. Architecture Overview

- **Service Framework:** FastAPI (Asynchronous Python REST API)
- **Model Engine:** scikit-learn `IsolationForest`
- **Feature Extraction:** Deterministic 12-dimensional sliding-window behavioral vectorizer
- **Score Calibration:** Stable empirical sigmoid calibration anchoring normal distribution at training time (zero per-batch min-max dependency)
- **Security Boundary:** Internal service key authentication (`X-Internal-Service-Key`)

---

## 2. Directory Structure

```
ml-service/
├── src/
│   ├── api/            # Route controllers (/health, /ready, /features, /models)
│   ├── core/           # Security, logging, centralized exceptions
│   ├── data/           # Deterministic synthetic audit generator (all 8 scenarios)
│   ├── features/       # 12D vectorizer and temporal window aggregation
│   ├── models/         # Isolation Forest wrapper, calibrator, artifact manager
│   ├── schemas/        # Pydantic schemas (audit, features, anomaly)
│   ├── config.py       # Pydantic BaseSettings
│   └── main.py         # FastAPI application entry point
├── tests/              # Automated unit and integration test suite
├── evaluation/         # Standalone evaluation & benchmarking runner
├── artifacts/          # Local persistent model artifacts (model.joblib + metadata.json)
├── pyproject.toml      # Project metadata & dependencies
└── requirements.txt    # Frozen dependency specification
```

---

## 3. Quick Start

### A. Run Locally
```bash
# Navigate to ml-service
cd ml-service

# Start FastAPI server via Uvicorn
python -m uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload
```

### B. Run Automated Tests
```bash
cd ml-service
pytest -v
```

### C. Run Evaluation Benchmark
```bash
cd ml-service
python -m evaluation.run_evaluation
```

---

## 4. 12-Dimensional Feature Vector Specification

| Index | Feature Name | Description |
| :---: | :--- | :--- |
| `f0` | `total_actions` | Total count of audit events in window |
| `f1` | `create_ratio` | Fraction of events that are resource creation (`CREATE`, `ATTACHMENT_UPLOAD`) |
| `f2` | `update_ratio` | Fraction of events that are modifications (`UPDATE`, `RESTORE`) |
| `f3` | `delete_ratio` | Fraction of events that are deletions (`DELETE`, `SOFT_DELETE`, `ATTACHMENT_DELETE`) |
| `f4` | `read_ratio` | Fraction of read / export events (`READ`, `EXPORT`) |
| `f5` | `security_mutation_count` | Count of role, permission, or status alterations |
| `f6` | `failed_auth_count` | Count of failed authentications or denied access attempts |
| `f7` | `off_hours_ratio` | Fraction of events occurring outside 08:00–19:00 UTC |
| `f8` | `weekend_ratio` | Fraction of events occurring on Saturday/Sunday (UTC) |
| `f9` | `distinct_ip_count` | Cardinality of distinct IP addresses used in window |
| `f10` | `distinct_entities_count` | Cardinality of distinct entity targets mutated or accessed |
| `f11` | `inter_arrival_variance` | Variance of delta-time between consecutive events in seconds |

---

## 5. API Endpoints

| Method | Path | Authentication | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | Public | Basic service health probe |
| `GET` | `/ready` | Public | Readiness probe checking active model availability |
| `POST` | `/api/v1/features/extract` | `X-Internal-Service-Key` | Extract 12D feature vectors from raw audit events |
| `POST` | `/api/v1/models/train` | `X-Internal-Service-Key` | Train a new Isolation Forest model & save artifact |
| `POST` | `/api/v1/models/predict` | `X-Internal-Service-Key` | Run anomaly detection inference & score calibration |
| `GET` | `/api/v1/models/active` | `X-Internal-Service-Key` | Inspect active model metadata & calibration stats |
| `GET` | `/api/v1/models/list` | `X-Internal-Service-Key` | List all persisted model versions |
