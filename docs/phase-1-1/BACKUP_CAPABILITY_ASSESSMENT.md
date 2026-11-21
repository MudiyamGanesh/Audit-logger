# Phase 1.1 — Supabase Backup Capability Assessment

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Organization / Project:** `audit-logger` (`uaelvqspfadmivpsmgca`)  
**Region:** South Asia (Mumbai / `ap-south-1`)  
**Assessment Date:** November 21, 2026

---

## 1. Executive Summary

This assessment investigates the disaster recovery and backup capabilities available for the project under its current configuration, compares plan tiers, and defines an architecture suitable for the current project stage.

The primary finding is:
> **On the Supabase Free plan, automated daily backups and Point-In-Time Recovery (PITR) are not available. Furthermore, standard database dumps (via pg_dump or CLI) backup only relational data and object metadata—they do NOT include binary file assets stored in Supabase Storage.**

Therefore, relying solely on Supabase platform dashboard automation would leave the system without recoverable backups. A custom, verifiable backup strategy is mandatory.

---

## 2. Supabase Tier Backup Capability Comparison

| Capability | Supabase Free Plan | Supabase Pro Plan ($25/mo) | Supabase Enterprise |
| :--- | :---: | :---: | :---: |
| **Automated Daily Backups** | None (Previously 1-day retention; now limited/paused) | 7 days retention (included) | Custom retention (up to 90 days) |
| **Downloadable Backups (Dashboard)** | Not available | Available via Dashboard | Available via Dashboard |
| **Point-in-Time Recovery (PITR)** | Not available | Optional add-on ($100/mo, 7-day retention to the second) | Included (custom retention) |
| **Supabase CLI Logical Dump** | **Supported** (`supabase db dump`) | Supported (`supabase db dump`) | Supported |
| **Direct pg_dump Connection** | **Supported** (via connection pooler port 6543) | Supported | Supported |
| **Storage Object Binary Backup** | **Requires API export** (Not in pg_dump) | Requires API / S3 sync | Requires API / S3 sync |
| **Project Pause Risk** | Paused after 7 days of inactivity | No inactivity pausing | No inactivity pausing |

---

## 3. Database vs Storage Backup Separation

A critical operational distinction must be maintained:

```
+-----------------------------------------------------------------------------------+
|                            DISASTER RECOVERY DOMAINS                              |
+-----------------------------------------+-----------------------------------------+
|        DATABASE DOMAIN (PostgreSQL 17)   |       STORAGE DOMAIN (AWS S3 Engine)    |
+-----------------------------------------+-----------------------------------------+
| - Table schemas and DDL constraints     | - Binary attachment files               |
| - Row Level Security (RLS) policies     |   (PDF, DOCX, CSV, PNG, JPEG)           |
| - Audit logs and feature vectors        | - Stored in S3 managed buckets          |
| - Stored procedures & triggers          | - Accessible via Supabase Storage API   |
| - Migration version history             | - NOT captured by pg_dump / SQL dumps   |
| - storage.objects metadata table        | - Must be backed up via file export     |
+-----------------------------------------+-----------------------------------------+
```

### 3.1 Relational Database Dumps
Running `pg_dump` or `npx supabase db dump` dumps the PostgreSQL database, including the `storage.buckets` and `storage.objects` metadata tables. However, the actual binary blobs (the physical PDF or image bytes) reside on Supabase's underlying object storage. Restoring only a SQL dump results in "orphan metadata": documents point to file IDs whose binary payloads do not exist.

### 3.2 Storage Object Backups
Storage assets in the private bucket `document-attachments` must be exported using the Supabase Storage JavaScript/Python SDK or an S3-compatible client. The export preserves the bucket path hierarchy: `<document_id>/<file_name>`.

---

## 4. Practical Backup Strategy for Current Free Plan

Because upgrading to Pro is not authorized in Phase 1.1, the project implements a hybrid client-side backup architecture:

### 4.1 Logical Database Backups (`scripts/backup_database.js`)
- Uses the authenticated Supabase Management API via `npx supabase db query --remote` to extract a complete schema, constraint, policy, index, trigger, and migration snapshot.
- Compiles a timestamped, structured JSON/SQL artifact into `backups/`.
- Computes SHA-256 checksums to verify artifact integrity.
- Safe Git Exclusion: `backups/`, `*.dump`, and `*.backup` are ignored in `.gitignore`.

### 4.2 Storage Synchronization
- An operational script downloads all objects listed in `storage.objects` for bucket `document-attachments` to a secure local staging folder before major schema modifications.

### 4.3 Automated Scheduled Workflow (Recommended for CI/CD)
To automate backups without incurring hosting costs:
- Configure a GitHub Actions scheduled workflow (`.github/workflows/db_backup.yml`) running daily at `02:00 UTC`.
- Store Supabase credentials in encrypted GitHub Repository Secrets (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`).
- Encrypt backup artifacts with GPG before uploading to secure secondary storage (or private GitHub Releases / AWS S3).
- Implement automated retention rules to retain the last 30 daily backups.

---

## 5. Risk Assessment & Limitations

1. **Point-In-Time Recovery Limitation:** On the Free plan, transactions occurring between backup runs cannot be reconstructed automatically if the project database is damaged.
2. **Project Inactivity Pausing:** Supabase Free projects with no API calls for 7 consecutive days are paused. A recurring GitHub Actions backup job prevents accidental inactivity pausing.
3. **Recovery Target:** Restoring a backup requires either an existing project or a clean Supabase project instance. The recovery runbook (`BACKUP_AND_RECOVERY_RUNBOOK.md`) documents the exact sequence.
