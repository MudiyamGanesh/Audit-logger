# Supabase Setup & Operations Guide

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Phase:** Phase 1 — Supabase Foundation & Database Architecture  

---

## 1. Prerequisites & Environment Setup

To deploy and maintain the Supabase PostgreSQL foundation, ensure you have:
1. A **Supabase Cloud Account** (or self-hosted Supabase instance).
2. A Supabase project created (record your `Project Ref`, `API URL`, `anon key`, `service_role key`, and `Database Password`).
3. Node.js `v18+` or `v20+` installed locally.
4. Supabase CLI (optional, but recommended for local migrations):
   ```bash
   npm install -g supabase
   # Verify installation
   supabase --version
   ```

---

## 2. Admin Invitation-Only Authentication Configuration

The target system mandates **strict admin-invitation registration**. Self-service public signup must be disabled:

### Required Dashboard Settings (Supabase Web Console)
1. Navigate to **Authentication** > **Providers** > **Email**.
2. **Disable "Allow new users to sign up"**:
   - Uncheck `Enable Sign Up` (or ensure `enable_signup = false` in `supabase/config.toml`).
   - This ensures only users invited via the Supabase Dashboard or the future backend Admin Invitation API (`supabase.auth.admin.inviteUserByEmail()`) can create accounts.
3. **Confirm Email**:
   - Ensure `Confirm email` is enabled.
4. **Site URL & Redirect URLs**:
   - Set Site URL to: `http://localhost:3000` (development) or production domain.
   - Set Redirect URLs to: `http://localhost:3000/**`.

---

## 3. Applying Database Migrations

All Phase 1 migrations are organized sequentially in `supabase/migrations/`:

| Order | Migration File | Purpose |
| :--- | :--- | :--- |
| **01** | `20261120000001_initial_schema.sql` | Extensions, tables, triggers, auth hook, indexes |
| **02** | `20261120000002_row_level_security.sql` | Security definer functions, RLS activation & table policies |
| **03** | `20261120000003_reliable_audit_persistence.sql` | Transactional mutation + audit logging RPCs |
| **04** | `20261120000004_storage_setup.sql` | Storage bucket creation & storage RLS policies |

### Method A: Remote Execution via Supabase CLI (Recommended)
1. Authenticate Supabase CLI:
   ```bash
   supabase login
   ```
2. Link your local project repository to your remote Supabase project:
   ```bash
   supabase link --project-ref your-project-ref
   ```
3. Push all migrations directly to the remote PostgreSQL database:
   ```bash
   supabase db push
   ```

### Method B: Manual Execution via Supabase SQL Editor
If using the web console directly:
1. Open your project on [https://supabase.com/dashboard](https://supabase.com/dashboard).
2. Open the **SQL Editor** from the left navigation.
3. Open and execute the migration files **in exact numerical order** (`01` through `04`).
4. Execute `scripts/verify_database_integrity.js` locally to verify schema and policy integrity.

---

## 4. Private Storage Configuration

The system uses a private bucket for binary attachments:
- **Bucket ID:** `document-attachments`
- **Visibility:** `Private` (`public = false`)
- **File Size Limit:** `52,428,800 bytes` (50 MiB)
- **Allowed MIME Types:** PDF, DOC, DOCX, TXT, CSV, PNG, JPEG.

Migration `20261120000004_storage_setup.sql` automatically registers the bucket in `storage.buckets` and configures RLS policies on `storage.objects`.

Verify in Dashboard:
1. Go to **Storage** > **Buckets**.
2. Confirm `document-attachments` is listed with a **padlock icon** (Private).

---

## 5. Environment Variables Configuration

Copy the template from `backend/.env.example` to `backend/.env` (and root `.env` for frontend):

```env
# Supabase Project Connection
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# Transaction Pooler Connection (Port 6543)
DATABASE_URL=postgresql://postgres.your-project-ref:your-password@aws-0-us-east-1.pooler.supabase.com:6543/postgres
```

> [!CAUTION]
> Never commit `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL` to Git. The service-role key bypasses all Row Level Security and must be restricted to secure backend environments.
