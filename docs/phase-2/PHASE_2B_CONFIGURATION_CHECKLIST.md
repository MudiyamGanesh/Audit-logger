# Phase 2B Production Configuration Checklist & Secret Management

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Implementation Branch:** `feature/phase-2-backend`  

---

## 1. Supabase Dashboard Configuration Checklist

Before deploying Phase 2B to staging or production, ensure the following settings are configured in the Supabase Management Dashboard:

### A. Authentication Settings (`Authentication > Configuration`)
- [ ] **Disable Public Signups:**  
  * Navigate to **Authentication > Providers > Email**.
  * Uncheck **"Enable Signups"** (or set `Allow new users to sign up` to `false`).
  * *Reason:* Enforces the invitation-only onboarding model. Only administrators invoking `/api/v1/auth/invite` can create user accounts via the Admin API.
- [ ] **Email Confirmations:**  
  * Ensure **"Confirm email"** is **enabled**.
  * *Reason:* Required for SEC-P2B-003. Users must confirm their email before `/api/v1/auth/activate` will transition their account to `ACTIVE`.
- [ ] **Redirect URLs:**  
  * Set **Site URL** to the production frontend domain (e.g., `https://auditlogger.example.com`).
  * Add authorized **Redirect URLs** for invitation acceptance and password reset:  
    `https://auditlogger.example.com/auth/callback`  
    `https://auditlogger.example.com/auth/reset-password`
  * Remove any localhost or wildcard URLs from production redirect allowlists.
- [ ] **Email Templates:**  
  * Customize the **"Invite user"** template to direct the invited user to the frontend onboarding flow.
  * Ensure the invitation token URL links to the secured activation route.

### B. Database & Network Security
- [ ] **PostgreSQL Network Restrictions:**  
  * Restrict database access to trusted backend IPs or enable Supabase connection pooling (port 6543 / 5432).
  * Ensure SSL is enforced (`sslmode=require`).
- [ ] **Row Level Security (RLS):**  
  * Confirm RLS is enabled on all 13 public tables (already enabled on remote project `uaelvqspfadmivpsmgca`).

---

## 2. Environment Variables Specification

The backend requires the following environment variables configured in `backend/.env`. All variables are validated at startup via Zod in `backend/src/config/env.js`.

| Variable | Type | Required | Default | Description | Example Format |
|---|---|---|---|---|---|
| `NODE_ENV` | `string` | Yes | `development` | Runtime environment (`development`, `test`, `production`) | `production` |
| `PORT` | `number` | No | `3000` | Port on which Express server listens (1024-65535) | `3000` |
| `SUPABASE_URL` | `string (URL)` | Yes in prod | — | Supabase project API URL (HTTPS) | `https://your-project.supabase.co` |
| `SUPABASE_ANON_KEY` | `string` | Yes in prod | — | Supabase public anonymous API key (used for unprivileged health checks & user token verification) | `eyJhbGciOiJIUzI1NiIsInR5c...` |
| `SUPABASE_SERVICE_ROLE_KEY` | `string` | Yes in prod | — | Supabase administrative service role key (restricted strictly to admin routes like `/invite`) | `eyJhbGciOiJIUzI1NiIsInR5c...` |
| `CORS_ORIGIN` | `string` | No | `http://localhost:3000` | Comma-separated list of allowed CORS origins | `https://auditlogger.example.com` |
| `TRUST_PROXY` | `string` | No | `loopback` | Express trust-proxy configuration (`false`, `true`, IP, or subnet) | `loopback,linklocal,uniquelocal` |
| `LOG_LEVEL` | `string` | No | `info` | Minimum log level (`debug`, `info`, `warn`, `error`) | `info` |

> [!CAUTION]
> **NEVER** commit `.env` files or real secret tokens to git. Use fictional placeholders in `.env.example` as verified by regression tests.

---

## 3. Secret Management & Key Rotation Recommendations

1. **Secret Storage:**  
   * In production, store `SUPABASE_SERVICE_ROLE_KEY` in a dedicated secret store (e.g., AWS Secrets Manager, GCP Secret Manager, HashiCorp Vault) and inject at container startup.
2. **Access Isolation:**  
   * The `SUPABASE_SERVICE_ROLE_KEY` bypasses all Row Level Security. Keep it strictly quarantined to administrative operations (`/invite`, `/suspend`, `/reactivate`) and never expose it to client-facing code or user document RPCs.
3. **Key Rotation Ceremony:**  
   * When rotating Supabase API keys:
     1. Generate a new key in the Supabase Dashboard.
     2. Update the environment configuration in the secret manager.
     3. Perform a zero-downtime rolling restart of backend instances.
     4. Invalidate the old key in Supabase.
4. **Log Redaction:**  
   * The backend's structured logger automatically scrubs Bearer tokens and sensitive parameters. Ensure any external log forwarders (e.g., Datadog, CloudWatch) have secondary masking rules configured.
