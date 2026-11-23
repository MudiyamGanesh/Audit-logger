# Phase 6 API Reference: Minimal Security Dashboard & Incident Management

**Document:** `PHASE_6_API_REFERENCE.md`  
**Phase:** Phase 6 — Minimal Security Dashboard & Incident Management  
**Mount Prefix:** `/api/v1/dashboard`  
**Authentication:** Mandatory Supabase Bearer JWT  
**Role Authorization:** Strictly `AUDITOR` or `ADMIN` (HTTP 403 Forbidden for `USER`)  

---

## 1. Endpoints Overview

| Method | Endpoint | Description | Role Access |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/dashboard/summary` | Retrieves the 4 essential security metrics | `AUDITOR`, `ADMIN` |
| `GET` | `/api/v1/dashboard/activity` | Retrieves bounded recent security activity stream | `AUDITOR`, `ADMIN` |

Reused Existing Endpoints:
- `GET /api/v1/incidents?limit=5` (Recent Incidents)
- `POST /api/v1/incidents/:id/investigate` (Investigate Incident)
- `GET /api/v1/anomalies?limit=10` (Review Detection Alerts)
- `POST /api/v1/incidents/from-anomaly/:anomalyId` (Escalate Anomaly)

---

## 2. GET /api/v1/dashboard/summary

### Headers
```http
Authorization: Bearer <JWT>
```

### Success Response (HTTP 200 OK)
```json
{
  "status": "success",
  "data": {
    "metrics": {
      "totalIncidents": 2,
      "openIncidents": 2,
      "criticalIncidents": 2,
      "activeInvestigations": 0
    },
    "calculatedAt": "2026-11-23T09:47:45.123Z"
  },
  "requestId": "a1b2c3d4-e5f6-7890-abcd-ef1234567890"
}
```

### Error Responses
- `401 Unauthorized`: Missing or invalid Bearer token.
- `403 Forbidden`: Authenticated user role is `USER`.

---

## 3. GET /api/v1/dashboard/activity

### Query Parameters
| Parameter | Type | Required | Default | Validation | Description |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `limit` | integer | No | 10 | `min(1), max(50)` | Number of activity records to return |

### Success Response (HTTP 200 OK)
```json
{
  "status": "success",
  "data": {
    "activity": [
      {
        "id": "anom-afabdac5-2c8e-4c3f-acb3-9950b2e5dd51",
        "sourceId": "afabdac5-2c8e-4c3f-acb3-9950b2e5dd51",
        "sourceType": "ANOMALY_DETECTION",
        "eventType": "ML Outlier (IsolationForest)",
        "severity": "HIGH",
        "status": "DETECTED",
        "score": 0.816034,
        "actor": "User b912e343",
        "entityType": "anomaly_detection",
        "entityId": "afabdac5-2c8e-4c3f-acb3-9950b2e5dd51",
        "timestamp": "2026-11-23T03:00:58.684Z",
        "link": "/incidents"
      },
      {
        "id": "audit-eb1d91ea-07d0-40e8-971c-3b0201a08b5f",
        "sourceId": "eb1d91ea-07d0-40e8-971c-3b0201a08b5f",
        "sourceType": "AUDIT_LOG",
        "eventType": "DELETE",
        "severity": "HIGH",
        "status": "LOGGED",
        "score": null,
        "actor": "Admin Operator",
        "entityType": "documents",
        "entityId": "c3aaee81-d4ba-4340-8aa8-18e0a169bdf3",
        "timestamp": "2026-11-23T02:45:00.000Z",
        "link": "/audit-logs"
      }
    ],
    "total": 2
  },
  "requestId": "b2c3d4e5-f6a7-8901-bcde-f23456789012"
}
```

### Error Responses
- `401 Unauthorized`: Token absent or invalid.
- `403 Forbidden`: Caller lacks `AUDITOR` or `ADMIN` role.
- `422 Unprocessable Entity`: `limit` parameter is non-numeric or exceeds 50.
