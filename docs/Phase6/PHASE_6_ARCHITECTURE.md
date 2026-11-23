# Phase 6 Architecture Specification: Minimal Security Dashboard & Incident Management

**Document:** `PHASE_6_ARCHITECTURE.md`  
**Phase:** Phase 6 — Minimal Security Dashboard & Incident Management  
**Branch:** `feature/phase-2-backend`  
**Accepted Baseline Commit:** `78072c146229767702cd6f26255ee47b1de5f4e9`  
**Status:** IMPLEMENTED & VERIFIED  

---

## 1. System Overview & Purpose

Phase 6 introduces a minimal, high-efficiency Security Operations Dashboard into the existing Audit Logger platform. Anchored strictly to the 9-pass Unslopping framework (`heydamir/unslop`) and `designs/DESIGN-auditlogger.md`, the dashboard provides Administrators and Auditors with immediate situational awareness regarding active security posture without clutter, fake statistics, or unnecessary analytics abstractions.

The dashboard directly answers four core operational questions:
1. **What is our current incident volume?** (Total Incidents metric)
2. **What requires immediate operator intervention?** (Open Incidents metric + Recent Incidents list)
3. **Are any severe threats active?** (Critical Incidents metric)
4. **Is automated forensic analysis currently running?** (Active Investigations metric)

---

## 2. Architectural Boundaries & Data Flow

```mermaid
flowchart TD
    subgraph Frontend ["Frontend (React 18 + Tailwind + Vite)"]
        SDV["SecurityDashboardView (/dashboard)"]
        SMG["SecurityMetricsGrid (4 Essential Metrics)"]
        SQA["SecurityQuickActions (4 Operational Actions)"]
        RIT["RecentIncidentsTable (Latest 5 Incidents)"]
        RSAL["RecentSecurityActivityList (Bounded Stream)"]
        SDV --> SMG
        SDV --> SQA
        SDV --> RIT
        SDV --> RSAL
    end

    subgraph Backend ["Express Backend API (Port 5001)"]
        DR["/api/v1/dashboard"]
        IR["/api/v1/incidents"]
        AR["/api/v1/anomalies"]
        ALR["/api/v1/audit-logs"]
        DS["DashboardService"]
        IIS["IncidentInvestigationService"]
        DR --> DS
        IR --> IIS
    end

    subgraph Database ["PostgreSQL (Supabase Staging: pvldjmhtjuluxtgfeqmv)"]
        T_INC["public.incidents"]
        T_RUN["public.investigation_runs"]
        T_ANOM["public.anomaly_detections"]
        T_AUD["public.audit_logs"]
    end

    subgraph MLService ["Python ML Service (FastAPI: Port 8000)"]
        LG["LangGraph Investigation Pipeline"]
    end

    SMG -->|GET /dashboard/summary| DR
    RSAL -->|GET /dashboard/activity| DR
    RIT -->|GET /incidents?limit=5| IR
    SQA -->|POST /incidents/:id/investigate| IR
    SQA -->|POST /incidents/from-anomaly/:id| IR

    DS -->|Exact count queries| T_INC
    DS -->|Exact count queries| T_RUN
    DS -->|Chronological scan| T_ANOM
    DS -->|Sensitive action filter| T_AUD

    IIS -->|HTTP POST /api/v1/investigations/run| LG
```

---

## 3. Four Essential Security Metrics

| Metric | Definition | Underlying Database Query / Constraint |
| :--- | :--- | :--- |
| **Total Incidents** | Total number of recorded security incidents | `SELECT count(*) FROM public.incidents` |
| **Open Incidents** | Incidents currently requiring operator attention | `SELECT count(*) FROM public.incidents WHERE status IN ('OPEN', 'IN_INVESTIGATION')` |
| **Critical Incidents** | Incidents flagged with critical severity | `SELECT count(*) FROM public.incidents WHERE severity = 'CRITICAL'` |
| **Active Investigations** | LangGraph AI workflows currently executing | `SELECT count(*) FROM public.investigation_runs WHERE status = 'RUNNING'` |

---

## 4. Recent Security Activity Stream

The activity stream combines two authoritative security sources into a unified, chronological, bounded list:
1. **Machine Learning Anomaly Detections** (`public.anomaly_detections`):
   - Model: IsolationForest outlier detection.
   - Severity: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`.
   - Score: Continuous outlier anomaly score.
2. **High-Impact Governance Audit Events** (`public.audit_logs`):
   - Actions: `INVITE`, `ACTIVATE`, `SUSPEND`, `REACTIVATE`, `DELETE`, `RESTORE`, `ROLE_CHANGE`, `UPDATE_ROLE`, `DOCUMENT_DELETE`.
   - Attributes: Timestamp, actor snapshot, target entity, IP address.

---

## 5. Quick Actions Lifecycle

The dashboard exposes exactly four authorized operational actions:
1. **View All Incidents**: Navigates to `/incidents` for deep incident triage.
2. **Investigate an Incident**: Interactively targets open incidents and initiates the LangGraph AI investigation pipeline.
3. **Review Detection Alerts**: Inspects pending ML anomaly detections.
4. **Escalate Anomaly**: Promotes unescalated (`status = 'DETECTED'`) anomalies into confirmed security incidents via `POST /api/v1/incidents/from-anomaly/:anomalyId`, atomically recording initial evidence and updating anomaly status to `CONFIRMED_INCIDENT` to prevent duplicate escalation.
