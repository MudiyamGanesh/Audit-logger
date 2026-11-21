# Phase 2C Implementation Report — Document Management, Storage & Audit Retrieval

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Implementation Branch:** `feature/phase-2-backend`  
**Execution Date:** 2026-11-21  
**Target Supabase Project:** `uaelvqspfadmivpsmgca` (ap-south-1)  

---

## 1. Executive Summary

Phase 2C completes the backend core services by delivering:
1. **Document Lifecycle APIs (`/api/v1/documents`):** Full CRUD operations backed by transactional PostgreSQL RPCs that guarantee document mutations and immutable audit logs commit together.
2. **Document Version History & Comparison (`/api/v1/documents/:id/versions`):** Immutable historical snapshots with line-by-line structured delta comparison.
3. **Private Attachment Management (`/api/v1/documents/:id/attachments`):** Secure binary storage in the private `document-attachments` bucket, enforcing MIME type allowlists, 50MB file size limits, directory traversal guards, and short-lived signed download URLs.
4. **Audit Trail Retrieval APIs (`/api/v1/audit-logs`):** Paginated, multi-criteria activity query engine restricted strictly to `AUDITOR` and `ADMIN` roles, with immutable database append-only enforcement.

Zero changes were made to the `main` branch. All operations strictly preserve existing database schema, Row Level Security policies, and the original MySQL prototype data.

---

## 2. API Endpoints & Request/Response Contracts

All routes are mounted under `/api/v1` and protected by authentication, active account lifecycle validation, and PostgreSQL Row Level Security (RLS).

### 2.1 Document Management

| Endpoint | Method | Role / Status | Description |
|---|---|---|---|
| `/api/v1/documents` | GET | Any Active User | Paginated listing of documents accessible under RLS (author sees own + published; auditor sees active; admin sees all) |
| `/api/v1/documents/:id` | GET | Any Active User | Retrieves single document by UUID under RLS |
| `/api/v1/documents` | POST | Any Active User | Atomically creates document, initial version 1, and audit log via `create_document_with_audit` RPC |
| `/api/v1/documents/:id` | PATCH | Author or Admin | Atomically updates document, appends new version, and logs audit record via `update_document_with_audit` RPC |
| `/api/v1/documents/:id` | DELETE | Author or Admin | Soft-deletes document by default (`p_soft_delete = true`); permanent deletion restricted strictly to `ADMIN` (`?permanent=true`) |

#### POST `/api/v1/documents` Contract:
* **Request:**
  ```json
  {
    "title": "Corporate Information Security Policy",
    "content": "Mandatory access control guidelines...",
    "status": "DRAFT",
    "metadata": { "department": "Security" }
  }
  ```
* **Response (201 Created):**
  ```json
  {
    "status": "success",
    "message": "Document created successfully.",
    "data": {
      "document": {
        "id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        "title": "Corporate Information Security Policy",
        "content": "Mandatory access control guidelines...",
        "status": "DRAFT",
        "created_by": "33333333-3333-4333-8333-333333333333",
        "created_at": "2026-11-21T13:00:00.000Z",
        "updated_at": "2026-11-21T13:00:00.000Z"
      }
    }
  }
  ```

---

### 2.2 Document Version History & Structured Comparison

| Endpoint | Method | Role / Status | Description |
|---|---|---|---|
| `/api/v1/documents/:id/versions` | GET | Author, Auditor, Admin | Lists all historical versions of the document ordered by `version_number DESC` |
| `/api/v1/documents/:id/versions/:version` | GET | Author, Auditor, Admin | Retrieves specific snapshot version by version number |
| `/api/v1/documents/:id/versions/:v1/compare/:v2` | GET | Author, Auditor, Admin | Computes structured line-by-line delta comparison between version `v1` and `v2` |

#### Comparison Response Sample:
```json
{
  "status": "success",
  "data": {
    "documentId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    "comparison": {
      "fromVersion": { "versionNumber": 1, "title": "Security Policy v1", "status": "DRAFT" },
      "toVersion": { "versionNumber": 2, "title": "Security Policy v2", "status": "PUBLISHED" },
      "titleChanged": true,
      "statusChanged": true,
      "contentDiff": {
        "isIdentical": false,
        "stats": { "addedLines": 2, "removedLines": 1, "unchangedLines": 5, "totalChanges": 3 },
        "changes": [
          { "type": "unchanged", "line": "Section 1: Scope", "oldLineNumber": 1, "newLineNumber": 1 },
          { "type": "removed", "line": "Draft text to be revised", "oldLineNumber": 2 },
          { "type": "added", "line": "Approved policy text for publication", "newLineNumber": 2 }
        ]
      }
    }
  }
}
```

---

### 2.3 Private Attachment Operations

Binary attachments are isolated within the private Supabase Storage bucket `document-attachments`.

| Endpoint | Method | Role / Status | Description |
|---|---|---|---|
| `/api/v1/documents/:id/attachments` | GET | Author, Auditor, Admin | Lists metadata for all attachments of document under RLS |
| `/api/v1/documents/:id/attachments` | POST | Author or Admin | Uploads attachment file to Storage and registers metadata record; records `ATTACHMENT_UPLOAD` audit entry |
| `/api/v1/documents/:id/attachments/:attachmentId/download` | GET | Author, Auditor, Admin | Generates short-lived signed URL (300s TTL) for authorized download |
| `/api/v1/documents/:id/attachments/:attachmentId` | DELETE | Author or Admin | Removes binary from Storage and deletes metadata row; records `ATTACHMENT_DELETE` audit entry |

#### Security Controls:
1. **Path Traversal Guard:** Files are stored strictly at `{document_id}/{attachment_id}_{safeFilename}`. Download requests verify the storage path begins with `{document_id}/`.
2. **MIME Type Allowlist:** Enforced strictly via Zod validation and Storage bucket configuration:
   `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`, `text/csv`, `image/png`, `image/jpeg`.
3. **File Size Limit:** Enforced at 50 Megabytes (`52428800` bytes).
4. **Bucket Privacy:** `storage.buckets.public = false`. Public URLs are never issued.

---

### 2.4 Audit Log Retrieval APIs

| Endpoint | Method | Role / Status | Description |
|---|---|---|---|
| `/api/v1/audit-logs` | GET | `AUDITOR`, `ADMIN` | Multi-criteria paginated query engine for immutable audit activity history |

#### Query Parameters Supported:
* `page`: integer (default 1)
* `limit`: integer (default 50, max 100)
* `actorId`: UUID filter
* `action`: string filter (`CREATE`, `UPDATE`, `SOFT_DELETE`, `HARD_DELETE`, `ATTACHMENT_UPLOAD`, `INVITE`, `ACTIVATE`, etc.)
* `entityType`: string filter (`documents`, `document_attachments`, `profile`)
* `entityId`: string filter
* `correlationId`: string filter (X-Request-Id correlation)
* `startDate` / `endDate`: ISO 8601 date filters

#### Immutability Guarantee:
Ordinary users (`USER`) attempting to view audit logs receive HTTP `403 FORBIDDEN`. No `POST`, `PUT`, `PATCH`, or `DELETE` endpoints are mounted on `/api/v1/audit-logs` (returns HTTP 404). Database triggers prevent table modification.
