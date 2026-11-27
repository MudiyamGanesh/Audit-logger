# Audit Logger

An enterprise-grade, immutable audit logging, behavioral anomaly detection, and automated incident investigation platform. Built with **React 18 & Vite**, **Node.js Express**, **Python FastAPI & scikit-learn**, **LangGraph**, and **Supabase PostgreSQL** with Row-Level Security (RLS).

---

## Table of Contents

- [Project Overview](#project-overview)
- [Features](#features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Core Workflows](#core-workflows)
- [AI Investigation Architecture](#ai-investigation-architecture)
- [Machine Learning Architecture](#machine-learning-architecture)
- [Roles and Permissions](#roles-and-permissions)
- [Repository Structure](#repository-structure)
- [Prerequisites and Installation](#prerequisites-and-installation)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Database Overview](#database-overview)
- [Running the Application](#running-the-application)
- [Testing](#testing)
- [Security](#security)
- [Troubleshooting](#troubleshooting)
- [Deployment Considerations](#deployment-considerations)
- [License](#license)

---

## Project Overview

Modern compliance and security operations require tamper-proof record-keeping, real-time threat detection, and structured forensic reasoning. Traditional logging architectures often suffer from mutable storage vulnerabilities, alert fatigue, disconnected incident triage, and slow manual investigations.

**Enterprise Audit Logger** resolves these challenges by combining:
1. **Cryptographic & Database Immutability:** Write-once PostgreSQL triggers prohibit mutation or deletion of audit records once persisted.
2. **Behavioral Machine Learning:** A 12-dimensional sliding-window feature extractor paired with an Isolation Forest model identifies anomalous actor behavior and mutation bursts.
3. **Structured AI Incident Investigation:** A 9-node LangGraph orchestration pipeline autonomously collects evidence, performs deterministic integrity verification, invokes Groq-hosted LLMs for forensic hypothesis generation, and executes post-LLM anti-hallucination verification.
4. **Governed Document Workspace:** A document lifecycle management system with version diffing, Base64 attachment handling, and role-based access control.

### Intended Users & Operational Context
- **Security Officers & Compliance Auditors:** Review global forensic audit trails, inspect side-by-side JSON diffs, triage escalated incidents, and examine AI-generated root cause analyses.
- **System Administrators:** Manage organizational user lifecycles (`INVITED`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED`), dispatch invitations, assign roles, and monitor platform health.
- **Enterprise Operators & Authors:** Create, edit, publish, and version business documents with complete change tracking and private attachment storage.

---

## Features

### 1. Immutable Audit Logging
- **Append-Only Enforcement:** Database-level trigger `trg_audit_logs_immutable` prohibits `UPDATE` and `DELETE` operations on `public.audit_logs`.
- **12 Tracked System Actions:** Captures `CREATE`, `UPDATE`, `DELETE`, `SOFT_DELETE`, `RESTORE`, `INVITE`, `ACTIVATE`, `SUSPEND`, `REACTIVATE`, `ROLE_CHANGE`, `ATTACHMENT_UPLOAD`, and `ATTACHMENT_DELETE`.
- **Structured Diffs:** Preserves `old_data` and `new_data` JSONB payloads alongside IP addresses, user agents, request correlation IDs, and actor role snapshots.
- **Audit Explorer:** Multi-criteria filtering by actor, action type, target entity, correlation ID, and date range, with a slide-out quick-view drawer.

### 2. Document & Version Lifecycle
- **State Progression:** Documents transition through `DRAFT`, `IN_REVIEW`, `PUBLISHED`, and `ARCHIVED` lifecycle states.
- **Revision History:** Automatic version incrementation with change summaries and author snapshots on each mutation.
- **Visual Text Diffs:** Inline and side-by-side text comparisons between any two versions using the Myers-based diff algorithm.
- **Private Attachments:** Scoped document attachments stored in private Supabase Storage buckets, featuring sequential upload validation (up to 50 MiB) and short-lived signed download URLs (300-second TTL).

### 3. Machine Learning Anomaly Detection
- **12-Dimensional Behavioral Vectors:** Sliding observation windows compute action rates, mutation ratios, off-hours ratios, weekend ratios, distinct entity counts, and arrival variance.
- **Isolation Forest Model:** Unsupervised outlier detection calibrated into standardized continuous scores in the range `[0.0, 1.0]`.
- **Automated Incident Escalation:** High-confidence anomalies (`HIGH` and `CRITICAL` severity) automatically create formal incident records and enqueue evidence.

### 4. Automated AI Incident Investigation
- **LangGraph Multi-Stage Pipeline:** Executes a 9-node state graph (Nodes A through I) for target incident selection, deterministic evidence normalization, cross-actor correlation, and Groq LLM reasoning.
- **Dual-Phase Verification:** Enforces pre-LLM evidence integrity checks and post-LLM citation verification to prevent hallucinations.
- **Forensic Reports:** Synthesizes executive summaries, grounded findings, threat indicators, root cause analyses, and actionable remediation steps.

### 5. Unified Operations Dashboard
- **Security Telemetry:** Real-time platform metrics (Audit Events Today, Active Incidents, Unreviewed Anomalies, Active Investigations).
- **Live Event Stream:** Server-Sent Events (SSE) broadcasting live audit events and anomaly detections directly to connected clients.
- **Needs Attention Feed:** Prioritized triage list surfacing unresolved incidents, failed investigation runs, and critical anomalies.
- **Platform Health Monitoring:** Live latency probing across the Express Gateway, Supabase PostgreSQL, and FastAPI ML Engine.

### 6. Conversational AI Security Agent
- **Natural Language Assistant:** Interactive forensic investigator accessible via `/agent`, powered by Groq LLM inference.
- **Generative UI Architecture:** Renders 9 structured UI widgets (Markdown explanations, investigation summaries, document lists, incident cards, verified evidence tables, comparison matrices, event timelines, numeric charts, and recommended action cards).
- **Defense-in-Depth RBAC:** Dynamically filters context and blocks non-auditor/non-admin users from accessing sensitive audit trails, incidents, or user accounts.

### 7. User & Access Administration
- **Role Clearance Tiers:** Strict role separation across `ADMIN`, `AUDITOR`, and `USER`.
- **Account Lifecycle:** Robust state machine supporting `INVITED`, `ACTIVE`, `SUSPENDED`, and `DEACTIVATED` accounts.
- **Invite & Activation Flow:** Admin-dispatched email invitations, email token confirmation, and password establishment.

---

## Technology Stack

| Domain | Technology / Library | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18 (`react`, `react-dom`) | Single-page application UI framework |
| | Vite 5 (`vite`) | High-speed frontend build tooling and development server |
| | Tailwind CSS 3 & PostCSS | Utility-first design tokens and 4px modular spacing grid |
| | Radix UI Primitives | Accessible headless UI components (dialogs, popovers, tooltips) |
| | Kokonut UI (`@kokonutui`) | Animated interactive component registry |
| | Lucide React (`lucide-react`) | Enterprise line iconography |
| | TanStack Query v5 (`@tanstack/react-query`) | Asynchronous server state management and caching |
| | React Router v6 (`react-router-dom`) | Client-side routing, route guards, and URL state |
| | Recharts (`recharts`) | Responsive SVG metrics and event distribution charts |
| **Backend** | Node.js 18+ & Express 4 (`express`) | Core REST API gateway and Server-Sent Events (SSE) server |
| | `@supabase/supabase-js` v2 | Scoped PostgreSQL client and Supabase Storage manager |
| | Zod (`zod`) | Strict runtime request schema validation |
| | Helmet (`helmet`) | Security HTTP response headers |
| | CORS (`cors`) | Origin allowlist and credential validation |
| | Express Rate Limit (`express-rate-limit`) | IP-based request rate limiting |
| **Machine Learning** | Python 3.11+ & FastAPI | Dedicated high-performance ML inference and training microservice |
| | Uvicorn (`uvicorn`) | ASGI web server implementation |
| | Scikit-learn (`scikit-learn`) | Isolation Forest model for unsupervised outlier detection |
| | NumPy & Pandas | Numerical feature vectorization and windowing |
| | Pydantic v2 & Pydantic-Settings | Data validation and environment settings management |
| | Joblib (`joblib`) | Model artifact serialization and persistence |
| **AI Investigation** | LangGraph (`langgraph`) | Cyclical multi-node state graph workflow orchestration |
| | Groq Python SDK (`groq`) | High-throughput LLM inference client |
| | LLM Models | Primary: `openai/gpt-oss-120b`; Fallback: `openai/gpt-oss-20b` |
| **Database & Auth** | Supabase PostgreSQL 15+ | Relational data persistence, foreign key integrity, and triggers |
| | Row-Level Security (RLS) | Declarative row-level authorization policies |
| | Supabase Auth (GoTrue) | JWT authentication, password hashing, and Google OAuth |
| | Supabase Storage | Encrypted object storage for document attachments |
| **Build & Tooling** | Jest & Supertest | Backend integration, unit, and security regression testing |
| | Node Test Runner (`node --test`) | Native frontend unit and formatter test runner |
| | Pytest & pytest-asyncio | ML microservice testing and pipeline verification |

---

## System Architecture

The application is architected across four decoupled tiers:

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Layer (Port 3000)"]
        SPA["React 18 + Vite SPA"]
        AUTH_CTX["Supabase Auth Context"]
        QUERY_CACHE["TanStack Query Cache"]
        SSE_CLIENT["SSE Live Stream Client"]
    end

    subgraph GatewayLayer ["API Gateway Layer (Express :5001)"]
        API["Express Application Server"]
        AUTH_MW["JWT Authentication & RBAC Middleware"]
        RATE_MW["Rate Limiter & Security Headers"]
        AUDIT_SVC["Audit Logging Service"]
        INVEST_SVC["Incident Investigation Service"]
        DASH_SVC["Dashboard & SSE Aggregator"]
    end

    subgraph MLLayer ["Machine Learning & Reasoning Layer (FastAPI :8000)"]
        FASTAPI["FastAPI Daemon"]
        AUTH_GUARD["HMAC Internal Secret Guard"]
        VEC["12-D Window Vectorizer"]
        ISO_FOREST["Isolation Forest Model"]
        LANGGRAPH["LangGraph Investigation Pipeline (Nodes A-I)"]
    end

    subgraph DataLayer ["Data & Storage Layer (Supabase PostgreSQL)"]
        AUTH_USERS["auth.users"]
        PROFILES["public.profiles"]
        DOCS["public.documents & versions"]
        AUDIT_LOGS["public.audit_logs (Immutable Trigger)"]
        ANOMALIES["public.anomaly_detections"]
        INCIDENTS["public.incidents & evidence"]
        NOTIFS["public.notifications"]
        STORAGE["storage.objects (document-attachments)"]
    end

    subgraph ExternalServices ["External Intelligence"]
        GROQ["Groq Cloud LLM API"]
    end

    SPA -->|"HTTPS / Bearer JWT"| API
    SPA -->|"OAuth / Session Refresh"| AUTH_USERS
    API -->|"Scoped DB Client"| DataLayer
    API -->|"X-Internal-Service-Key"| FASTAPI
    FASTAPI -->|"Model Ingestion & Evaluation"| AUDIT_LOGS
    FASTAPI -->|"LLM Chat Completions"| GROQ
    API -->|"Agent Generative UI Chat"| GROQ
    DASH_SVC -->|"SSE Events (/dashboard/stream)"| SSE_CLIENT
```

---

## Core Workflows

### 1. Authentication & Role Clearance

All API endpoints strictly accept credentials via the `Authorization: Bearer <token>` header. Token transmission via query parameters is blocked to prevent URL leakage.

```mermaid
flowchart LR
    REQ["Incoming HTTP Request"] --> AUTH{"Bearer JWT Present?"}
    AUTH -->|No| R401["401 Unauthorized"]
    AUTH -->|Yes| VERIFY{"Supabase Auth Verify"}
    VERIFY -->|Invalid/Expired| R401
    VERIFY -->|Valid| STATUS{"Profile Status"}
    STATUS -->|INVITED| R403I["403 Activation Pending"]
    STATUS -->|SUSPENDED/DEACTIVATED| R403S["403 Account Locked"]
    STATUS -->|ACTIVE| ROLE{"Role Clearance Check"}
    ROLE -->|Unauthorized| R403["403 Forbidden"]
    ROLE -->|Authorized| SCOPE["Mount Scoped Supabase Client"]
    SCOPE --> NEXT["Execute Route Handler"]
```

---

### 2. Audit Event Creation & Immutability

When mutations occur, the API writes changes to the target table and calls the `log_audit_event` stored procedure.

```mermaid
sequenceDiagram
    autonumber
    actor User as Operator / Admin
    participant Gateway as Express Gateway
    participant DB as PostgreSQL Database
    participant MLQueue as ML Pending Event Queue

    User->>Gateway: Mutation Request (e.g., Update Document)
    Gateway->>Gateway: Validate Input & Verify Role
    Gateway->>DB: Apply Mutation (public.documents)
    Gateway->>DB: Execute log_audit_event() RPC
    DB->>DB: Insert record to public.audit_logs
    Note over DB: trg_audit_logs_immutable prohibits<br/>subsequent UPDATE or DELETE
    DB->>MLQueue: Insert event reference to public.ml_pending_event_queue
    Gateway-->>User: HTTP 200 Success Response
```

---

### 3. Anomaly Detection & Incident Escalation

```mermaid
flowchart TD
    CRON["Batch Processor / Scheduled Trigger"] --> QUEUE["Read public.ml_pending_event_queue"]
    QUEUE --> BATCH["Group Events into 1-Hour Windows"]
    BATCH --> ML["POST /api/v1/predict (FastAPI)"]
    ML --> VEC["Extract 12-D Feature Vectors"]
    VEC --> MODEL["Isolation Forest Decision Function"]
    MODEL --> CALIB["ScoreCalibrator (Sigmoid Scaling)"]
    CALIB --> SCORE{"Calibrated Anomaly Score"}
    SCORE -->|Score < 0.40| NORMAL["Normal Activity (No Flag)"]
    SCORE -->|0.40 <= Score < 0.70| DETECT["Record in public.anomaly_detections (LOW / MEDIUM)"]
    SCORE -->|Score >= 0.70| ESCALATE["Record in public.anomaly_detections (HIGH / CRITICAL)"]
    ESCALATE --> INCIDENT["Auto-Escalate to public.incidents"]
    INCIDENT --> EVIDENCE["Link Audit Logs to public.incident_evidence"]
    INCIDENT --> NOTIF["Dispatch in-app Notification to Auditors/Admins"]
```

---

### 4. Incident Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> OPEN: Anomaly Auto-Escalation / Manual Creation
    OPEN --> IN_INVESTIGATION: LangGraph Workflow Triggered
    IN_INVESTIGATION --> CONTAINED: Threat Mitigated / User Suspended
    IN_INVESTIGATION --> RESOLVED: Root Cause Verified & Remediated
    IN_INVESTIGATION --> CLOSED: Closed by Auditor / Admin
    CONTAINED --> RESOLVED: Permanent Fix Applied
    RESOLVED --> CLOSED: Post-Mortem Accepted
    CLOSED --> OPEN: Reopened on Fresh Evidence
```

---

## AI Investigation Architecture

The automated forensic investigation capability is implemented as a structured **LangGraph** execution pipeline (`ml-service/src/investigation/graph.py`). The pipeline operates deterministically across Nodes A through E and G through I, with Node F invoking external LLM inference.

```mermaid
flowchart TD
    START([START]) --> NODE_A["Node A: Select Incident"]
    NODE_A --> NODE_B["Node B: Collect Evidence"]
    NODE_B --> NODE_C["Node C: Normalize Evidence (Deterministic IDs)"]
    NODE_C --> NODE_D["Node D: Correlate Evidence (Frequencies & Actors)"]
    NODE_D --> NODE_E{"Node E: Pre-LLM Integrity Check"}
    NODE_E -->|Integrity Valid| NODE_F["Node F: Groq AI Reasoning (LLM)"]
    NODE_E -->|Integrity Failed| NODE_I["Node I: Finalize (Status: FAILED)"]
    NODE_F -->|Inference Success| NODE_G["Node G: Post-LLM Claim Verification"]
    NODE_F -->|Inference Error| NODE_I
    NODE_G --> NODE_H["Node H: Generate Investigation Report"]
    NODE_H --> NODE_I
    NODE_I --> END_NODE([END])
```

### The 9 Processing Stages

| Node | Name | Method | Function & Integrity Controls |
| :---: | :--- | :--- | :--- |
| **A** | `node_a_select_incident` | Deterministic | Identifies target incident metadata (`id`, `title`, `severity`, `category`). Sets workflow version. |
| **B** | `node_b_collect_evidence` | Deterministic | Collects raw audit events, anomaly records, and diff snapshots associated with the incident. |
| **C** | `node_c_normalize_evidence` | Deterministic | Assigns canonical evidence identifiers (e.g., `EVD-AUD-A1B2C3D4`) and scrubs sensitive raw blobs. |
| **D** | `node_d_correlate_evidence` | Deterministic | Computes action frequencies, actor counts, time ranges, and distinct IP addresses. |
| **E** | `node_e_verify_integrity` | Deterministic | Validates timestamps, actor consistency, and evidence schema. Fails closed to Node I if invalid. |
| **F** | `node_f_ai_reasoning` | LLM Inference | Executes prompt-isolated LLM inference via Groq to identify attack patterns and root causes. |
| **G** | `node_g_verify_findings` | Deterministic | Anti-hallucination engine: cross-references all cited evidence IDs against verified evidence. |
| **H** | `node_h_generate_report` | Deterministic | Compiles executive summaries, threat indicators, verified findings, and remediation steps. |
| **I** | `node_i_finalize` | Deterministic | Formats execution metrics, persists investigation run status, and logs summary results. |

### Finding Categorization

The post-LLM verifier (`verifier.py`) categorizes and enforces strict evidence grounding:
- **Direct Observations (`DIRECT_OBSERVATION`):** Concrete claims stating that a specific action occurred at an exact time by a specific actor. **Must cite at least one verified evidence ID.** Claims citing non-existent IDs or omitting citations are rejected as `UNSUPPORTED`.
- **Supported Inferences (`SUPPORTED_INFERENCE`):** Deductions logically derived from verified direct observations (e.g., privilege escalation deduced from multiple consecutive role changes followed by document deletions).
- **Hypotheses (`HYPOTHESIS`):** Plausible theories formulated to guide remediation planning and threat hunting.

### LLM Provider & Fallback Configuration

- **Inference Engine:** Groq Cloud API with `json_object` structured output.
- **Primary Model:** `openai/gpt-oss-120b` (low latency, high reasoning fidelity).
- **Fallback Model:** `openai/gpt-oss-20b` (activated automatically if the primary model reaches rate limits or HTTP 413/429 status codes).
- **Temperature:** `0.1`–`0.2` (strict deterministic output).

> [!NOTE]
> The investigation workflow is implemented as a multi-stage LangGraph state machine, not an autonomous multi-agent swarm. State transitions and verification gates are deterministic.

---

## Machine Learning Architecture

The anomaly detection engine (`ml-service/src/`) utilizes scikit-learn's **Isolation Forest** algorithm for unsupervised outlier identification across actor behavioral telemetry.

### 12-Dimensional Feature Extraction

Features are computed over sliding observation windows (1-hour or 24-hour intervals):

| Dimension | Feature Identifier | Mathematical Description |
| :---: | :--- | :--- |
| 1 | `total_actions` | Total count of audit log events recorded in the window |
| 2 | `create_ratio` | $\text{count}(\text{CREATE}) / \text{total\_actions}$ |
| 3 | `update_ratio` | $\text{count}(\text{UPDATE}) / \text{total\_actions}$ |
| 4 | `delete_ratio` | $(\text{count}(\text{DELETE}) + \text{count}(\text{SOFT\_DELETE})) / \text{total\_actions}$ |
| 5 | `read_ratio` | $\text{count}(\text{READ}) / \text{total\_actions}$ |
| 6 | `security_mutation_count` | Count of security events (`ROLE_CHANGE`, `INVITE`, `SUSPEND`, `ACTIVATE`) |
| 7 | `failed_auth_count` | Count of 401/403 security exceptions recorded for the user |
| 8 | `off_hours_ratio` | Ratio of actions occurring outside 08:00–18:00 local time |
| 9 | `weekend_ratio` | Ratio of actions occurring on Saturday or Sunday |
| 10 | `distinct_ip_count` | Number of distinct IP addresses used within the window |
| 11 | `distinct_entities_count` | Number of unique database records/documents mutated |
| 12 | `inter_arrival_variance` | Statistical variance of time deltas (in seconds) between sequential actions |

### Score Calibration & Severity Thresholds

Raw Isolation Forest decision function values ($s_{\text{raw}}$) are continuous values where negative numbers indicate outliers. The `ScoreCalibrator` scales raw values into standardized $[0.0, 1.0]$ probabilities via a logistic sigmoid transformation:

$$z = \frac{\mu - s_{\text{raw}}}{\sigma}, \quad \text{anomaly\_score} = \frac{1}{1 + e^{-z}}$$

Where $\mu$ is anchored at the 5th percentile ($P_{05}$) of baseline normal training scores, and $\sigma$ represents the baseline standard deviation.

| Calibrated Score Range | Severity Tier | System Action |
| :---: | :---: | :--- |
| $\text{Score} \ge 0.85$ | **CRITICAL** | Flags anomaly, persists record, triggers high-priority incident auto-escalation |
| $0.70 \le \text{Score} < 0.85$ | **HIGH** | Flags anomaly, persists record, triggers automated incident escalation |
| $0.55 \le \text{Score} < 0.70$ | **MEDIUM** | Flags anomaly, persists record, displays in operations triage list |
| $0.40 \le \text{Score} < 0.55$ | **LOW** | Flags anomaly, persists record without immediate operational alert |
| $\text{Score} < 0.40$ | **NORMAL** | Unflagged normal baseline activity |

### Model Persistence & Health

- **Model Artifact Manager:** Serializes trained pipelines, calibration parameters, and baseline feature statistics to `ml-service/artifacts/` using `joblib`.
- **Health Endpoints:**
  - `GET /health`: Liveness probe reporting process uptime and service environment.
  - `GET /health/ready`: Readiness probe verifying active model loading and feature dimension integrity.

---

## Roles and Permissions

The system enforces strict Role-Based Access Control across the API and database:

| Functional Capability | USER | AUDITOR | ADMIN |
| :--- | :---: | :---: | :---: |
| **Browse / View Documents** | Yes | Yes | Yes |
| **Create / Update Documents** | Yes | Yes | Yes |
| **Soft Delete Documents** | Yes | Yes | Yes |
| **Permanently Delete Documents (`?permanent=true`)** | No | No | Yes |
| **Upload / Download Document Attachments** | Yes | Yes | Yes |
| **View Document Version History & Diffs** | Yes | Yes | Yes |
| **Access Operations Dashboard (`/dashboard`)** | Workspace View | Full Ops View | Full Ops View |
| **Access Global Audit Explorer (`/audit-logs`)** | No | Yes | Yes |
| **Access Incident Console (`/incidents`)** | No | Yes | Yes |
| **Trigger AI Incident Investigations** | No | Yes | Yes |
| **Query AI Agent on Audit Logs & Incidents (`/agent`)** | Blocked by RBAC | Full Access | Full Access |
| **Dispatch User Email Invitations** | No | No | Yes |
| **Suspend / Reactivate User Accounts** | No | No | Yes |
| **Modify User Role Clearances** | No | No | Yes |

---

## Repository Structure

```
Audit-logger/
├── backend/                            # Express API Gateway (Node.js)
│   ├── src/
│   │   ├── config/                     # Environment validation (Zod) & Supabase client factories
│   │   ├── middleware/                 # Auth, RBAC, error handling, rate limiting, request logging
│   │   ├── routes/                     # Sub-routers (agent, audit, auth, dashboard, documents, etc.)
│   │   ├── services/                   # Business logic (investigations, dashboard aggregations, ML)
│   │   ├── utils/                      # Application logger, custom errors, text diff calculator
│   │   ├── app.js                      # Express application assembly & security middleware
│   │   └── server.js                   # HTTP server entry point (:5001)
│   ├── scripts/                        # Demonstration data seeding & cleanup utilities
│   ├── tests/                          # Integration, security, and unit test suites
│   ├── .env.example                    # Backend environment variable template
│   └── package.json                    # Backend dependencies & test scripts
├── frontend/                           # React 18 Single-Page Application (Vite)
│   ├── src/
│   │   ├── api/                        # Centralized HTTP client & error normalizers
│   │   ├── components/                 # Headless UI primitives, Kokonut UI registry, common elements
│   │   ├── context/                    # AuthContext, ThemeContext, NotificationContext
│   │   ├── features/                   # Feature modules (agent, audit, auth, dashboard, documents, incidents)
│   │   ├── layouts/                    # AppLayout, Topbar, Sidebar navigation shell
│   │   ├── routes/                     # React Router tree, ProtectedRoute, RoleGuard
│   │   ├── utils/                      # Formatter helpers, class mergers (cn), text diffing
│   │   ├── App.jsx                     # Root application provider wrapper
│   │   ├── main.jsx                    # Vite entry point
│   │   └── index.css                   # Tailwind CSS imports & theme custom properties
│   ├── public/                         # Static branding assets
│   ├── .env.example                    # Frontend environment variable template
│   ├── tailwind.config.js              # Theme color tokens, custom radii, and font declarations
│   ├── vite.config.js                  # Vite configuration & proxy definitions
│   └── package.json                    # Frontend dependencies & scripts
├── ml-service/                         # Python ML & Forensic Reasoning Microservice
│   ├── src/
│   │   ├── api/                        # FastAPI routers (features, health, investigation, predict, train)
│   │   ├── core/                       # Security guards (HMAC), exception handlers, logging
│   │   ├── features/                   # 12-D feature vectorizer & observation windowing
│   │   ├── investigation/              # LangGraph 9-node pipeline, Groq provider, verifier, schemas
│   │   ├── models/                     # Isolation Forest wrapper, ScoreCalibrator, artifact manager
│   │   ├── schemas/                    # Pydantic schemas (anomalies, audit events, feature vectors)
│   │   ├── config.py                   # Pydantic Settings configuration loader
│   │   └── main.py                     # FastAPI application setup & lifecycle hooks (:8000)
│   ├── tests/                          # Pytest test suites (API, features, investigation, model)
│   ├── .env.example                    # ML service environment variable template
│   └── pyproject.toml                  # Python package configuration & dependencies
├── supabase/
│   └── migrations/                     # Sequential PostgreSQL DDL, RLS policies, triggers, and RPCs
├── DESIGN-auditlogger.md               # Visual design system & unslopping specification
├── .env.example                        # Root environment variable template
├── .gitignore                          # Repository ignore patterns
├── LICENSE                             # MIT License declaration
└── README.md                           # Master project documentation
```

---

## Prerequisites and Installation

### Prerequisites
- **Node.js:** `>= 18.0.0` (LTS recommended)
- **Python:** `>= 3.11, < 3.15`
- **Package Managers:** `npm` (Node.js) and `pip` (Python)
- **Database:** Supabase PostgreSQL instance (Cloud project or local Docker Supabase CLI)
- **LLM Provider:** Groq Cloud API Key (for automated investigations and AI chat)

---

### Step 1: Clone Repository

```bash
git clone https://github.com/Santhu7718/Audit-logger.git
cd Audit-logger
```

---

### Step 2: Configure Environment Files

> [!WARNING]
> Frontend variables prefixed with `VITE_` are bundled into client-side JavaScript assets and publicly readable by web browsers. **Never** place `SUPABASE_SERVICE_ROLE_KEY`, `ML_SERVICE_SECRET`, or `GROQ_API_KEY` into `frontend/.env`.

#### 1. Backend Configuration
```bash
cp backend/.env.example backend/.env
```
Edit `backend/.env` with your Supabase URL, Service Role Key, and Groq API Key.

#### 2. Frontend Configuration
```bash
cp frontend/.env.example frontend/.env
```
Edit `frontend/.env` with your Supabase URL and Anon Key.

#### 3. ML Service Configuration
```bash
cp ml-service/.env.example ml-service/.env
```
Edit `ml-service/.env` with your internal secret and Groq API Key.

---

### Step 3: Database Migrations Setup

Apply database schema, triggers, and Row-Level Security policies to your Supabase PostgreSQL instance. You can apply them sequentially via the Supabase CLI:

```bash
supabase db push
```

Alternatively, if managing via the Supabase Dashboard SQL Editor, execute the SQL migration files sequentially from `supabase/migrations/`:
1. `20261120000001_initial_schema.sql`
2. `20261120000002_row_level_security.sql`
3. `20261120000003_reliable_audit_persistence.sql`
4. `20261120000004_storage_setup.sql`
5. `20261121000001_security_performance_hardening.sql`
6. `20261121000002_restrict_audit_rpc_and_hardening.sql`
7. `20261121000003_invitation_lifecycle.sql`
8. `20261121000004_fix_document_ownership_and_storage_policies.sql`
9. `20261121000005_grant_table_dml_privileges.sql`
10. `20261121000006_fix_service_role_detection_in_log_audit.sql`
11. `20261122000001_google_oauth_and_role_management.sql`
12. `20261122000002_fix_audit_logs_fk_on_profile_delete.sql`
13. `20261122000003_phase4_ml_ingestion_checkpoint.sql`
14. `20261123000001_phase4_ml_pending_event_queue.sql`
15. `20261124000001_notifications_table.sql`

---

### Step 4: Install Dependencies

#### 1. Backend Gateway
```bash
cd backend
npm install
cd ..
```

#### 2. ML Engine
```bash
cd ml-service
python -m venv .venv

# On Windows:
.venv\Scripts\activate

# On Linux / macOS:
# source .venv/bin/activate

pip install -e .
pip install -e ".[dev]"
cd ..
```

#### 3. Frontend Application
```bash
cd frontend
npm install
cd ..
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable Name | Required | Default | Sensitive | Description |
| :--- | :---: | :---: | :---: | :--- |
| `NODE_ENV` | Yes | `development` | No | Application environment (`development`, `test`, `production`) |
| `PORT` | No | `5000` | No | HTTP listening port for Express API Gateway (uses 5001 if 5000 in use) |
| `LOG_LEVEL` | No | `info` | No | Logger verbosity (`debug`, `info`, `warn`, `error`) |
| `CORS_ORIGIN` | No | `http://localhost:3000` | No | Allowed frontend origin for CORS headers |
| `TRUST_PROXY` | No | `1` | No | Number of reverse proxy hops to trust for client IP detection |
| `SUPABASE_URL` | Yes (Prod) | `""` | No | Supabase project API base URL |
| `SUPABASE_ANON_KEY` | Yes (Prod) | `""` | Yes | Supabase anonymous public API key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (Prod) | `""` | **YES** | Supabase privileged service role key (bypasses RLS) |
| `ML_SERVICE_URL` | Yes (Prod) | `http://127.0.0.1:8000` | No | Internal URL to reach Python FastAPI microservice |
| `ML_SERVICE_SECRET` | Yes (Prod) | `""` | **YES** | Shared high-entropy secret (>= 32 chars) for internal ML service calls |
| `ML_SERVICE_TIMEOUT_MS` | No | `15000` | No | Gateway timeout in milliseconds when awaiting ML responses |
| `RATE_LIMIT_WINDOW_MS` | No | `900000` | No | Rate limiting window size in milliseconds (default: 15 mins) |
| `RATE_LIMIT_MAX` | No | `100` | No | Maximum requests per IP per window on general endpoints |
| `AUTH_RATE_LIMIT_MAX` | No | `20` | No | Maximum requests per IP per window on `/api/v1/auth/*` |
| `GROQ_API_KEY` | Yes | `""` | **YES** | API authentication key for Groq Cloud LLM service |

---

### Frontend (`frontend/.env`)

| Variable Name | Required | Default | Sensitive | Description |
| :--- | :---: | :---: | :---: | :--- |
| `VITE_SUPABASE_URL` | Yes | `""` | No | Public Supabase project API endpoint |
| `VITE_SUPABASE_ANON_KEY` | Yes | `""` | Public | Public anonymous key for client authentication |
| `VITE_API_BASE_URL` | No | `http://localhost:5001` | No | Base URL of the backend Express API Gateway |

---

### ML Service (`ml-service/.env`)

| Variable Name | Required | Default | Sensitive | Description |
| :--- | :---: | :---: | :---: | :--- |
| `HOST` | No | `0.0.0.0` | No | Microservice network interface binding |
| `PORT` | No | `8000` | No | Microservice listening port |
| `ENVIRONMENT` | No | `development` | No | Service runtime environment |
| `LOG_LEVEL` | No | `INFO` | No | Microservice logging level |
| `ML_SERVICE_SECRET` | Yes (Prod) | `""` | **YES** | Pre-shared key validated against `X-Internal-Service-Key` |
| `MODEL_NAME` | No | `IsolationForest` | No | Identifier for active anomaly model family |
| `MODEL_VERSION` | No | `v1.0.0` | No | Active model version string |
| `CONTAMINATION` | No | `0.05` | No | Expected proportion of outliers in baseline training data |
| `N_ESTIMATORS` | No | `100` | No | Number of isolation trees in the forest |
| `MAX_SAMPLES` | No | `auto` | No | Number of samples drawn to train each base estimator |
| `RANDOM_STATE` | No | `42` | No | Deterministic random seed for training reproducibility |
| `ARTIFACT_DIR` | No | `./artifacts` | No | Local directory path for persisting trained model artifacts |
| `GROQ_API_KEY` | Yes | `""` | **YES** | Groq Cloud API key for LangGraph reasoning node |
| `GROQ_PRIMARY_MODEL` | No | `openai/gpt-oss-120b` | No | Primary LLM model identifier on Groq |
| `GROQ_FALLBACK_MODEL` | No | `openai/gpt-oss-20b` | No | Fallback LLM model identifier on Groq |

---

## API Reference

### 1. Health & Discovery

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/health` | None | Public | Lightweight liveness probe |
| `GET` | `/api/v1/health` | None | Public | Service metadata and uptime information |
| `GET` | `/api/v1/health/ready` | None | Public | Readiness check probing Supabase and ML service |
| `GET` | `/api/v1` | None | Public | Root API catalog advertising mounted endpoints |

### 2. Authentication & User Management

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Active | Retrieves authenticated user profile and role context |
| `POST` | `/api/v1/auth/invite` | Bearer JWT | `ADMIN` | Dispatches user email invitation (`USER` or `AUDITOR` only) |
| `POST` | `/api/v1/auth/resend-invite` | Bearer JWT | `ADMIN` | Resends invitation email for pending accounts |
| `POST` | `/api/v1/auth/revoke-invite` | Bearer JWT | `ADMIN` | Revokes pending user invitation |
| `POST` | `/api/v1/auth/activate` | Bearer JWT | `INVITED` | Activates invited account after password establishment |
| `POST` | `/api/v1/auth/suspend` | Bearer JWT | `ADMIN` | Suspends active account |
| `POST` | `/api/v1/auth/reactivate` | Bearer JWT | `ADMIN` | Reactivates suspended account |
| `GET` | `/api/v1/auth/users` | Bearer JWT | `ADMIN` | Lists all user profiles with lifecycle statuses |
| `PATCH` | `/api/v1/auth/users/:id/role` | Bearer JWT | `ADMIN` | Modifies role assignment for target user |

### 3. Document Workspace & Attachments

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/api/v1/documents` | Bearer JWT | All Roles | Lists accessible documents with pagination and status filters |
| `POST` | `/api/v1/documents` | Bearer JWT | All Roles | Creates a new document in `DRAFT` status |
| `GET` | `/api/v1/documents/:id` | Bearer JWT | All Roles | Retrieves document metadata and full content |
| `PATCH` | `/api/v1/documents/:id` | Bearer JWT | All Roles | Updates document content and creates a new version |
| `DELETE` | `/api/v1/documents/:id` | Bearer JWT | All Roles | Soft-deletes document (`deleted_at`); permanent delete requires `ADMIN` |
| `POST` | `/api/v1/documents/:id/restore` | Bearer JWT | All Roles | Restores soft-deleted document |
| `GET` | `/api/v1/documents/:id/versions` | Bearer JWT | All Roles | Retrieves chronological version history for document |
| `GET` | `/api/v1/documents/:id/versions/:version` | Bearer JWT | All Roles | Retrieves specific historical version snapshot |
| `GET` | `/api/v1/documents/:id/versions/:v1/compare/:v2` | Bearer JWT | All Roles | Generates structured text diff between two versions |
| `GET` | `/api/v1/documents/:id/attachments` | Bearer JWT | All Roles | Lists attachments associated with document |
| `POST` | `/api/v1/documents/:id/attachments` | Bearer JWT | All Roles | Uploads Base64 attachment (up to 50 MiB binary limit) |
| `GET` | `/api/v1/documents/:id/attachments/:attId/download` | Bearer JWT | All Roles | Generates signed download URL (300s TTL) |
| `DELETE` | `/api/v1/documents/:id/attachments/:attId` | Bearer JWT | All Roles | Deletes attachment metadata and underlying storage object |

### 4. Immutable Audit Logs

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/api/v1/audit-logs` | Bearer JWT | `AUDITOR`, `ADMIN` | Queries immutable audit log entries with multi-field filtering |

### 5. Anomaly Detection & Telemetry Processing

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `POST` | `/api/v1/ml/process-batch` | Bearer JWT | `AUDITOR`, `ADMIN` | Processes pending audit events, queries ML, and escalates |
| `GET` | `/api/v1/anomalies` | Bearer JWT | `AUDITOR`, `ADMIN` | Lists detected anomaly records with severity filtering |
| `PATCH` | `/api/v1/anomalies/:id/status` | Bearer JWT | `AUDITOR`, `ADMIN` | Updates anomaly review status |

### 6. Security Incidents & Automated Investigations

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/api/v1/incidents` | Bearer JWT | `AUDITOR`, `ADMIN` | Lists security incidents with severity/status filters |
| `POST` | `/api/v1/incidents` | Bearer JWT | `AUDITOR`, `ADMIN` | Manually creates a security incident |
| `POST` | `/api/v1/incidents/from-anomaly/:anomalyId` | Bearer JWT | `AUDITOR`, `ADMIN` | Escalates an anomaly detection into an incident |
| `GET` | `/api/v1/incidents/:id` | Bearer JWT | `AUDITOR`, `ADMIN` | Retrieves incident details |
| `PATCH` | `/api/v1/incidents/:id/status` | Bearer JWT | `AUDITOR`, `ADMIN` | Updates incident status (`OPEN`, `IN_INVESTIGATION`, `RESOLVED`, etc.) |
| `GET` | `/api/v1/incidents/:id/evidence` | Bearer JWT | `AUDITOR`, `ADMIN` | Lists evidence items linked to incident |
| `POST` | `/api/v1/incidents/:id/investigate` | Bearer JWT | `AUDITOR`, `ADMIN` | Triggers automated LangGraph investigation workflow |
| `GET` | `/api/v1/incidents/:id/investigations` | Bearer JWT | `AUDITOR`, `ADMIN` | Lists historical investigation execution runs |
| `GET` | `/api/v1/incidents/:id/reports` | Bearer JWT | `AUDITOR`, `ADMIN` | Retrieves forensic investigation reports |

### 7. Unified Operations Dashboard

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/api/v1/dashboard/operations` | Bearer JWT | `AUDITOR`, `ADMIN` | Returns unified operations dataset (metrics, feed, needs attention, health) |
| `GET` | `/api/v1/dashboard/stream` | Bearer JWT | `AUDITOR`, `ADMIN` | Server-Sent Events (SSE) connection for real-time dashboard events |
| `GET` | `/api/v1/dashboard/summary` | Bearer JWT | `AUDITOR`, `ADMIN` | Returns core security metrics summary |
| `GET` | `/api/v1/dashboard/activity` | Bearer JWT | `AUDITOR`, `ADMIN` | Returns bounded security activity feed |

### 8. Conversational AI Security Agent

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `POST` | `/api/v1/agent/chat` | Bearer JWT | All Roles | Conversational assistant with Generative UI and RBAC filtering |

### 9. User Notifications

| Method | Endpoint | Auth | Role | Description |
| :--- | :--- | :---: | :---: | :--- |
| `GET` | `/api/v1/notifications` | Bearer JWT | All Roles | Retrieves notifications for the authenticated user |
| `GET` | `/api/v1/notifications/unread-count` | Bearer JWT | All Roles | Retrieves unread notification count |
| `PATCH` | `/api/v1/notifications/:id/read` | Bearer JWT | All Roles | Marks single notification as read |
| `POST` | `/api/v1/notifications/read-all` | Bearer JWT | All Roles | Marks all notifications as read for current user |

### 10. ML Service Internal Endpoints (`:8000`)

| Method | Endpoint | Auth Header | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | None | ML service liveness probe |
| `GET` | `/health/ready` | None | ML service readiness probe |
| `POST` | `/api/v1/features/extract` | `X-Internal-Service-Key` | Extracts 12-D feature vectors from raw audit logs |
| `POST` | `/api/v1/model/train` | `X-Internal-Service-Key` | Trains Isolation Forest model on supplied feature vectors |
| `POST` | `/api/v1/predict` | `X-Internal-Service-Key` | Runs inference and returns calibrated anomaly scores |
| `POST` | `/api/v1/investigation/run` | `X-Internal-Service-Key` | Executes LangGraph 9-node investigation state graph |

---

## Database Overview

The PostgreSQL database schema enforces data integrity through foreign keys, check constraints, Row-Level Security, and immutable triggers.

```mermaid
erDiagram
    profiles ||--o{ documents : "owns"
    profiles ||--o{ audit_logs : "actor"
    profiles ||--o{ notifications : "receives"
    documents ||--o{ document_versions : "has"
    documents ||--o{ document_attachments : "contains"
    incidents ||--o{ incident_evidence : "contains"
    incidents ||--o{ investigation_runs : "executes"
    incidents ||--o{ investigation_reports : "yields"
    anomaly_detections ||--o| incidents : "escalates to"

    profiles {
        uuid id PK
        string email
        string full_name
        string role
        string status
        timestamp created_at
    }

    documents {
        uuid id PK
        string title
        text content
        string status
        uuid owner_id FK
        integer current_version
        timestamp deleted_at
    }

    audit_logs {
        uuid id PK
        string action
        string entity_type
        uuid entity_id
        uuid actor_id FK
        jsonb old_data
        jsonb new_data
        jsonb metadata
        timestamp timestamp
    }

    incidents {
        uuid id PK
        string title
        string severity
        string status
        string category
        uuid assigned_to FK
    }

    anomaly_detections {
        uuid id PK
        uuid user_id FK
        float anomaly_score
        string severity
        string status
        timestamp detected_at
    }
```

### Key Database Tables

1. **`profiles`:** Extends `auth.users` with application role (`USER`, `AUDITOR`, `ADMIN`), account status (`INVITED`, `ACTIVE`, `SUSPENDED`, `DEACTIVATED`), display name, and inviter tracking.
2. **`documents`:** Stores document metadata, content, status (`DRAFT`, `IN_REVIEW`, `PUBLISHED`, `ARCHIVED`), owner reference, version counter, and soft-deletion timestamp (`deleted_at`).
3. **`document_versions`:** Immutable snapshots of document revisions containing full historical title, content, version number, author, and change summary.
4. **`document_attachments`:** Metadata for files uploaded to the private `document-attachments` storage bucket.
5. **`audit_logs`:** Write-once log table containing action identifiers, actor snapshots, before/after JSONB deltas, IP addresses, user agents, and correlation IDs.
6. **`anomaly_detections`:** Records generated by the Isolation Forest model containing calibrated scores, severity tiers, feature snapshots, and review statuses.
7. **`incidents`:** Core security incident tracking records with assigned ownership, severity levels, and statuses.
8. **`incident_evidence`:** Associative table linking audit events, anomaly detections, and diff snapshots directly to incidents.
9. **`investigation_runs`:** Execution logs of LangGraph investigation workflows, capturing duration, model provider, model name, and raw status.
10. **`investigation_reports`:** Grounded forensic reports containing structured findings, root cause analysis, attack patterns, and remediation recommendations.
11. **`ml_pending_event_queue`:** Event queue tracking unprocessed audit log entries for batch ML inference.
12. **`notifications`:** In-app notification queue for security alerts and status changes.

### Audit Immutability Protection

Audit log immutability is enforced at the database engine level via the following trigger:

```sql
CREATE OR REPLACE FUNCTION trg_prevent_audit_logs_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit log entries are immutable. UPDATE and DELETE operations are strictly prohibited.'
        USING ERRCODE = '55000';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON public.audit_logs
FOR EACH ROW EXECUTE FUNCTION trg_prevent_audit_logs_mutation();
```

---

## Running the Application

### Expected Service Startup Order
1. **Supabase Database & Storage** (Reachable and migrations applied)
2. **ML Engine** (`http://localhost:8000`)
3. **Backend API Gateway** (`http://localhost:5001`)
4. **Frontend Single-Page Application** (`http://localhost:3000`)

---

### Step 1: Start ML Engine

```bash
cd ml-service
# Activate virtual environment (.venv)
.venv\Scripts\activate   # Windows
# source .venv/bin/activate # Linux/macOS

uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload
```
*Health verification:* Navigate to `http://localhost:8000/health`.

---

### Step 2: Start Backend API Gateway

```bash
cd backend
npm run dev
# Starts Express server on http://localhost:5001 (or PORT defined in backend/.env)
```
*Health verification:* Navigate to `http://localhost:5001/api/v1/health`.

---

### Step 3: Start Frontend SPA

```bash
cd frontend
npm run dev
# Vite starts development server on http://localhost:3000
```
Open `http://localhost:3000` in your web browser.

---

### Demo Data Seeding & Cleanup Utilities

To populate the local or staging environment with realistic documents, version revisions, Base64 attachments, and interleaved audit trails:

```bash
node backend/scripts/seed_demo_data.js
```

To purge demonstration documents and attachments prior to production cutover:

```bash
node backend/scripts/cleanup_demo_data.js
```

---

## Testing

The project maintains comprehensive test coverage across integration, security, and unit suites.

> [!NOTE]
> Testing commands below are documented for development reference. Do not execute test commands during read-only inspection tasks.

### Backend Test Suite (Jest)
```bash
cd backend
npm test
# Executes 26 test suites covering 301 integration, security, and unit tests
npm run test:coverage
```

### Frontend Test Suite (Node Native Runner)
```bash
cd frontend
npm test
# Executes 55 test suites covering 150 component, formatter, and contract tests
npm run build
# Validates production Vite bundling
```

### ML Engine Test Suite (Pytest)
```bash
cd ml-service
pytest tests/
# Validates 45 test cases across API routes, feature extraction, calibration, and LangGraph
```

---

## Security

The platform implements multi-layered defense-in-depth security controls:

1. **Authentication:** All protected routes require a signed Supabase JWT passed via the `Authorization: Bearer <token>` header. Token transmission via query strings is rejected to protect against browser history logging and referrer leakage.
2. **Role-Based Access Control (RBAC):** Every request is validated against active account status (`ACTIVE`) and verified role clearance (`USER`, `AUDITOR`, `ADMIN`).
3. **Row-Level Security (RLS):** Declarative PostgreSQL policies enforce tenant and author boundaries directly in database query execution.
4. **Audit Immutability:** Write-once triggers enforce append-only guarantees on `public.audit_logs`, preventing tampering even by application service roles.
5. **Internal Service Authentication:** All communication between the Node.js API Gateway and the Python ML service requires a constant-time HMAC-verified header (`X-Internal-Service-Key`), blocking unauthorized network access.
6. **Input Validation:** All incoming HTTP payloads are validated at runtime using Zod (Express) and Pydantic (FastAPI).
7. **Rate Limiting:** IP-based rate limiting via `express-rate-limit` prevents brute-force attacks on authentication routes and protects ML inference endpoints.
8. **Size Boundaries:** Attachment uploads are validated for MIME type and capped at 50 MiB binary size; the Express gateway enforces a 70 MB Base64 parser ceiling, and the FastAPI service enforces an independent 10 MB payload cap.

---

## Troubleshooting

### 1. Database Connection & Environment Errors
- **Error:** `SUPABASE_URL is mandatory in production` or `Environment validation failed`
- **Solution:** Verify that `backend/.env` exists and contains valid `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.

### 2. ML Service Connectivity
- **Error:** `Platform Health reports ML Detection Service as UNAVAILABLE`
- **Solution:** Ensure the Python virtual environment is activated and Uvicorn is running on port 8000 (`uvicorn src.main:app --host 0.0.0.0 --port 8000`). Verify `ML_SERVICE_URL` in `backend/.env`.

### 3. Internal Key Authentication Failure
- **Error:** `401 Unauthorized: Invalid internal service key provided`
- **Solution:** Check that `ML_SERVICE_SECRET` in `backend/.env` matches `ML_SERVICE_SECRET` in `ml-service/.env` exactly, and that the secret contains at least 32 characters.

### 4. Groq LLM Inference Failures
- **Error:** `Groq API key is not configured on the server` or `Groq AI API error (429)`
- **Solution:** Verify `GROQ_API_KEY` is present in both `backend/.env` and `ml-service/.env`. If free-tier TPM rate limits are reached on `openai/gpt-oss-120b`, the system automatically falls back to `openai/gpt-oss-20b`.

### 5. Frontend Missing Environment Variables
- **Error:** Supabase client fails to initialize on frontend (`supabaseUrl is required`)
- **Solution:** Verify `frontend/.env` contains `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Restart the Vite development server (`npm run dev`) after editing `.env`.

---

## Deployment Considerations

- **Service Separation:** In production environments, run the Node.js Express Gateway and Python FastAPI service in separate isolated containers or cloud runtime instances.
- **Internal ML Microservice Boundary:** The FastAPI ML Engine should remain on an internal private network (VPC/private subnet), accessible only by the Express Gateway via reverse proxy or private service discovery. It should not be exposed to the public internet.
- **Frontend Reverse Proxy:** For production deployments, serve the built Vite SPA (`frontend/dist`) through a reverse proxy (e.g., Nginx or Cloudflare Pages) that forwards `/api/` traffic to the Express API Gateway.
- **Database Migrations:** Staging and production databases should be updated using formal migration pipelines (`supabase db push` or CI/CD runner) rather than ad-hoc manual SQL execution.

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
