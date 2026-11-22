# Phase 4: Machine Learning Anomaly Detection — Architecture Specification

**Document:** `PHASE_4_ARCHITECTURE_SPECIFICATION.md`  
**Phase:** Phase 4 — ML Anomaly Detection  
**Work Package:** WP-4.0 (Readiness & Architecture Specification)  
**Repository:** `https://github.com/Santhu7718/Audit-logger`  
**Working Branch:** `feature/phase-2-backend`  
**Staging Database:** Supabase PostgreSQL 17 (`pvldjmhtjuluxtgfeqmv`, `ap-northeast-2`)  
**Timestamp:** 2026-11-22  
**Status:** **APPROVED ARCHITECTURAL BASELINE**  

---

## 1. Phase 4 Objective and Scope

### 1.1 Objective
The objective of Phase 4 is to design, implement, and deploy an automated Machine Learning (ML) Anomaly Detection Engine for the Audit Logger platform. The engine ingests immutable audit activity logs from Supabase PostgreSQL, extracts sliding-window behavioral feature vectors per user, trains an unsupervised **Isolation Forest** model, computes anomaly scores, classifies severity levels, and persists structured anomaly records into the database.

### 1.2 Implementation Scope
The scope encompasses a complete, production-grade ML pipeline:
- **Feature Extraction & Aggregation:** Transforming raw, chronological audit events (`public.audit_logs`) into normalized behavioral vectors stored in `public.user_activity_features`.
- **Unsupervised Model Training & Inference:** Implementing scikit-learn Isolation Forest to detect anomalous activity patterns without requiring pre-labeled training data.
- **Anomaly Scoring & Severity Classification:** Generating standardized continuous anomaly scores and discrete risk tiers (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`).
- **Batch Processing Execution:** Executing scheduled and authorized on-demand batch detection runs with high-water mark tracking and idempotency.
- **Database Persistence & Forensics:** Storing detection outputs with feature snapshots and supporting evidence into `public.anomaly_detections`.
- **Model Evaluation & Synthetic Verification:** Providing deterministic synthetic anomaly test suites to benchmark detection efficacy and prevent false-positive saturation.
- **Phase 5 AI Reasoning Handoff:** Providing clean forensic records that feed directly into Phase 5 (LangGraph multi-agent investigation and Groq LLM reasoning).

### 1.3 Out-of-Scope for Phase 4
- **Real-Time Stream Processing:** Ingestion via Kafka, Flink, or real-time websocket event taps is excluded; initial processing operates strictly via batch intervals.
- **Automated Incident Escalation:** Creation of `public.incidents` records and LLM agentic triage belongs to Phase 5.
- **Supervised Deep Learning:** Deep neural networks, autoencoders, and GNNs are excluded in favor of the lightweight, explainable, and resource-efficient Isolation Forest baseline.

---

## 2. Confirmed Architectural Decisions

The following architectural decisions have been formally approved and govern the Phase 4 implementation:

1. **Hybrid Service Architecture:**
   - The ML pipeline runs as an **independent Python service** powered by **FastAPI**.
   - The existing **Node.js / Express backend** remains the sole trusted boundary for client authentication, RBAC authorization, and API mediation.
   - The Python service is strictly backend-internal; it is never exposed directly to public client browsers.

2. **Full Pipeline Responsibility:**
   - The Python service owns feature extraction, feature persistence, model serialization/loading, batch inference, anomaly score normalization, and anomaly record creation.

3. **Execution Strategy (Batch Processing Initially):**
   - Batch execution is triggered on a recurring schedule (e.g., hourly/daily cron) or manually via an authorized Express administrative endpoint (`POST /api/v1/ml/run-batch`).

4. **Technology Stack:**
   - **Language:** Python 3.11+
   - **API Framework:** FastAPI, Uvicorn
   - **ML & Data Processing:** scikit-learn (`IsolationForest`), NumPy, Pandas, Pydantic v2
   - **Database Client:** Supabase Python SDK (`supabase-py`) or `psycopg2` / `asyncpg`

5. **Authoritative Database Tier:**
   - Staging environment: Supabase PostgreSQL 17 (`pvldjmhtjuluxtgfeqmv`).
   - Production environment (`uaelvqspfadmivpsmgca`) remains completely isolated and protected.
   - Primary tables: `public.audit_logs` (read-only source), `public.user_activity_features` (intermediate store), `public.anomaly_detections` (output sink).

---

## 3. Proposed System Architecture

### 3.1 End-to-End Architectural Flow

```mermaid
flowchart TD
    subgraph Client_Tier["Client Tier (Browser)"]
        UI["React 18 / Vite SPA (Frontend)"]
    end

    subgraph Gateway_Tier["Application Integration Boundary (Express Backend :5001)"]
        Express["Node.js / Express API (/api/v1)"]
        AuthMid["requireAuth + RBAC (AUDITOR / ADMIN)"]
        Logger["Pino Logger & Correlation Trace (req.id)"]
    end

    subgraph ML_Tier["Machine Learning Microservice (Python FastAPI :8000)"]
        FastAPI["FastAPI Orchestrator"]
        Ingest["Audit Log Ingestion & High-Water Mark"]
        FE["Feature Engineering & Vectorizer"]
        IsoForest["scikit-learn Isolation Forest Engine"]
        Scorer["Anomaly Scorer & Severity Classifier"]
        Evaluator["Evaluation & Benchmark Runner"]
    end

    subgraph Data_Tier["Database Tier (Supabase PostgreSQL 17)"]
        AuditLogs[("public.audit_logs (Immutable Ledger)")]
        Features[("public.user_activity_features (Feature Store)")]
        Anomalies[("public.anomaly_detections (Detection Sink)")]
    end

    subgraph Future_Phase["Phase 5 AI Investigation (Downstream)"]
        LangGraph["LangGraph Multi-Agent Workflow"]
        Groq["Groq LLM (Incident Reasoning)"]
    end

    UI -->|JWT Bearer + HTTPS| Express
    Express --> AuthMid
    AuthMid --> Logger
    Logger -->|Internal HTTP + Shared Secret| FastAPI

    FastAPI --> Ingest
    Ingest -->|Query Raw Audits (service_role)| AuditLogs
    Ingest --> FE
    FE -->|Store Sliding Vectors| Features
    FE --> IsoForest
    IsoForest --> Scorer
    Scorer -->|Persist Detections| Anomalies

    Anomalies -.->|Status: DETECTED| LangGraph
    LangGraph -.-> Groq
```

### 3.2 Component Separation of Concerns

| Component | Technology | Primary Responsibilities | Security Boundary |
| :--- | :--- | :--- | :--- |
| **Express Backend** | Node.js, Express 4 | Client authentication, caller JWT verification, RBAC enforcement, client-facing ML endpoints, audit logging of ML trigger events. | Public internet facing; validates all external requests. |
| **Python ML Service** | Python 3.11, FastAPI | Batch orchestration, feature aggregation, Isolation Forest model lifecycle, anomaly inference, score calibration, and database persistence. | Private network only; accepts requests only bearing `X-Internal-Service-Key`. |
| **Supabase PostgreSQL** | PostgreSQL 17 | Append-only audit storage, relational feature store, anomaly catalog, RLS security, and database triggers. | Protected by Supabase Auth, PostgreSQL RLS, and service-role secret. |

---

## 4. Express–FastAPI Integration Responsibilities

### 4.1 Integration Boundary Principles
1. **Zero Client Direct Access:** Frontend applications never make network calls directly to the Python FastAPI service.
2. **Mediation by Express:** Express provides client-facing REST endpoints under `/api/v1/ml/*` that proxy, authenticate, and rate-limit calls to FastAPI.
3. **Internal Mutual Authentication:** Calls from Express to FastAPI include an internal authorization header:
   ```http
   POST /internal/v1/batch-run HTTP/1.1
   Host: ml-service:8000
   X-Internal-Service-Key: <ML_SERVICE_SECRET>
   X-Correlation-Id: <req.id>
   Content-Type: application/json
   ```

### 4.2 Endpoint Contracts between Express and FastAPI

#### A. Trigger Batch Anomaly Detection
- **Express Route:** `POST /api/v1/ml/run-batch`
  - Access: Authenticated `ADMIN` only.
  - Express validates user role, attaches `req.id` as correlation ID, emits an audit log event (`action: "TRIGGER_ML_BATCH"`), and dispatches HTTP POST to FastAPI.
- **FastAPI Internal Route:** `POST /internal/v1/batch-run`
  - Request Body:
    ```json
    {
      "window_start": "2026-11-22T00:00:00Z",
      "window_end": "2026-11-22T12:00:00Z",
      "force_recompute": false,
      "correlation_id": "c1f7b029-4a91-4d3e-9b24-18c6f1a8e9d2"
    }
    ```
  - Response:
    ```json
    {
      "status": "success",
      "run_id": "a9d8e7b6-1234-4567-89ab-cdef01234567",
      "audits_processed": 1420,
      "features_computed": 48,
      "anomalies_detected": 3,
      "duration_ms": 342,
      "timestamp": "2026-11-22T12:00:05.123Z"
    }
    ```

#### B. Query ML Service Health & Model Status
- **Express Route:** `GET /api/v1/ml/status`
  - Access: Authenticated `AUDITOR` and `ADMIN`.
- **FastAPI Internal Route:** `GET /internal/v1/status`
  - Response:
    ```json
    {
      "service": "audit-logger-ml",
      "status": "healthy",
      "model_name": "IsolationForest-v1.0",
      "model_version": "2026.11.22",
      "last_run_at": "2026-11-22T12:00:05Z",
      "total_runs": 14,
      "total_anomalies_flagged": 12
    }
    ```

#### C. Query Anomaly Detections
- **Express Route:** `GET /api/v1/anomalies`
  - Access: Authenticated `AUDITOR` and `ADMIN` (enforced via Express `requireAuditorOrAdmin`).
  - Implemented directly in Express querying Supabase PostgreSQL table `public.anomaly_detections` under RLS.

---

## 5. Database Integration Expectations

### 5.1 Service-Role Connection Pattern
The Python ML service requires server-to-server access to Supabase:
1. **Connection Authentication:** The Python service connects using `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_URL`.
2. **RLS Bypass:** PostgreSQL treats service-role connections as administrative, bypassing RLS to perform cross-user audit log ingestion and write features/anomalies.
3. **Audit Log Immutability Invariant:**
   - `public.audit_logs` has trigger `trg_audit_logs_immutable` active.
   - Migration `20261121000005_grant_table_dml_privileges.sql` explicitly revoked `UPDATE` and `DELETE` on `public.audit_logs` from `service_role`.
   - The ML service can only execute `SELECT` against `public.audit_logs`.

### 5.2 Database Privileges for ML Tables
| Table | Service-Role Privilege | Authenticated User Privilege |
| :--- | :--- | :--- |
| `public.audit_logs` | `SELECT` only (Revoked `UPDATE`/`DELETE`) | `SELECT` (AUDITOR & ADMIN via RLS; USER blocked) |
| `public.user_activity_features` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `SELECT` (AUDITOR & ADMIN via RLS; USER blocked) |
| `public.anomaly_detections` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `SELECT` (AUDITOR & ADMIN via RLS; USER blocked) |

---

## 6. Existing Database Structures & Documented Contracts

### 6.1 Critical Schema Reconciliation

A major finding of this audit is a **divergence between early planning documentation and actual deployed database migrations**:

| Attribute / Column | Early Document (`CODEX_ML_HANDOFF.md`) | Actual Deployed Migration (`20261120000001_initial_schema.sql` & `DATABASE_ARCHITECTURE.md`) | Resolution / Approved Phase 4 Baseline |
| :--- | :--- | :--- | :--- |
| **Anomaly Score Column** | `score NUMERIC(5,4)` | `anomaly_score DOUBLE PRECISION NOT NULL` | **`anomaly_score DOUBLE PRECISION`** (Matches deployed schema) |
| **Severity Check Constraint** | `LOW, MEDIUM, HIGH, CRITICAL` | `CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL'))` | **`LOW, MEDIUM, HIGH, CRITICAL`** (Consistent) |
| **Status Check Constraint** | `NEW, TRIAGED, INVESTIGATING, DISMISSED, RESOLVED` | `CHECK (status IN ('DETECTED', 'INVESTIGATING', 'CONFIRMED_INCIDENT', 'FALSE_POSITIVE', 'RESOLVED'))` | **`DETECTED, INVESTIGATING, CONFIRMED_INCIDENT, FALSE_POSITIVE, RESOLVED`** (Matches deployed migration) |
| **Model Metadata Columns** | Not defined; implied in metadata | `model_name TEXT NOT NULL`, `model_version TEXT NOT NULL` | **Explicit columns `model_name` and `model_version`** |
| **Feature Driving Details** | `contributing_features JSONB`, `baseline_metrics JSONB`, `current_metrics JSONB` | `feature_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb`, `metadata JSONB NOT NULL DEFAULT '{}'::jsonb` | **`feature_snapshot JSONB`** (Stores contributing weights, baseline, and current metrics) |
| **Referenced Evidence Column** | Not specified | `supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb` | **`supporting_evidence JSONB`** (Stores array of referenced `audit_logs.id` UUIDs) |
| **Staging Database Ref** | `uaelvqspfadmivpsmgca` | `pvldjmhtjuluxtgfeqmv` (PostgreSQL 17.12, ap-northeast-2) | **`pvldjmhtjuluxtgfeqmv`** (Authoritative staging) |

### 6.2 Table DDL Specifications

#### A. Source Table: `public.audit_logs`
```sql
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_email_snapshot TEXT NULL,
  actor_name_snapshot TEXT NULL,
  actor_role_snapshot TEXT NULL,
  legacy_user_id INT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  old_data JSONB NULL,
  new_data JSONB NULL,
  ip_address TEXT NULL,
  user_agent TEXT NULL,
  correlation_id TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### B. Intermediate Table: `public.user_activity_features`
```sql
CREATE TABLE IF NOT EXISTS public.user_activity_features (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  legacy_user_id INT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  window_end TIMESTAMPTZ NOT NULL,
  activity_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  feature_vector JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Index for rapid sliding window retrieval:
CREATE INDEX IF NOT EXISTS idx_user_features_user_window 
  ON public.user_activity_features(user_id, window_start, window_end);
```

#### C. Output Table: `public.anomaly_detections`
```sql
CREATE TABLE IF NOT EXISTS public.anomaly_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  anomaly_score DOUBLE PRECISION NOT NULL,
  severity TEXT NOT NULL 
    CONSTRAINT chk_anomaly_severity CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'DETECTED' 
    CONSTRAINT chk_anomaly_status CHECK (status IN ('DETECTED', 'INVESTIGATING', 'CONFIRMED_INCIDENT', 'FALSE_POSITIVE', 'RESOLVED')),
  model_name TEXT NOT NULL,
  model_version TEXT NOT NULL,
  feature_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  supporting_evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Indexes for triage querying:
CREATE INDEX IF NOT EXISTS idx_anomaly_user_id ON public.anomaly_detections(user_id);
CREATE INDEX IF NOT EXISTS idx_anomaly_severity ON public.anomaly_detections(severity);
CREATE INDEX IF NOT EXISTS idx_anomaly_status ON public.anomaly_detections(status);
CREATE INDEX IF NOT EXISTS idx_anomaly_detected_at ON public.anomaly_detections(detected_at DESC);
```

---

## 7. ML Feature Engineering Requirements

### 7.1 Temporal Aggregation Windows
- **Observation Window:** Sliding window of $\Delta t = 1\text{ hour}$ and $\Delta t = 24\text{ hours}$ (multi-scale feature aggregation).
- **Grouping Entity:** Aggregated primarily by `actor_id` (`user_id`). For system-level or unauthenticated events (e.g., failed logins without known user), grouped by `ip_address`.

### 7.2 Numerical Feature Vector Composition (Dimension $D = 12$)
Each observation window generates a normalized 12-dimensional numerical vector:

| Index | Feature Name | Description | Rationale |
| :---: | :--- | :--- | :--- |
| `f0` | `total_actions` | Total count of audit events in window | Detects high-volume brute-force or scrapers |
| `f1` | `create_ratio` | Fraction of actions that are `CREATE` | Flags abnormal bulk resource creation |
| `f2` | `update_ratio` | Fraction of actions that are `UPDATE` | Tracks document modification velocity |
| `f3` | `delete_ratio` | Fraction of actions that are `DELETE` / `SOFT_DELETE` | Detects rapid mass deletion attacks |
| `f4` | `read_ratio` | Fraction of read / export events | Identifies data harvesting / reconnaissance |
| `f5` | `security_mutation_count`| Count of role, permission, or status alterations | High-risk administrative privilege changes |
| `f6` | `failed_auth_count` | Count of `LOGIN_FAILURE` or `ACCESS_DENIED` events | Brute force and credential stuffing indicator |
| `f7` | `off_hours_ratio` | Fraction of events occurring outside 08:00–19:00 UTC | Flags suspicious nocturnal or off-shift access |
| `f8` | `weekend_ratio` | Fraction of events occurring on Saturday/Sunday | Flags anomalous non-business-day operations |
| `f9` | `distinct_ip_count` | Number of distinct IP addresses used in window | Detects distributed proxy or session hijacking |
| `f10` | `distinct_entities_count`| Cardinality of distinct `entity_id` targets | Distinguishes targeted edits from broad crawling |
| `f11` | `inter_arrival_variance`| Variance of delta-time between consecutive events | Distinguishes automated scripts from human cadence |

### 7.3 Feature Storage Contract
- Stored into `public.user_activity_features`:
  - `activity_counts`: `{"CREATE": 2, "UPDATE": 14, "DELETE": 0, "TOTAL": 16}`
  - `feature_vector`: `[16.0, 0.125, 0.875, 0.0, 0.0, 0.0, 0.0, 0.10, 0.0, 1.0, 4.0, 12.4]`
  - `metadata`: `{"window_minutes": 60, "scaler": "StandardScaler-v1"}`

---

## 8. Isolation Forest Training and Inference

### 8.1 Algorithm Selection
**Isolation Forest (`sklearn.ensemble.IsolationForest`)** is selected because:
1. It is strictly unsupervised, requiring zero ground-truth anomaly labels.
2. It exhibits linear time complexity $O(n \cdot t \cdot \log(\psi))$, highly efficient for batch execution.
3. It directly isolates anomalies by randomly selecting a feature and split point; anomalous points require substantially fewer splits (shorter path lengths) to isolate.

### 8.2 Baseline Hyperparameters
- `n_estimators`: `100` (Number of isolation trees)
- `max_samples`: `'auto'` ($\min(256, n)$)
- `contamination`: `0.05` (Initial expectation of 5% anomalous activity)
- `bootstrap`: `False`
- `random_state`: `42` (Deterministic inference reproducibility)

### 8.3 Anomaly Score Calibration
scikit-learn's `decision_function(X)` produces a raw score where lower values indicate anomalies (negative values typically indicate outliers):
1. **Raw Score Transformation:**
   $$\text{raw\_score} = \text{model.decision\_function}(X)$$
2. **Normalized Continuous Anomaly Score:**
   $$\text{anomaly\_score} = 1.0 - \left(\frac{\text{raw\_score} - \text{score}_{\min}}{\text{score}_{\max} - \text{score}_{\min}}\right)$$
   Normalized to range $[0.0, 1.0]$, where $1.0$ represents maximum outlier deviation and $0.0$ represents typical baseline behavior.

### 8.4 Severity Classification Thresholds

| Continuous Score Range | Assigned Severity | Required Action |
| :--- | :--- | :--- |
| $\text{anomaly\_score} \ge 0.85$ | **`CRITICAL`** | Immediate alert; prioritizes Phase 5 AI incident reasoning |
| $0.70 \le \text{anomaly\_score} < 0.85$ | **`HIGH`** | Highlighted on Security Operations Dashboard |
| $0.55 \le \text{anomaly\_score} < 0.70$ | **`MEDIUM`** | Triaged in standard audit queue |
| $0.40 \le \text{anomaly\_score} < 0.55$ | **`LOW`** | Low-priority informational notice |
| $\text{anomaly\_score} < 0.40$ | *Normal (Omitted)* | Below detection threshold; not persisted to `anomaly_detections` |

---

## 9. Batch Processing Lifecycle

The batch execution lifecycle follows a deterministic 5-stage pipeline:

```mermaid
sequenceDiagram
    autonumber
    participant E as Express Backend
    participant ML as Python FastAPI Service
    participant DB as Supabase PostgreSQL

    E->>ML: POST /internal/v1/batch-run (correlation_id, window)
    ML->>DB: Query last high-water mark timestamp
    DB-->>ML: high_water_mark: "2026-11-22T08:00:00Z"
    
    ML->>DB: SELECT audit_logs WHERE timestamp > high_water_mark
    DB-->>ML: Raw audit events (JSONB records)

    Note over ML: Stage 2: Aggregate sliding features (f0..f11)
    ML->>DB: INSERT INTO user_activity_features
    DB-->>ML: Features persisted (UUIDs)

    Note over ML: Stage 3: Isolation Forest inference
    ML->>ML: Compute decision_function & anomaly_score
    ML->>ML: Filter score >= 0.40 & assign severity

    Note over ML: Stage 4: Persist anomalies
    ML->>DB: INSERT INTO anomaly_detections (score, severity, status='DETECTED', evidence)
    DB-->>ML: Detections persisted

    ML-->>E: HTTP 200 (run summary: processed, features, flagged)
    E->>DB: Insert audit log (action: "ML_BATCH_RUN_COMPLETED")
```

1. **High-Water Mark Ingestion:** Retrieves audit logs generated since the last processed timestamp to guarantee zero missed events and prevent duplicate processing.
2. **Feature Computation:** Aggregates events per user window into `user_activity_features`.
3. **Model Inference:** Passes feature matrices through the Isolation Forest model.
4. **Persistence:** Persists records exceeding detection threshold ($\text{score} \ge 0.40$) into `public.anomaly_detections`.
5. **Audit Telemetry:** Emits an operational completion record for audit tracking.

---

## 10. Anomaly Output Contract

When an anomaly is flagged, the record persisted to `public.anomaly_detections` complies with the following contract:

```json
{
  "id": "e4b1a2c3-9876-4abc-def0-1234567890ab",
  "user_id": "33333333-3333-4333-8333-333333333333",
  "anomaly_score": 0.8842,
  "severity": "CRITICAL",
  "status": "DETECTED",
  "model_name": "IsolationForest-v1.0",
  "model_version": "2026.11.22",
  "feature_snapshot": {
    "total_actions": 142,
    "delete_ratio": 0.78,
    "off_hours_ratio": 1.0,
    "inter_arrival_variance": 0.02,
    "contributing_factors": [
      { "feature": "delete_ratio", "observed": 0.78, "baseline_mean": 0.02, "deviation_sigma": 8.4 },
      { "feature": "off_hours_ratio", "observed": 1.0, "baseline_mean": 0.05, "deviation_sigma": 5.1 }
    ]
  },
  "supporting_evidence": [
    "a1b2c3d4-0001-4000-8000-000000000001",
    "a1b2c3d4-0002-4000-8000-000000000002",
    "a1b2c3d4-0003-4000-8000-000000000003"
  ],
  "metadata": {
    "window_start": "2026-11-22T02:00:00Z",
    "window_end": "2026-11-22T03:00:00Z",
    "trigger_type": "SCHEDULED_BATCH",
    "correlation_id": "c1f7b029-4a91-4d3e-9b24-18c6f1a8e9d2"
  },
  "detected_at": "2026-11-22T03:05:12.450Z"
}
```

---

## 11. Security and Access-Control Requirements

1. **Authentication Boundary:**
   - Express gates all ML trigger routes (`requireAuth`, `requireActiveUser`, `requireRole('ADMIN')`).
   - Express gates all anomaly query routes (`requireAuth`, `requireActiveUser`, `requireAuditorOrAdmin`).
2. **Network Isolation:**
   - FastAPI listens on an internal port (default `:8000`) or within a Docker private bridge network.
   - External internet access to FastAPI is forbidden.
3. **Secret Management:**
   - `ML_SERVICE_SECRET`: 256-bit entropy key shared between Express and FastAPI.
   - `SUPABASE_SERVICE_ROLE_KEY`: Stored strictly on server environment; never accessible via client code.
4. **Database Immutability Preservation:**
   - The ML service can never execute `UPDATE` or `DELETE` on `public.audit_logs`. The database trigger `trg_audit_logs_immutable` enforces this invariant at the database engine level.

---

## 12. Model Evaluation and Verification Requirements

Because Isolation Forest is unsupervised and historical audit logs in staging currently contain minimal anomalies, model verification requires a deterministic evaluation framework:

1. **Synthetic Anomaly Injection Benchmark:**
   - Implement an automated evaluation runner that generates parameterized attack scenarios:
     - Scenario A: *Rapid Mass Document Deletion* (50 deletes in 2 minutes).
     - Scenario B: *Nocturnal Credential Abuse* (After-hours login failures followed by sensitive exports).
     - Scenario C: *Rapid Entity Crawling* (Systematic iteration through 100+ documents from novel IP).
   - Verify that the model assigns $\text{anomaly\_score} \ge 0.70$ (`HIGH` or `CRITICAL`) to 100% of injected attack profiles.
2. **False-Positive Baseline Check:**
   - Feed standard user baseline behaviors (e.g. authoring 2 documents and editing 3 versions during business hours).
   - Verify that false-positive rate remains $\le 5\%$.
3. **Explainability / Feature Attribution:**
   - For every flagged detection, compute top-contributing features by measuring per-feature tree split depths or deviation from user baseline mean, persisting results to `feature_snapshot.contributing_factors`.

---

## 13. Downstream Phase 5 Integration Expectations

Phase 4 produces structured, persistent detection records that serve as the direct forensic trigger for Phase 5 (LangGraph Incident Reasoning & Groq LLM):

1. **Detection Ingestion by AI Agents:**
   - In Phase 5, a LangGraph agent polls for records in `public.anomaly_detections` with status `'DETECTED'` and severity in `('HIGH', 'CRITICAL')`.
2. **Evidence Linking:**
   - The agent uses `supporting_evidence` (audit log UUIDs) and `user_id` to query full pre/post mutation diffs from `public.audit_logs`.
3. **Incident Generation:**
   - When confirmed anomalous by LLM reasoning, the agent transitions anomaly status to `'CONFIRMED_INCIDENT'` and inserts a record into `public.incidents` linked via `public.incident_evidence`.

---

## 14. Unresolved Technical Decisions for WP-4.1

The following implementation-level decisions are intentionally isolated for resolution during WP-4.1 (Service Scaffold & Environment Setup):

1. **FastAPI Service Hosting Directory:**
   - Recommended: `ml-service/` at the repository root (alongside `backend/` and `frontend/`).
2. **Database Driver Selection:**
   - Choice between `supabase-py` (REST client) vs `psycopg2` / `asyncpg` (direct PostgreSQL connection pooling). Direct SQL connection offers faster bulk inserts for vectors.
3. **Model Artifact Persistence Format:**
   - Choice between storing serialized `joblib` model binaries on local filesystem disk vs Supabase Storage private bucket (`ml-models`).
4. **Batch Scheduler Execution Mechanism:**
   - Choice between an internal Python scheduler (`APScheduler`), Node.js `node-cron` in Express dispatching to FastAPI, or external GitHub Actions / cron trigger.
