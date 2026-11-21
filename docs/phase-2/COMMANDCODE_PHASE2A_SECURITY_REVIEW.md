# Phase 2A Security & Adversarial QA Review (Command Code)

| Field | Value |
|---|---|
| Reviewer | Command Code — independent AppSec / adversarial QA |
| Review branch | `review/phase-2-commandcode` |
| Implementation branch (read-only) | `feature/phase-2-backend` |
| Implementation commit | **`e1a6c85e73e7b24c08eb6df2958eb96fdc81e215`** (`feat(phase-2a): implement backend foundation, security, middleware, and tests`) |
| Parent commit | `f4e4fd1` (Phase 1 database foundation) |
| Review date | 2026-11-21 |
| Scope | Milestone **2A only** — Express foundation, security middleware, health routes, Supabase client factory. Auth (2B) and documents/audit/attachments HTTP APIs (2C) are **not implemented**. |
| Live Supabase project exercised? | **No** — all automated tests ran in-process against mocks / local Express via Supertest. DB RLS/RPC controls reviewed statically from Phase 1 migrations. |

---

## 1. Executive summary

Phase 2A delivers a solid public API foundation: Helmet headers, CORS allowlist, global rate limiting, structured error masking, secret-redacting logs, Zod env validation, and a user-scoped vs service-role Supabase client split.

**It does not yet implement authentication, RBAC middleware, invitation/activation, or document/audit/attachment HTTP endpoints.** Those adversarial cases are therefore **Blocked / Not Applicable at the Express layer**. Residual enforcement for identity, IDOR, and audit integrity lives in **Postgres RLS and SECURITY DEFINER RPCs** from Phase 1 (statically reviewed; not re-executed live in this pass).

### Milestone-blocking verdict for **2A**

| Gate | Verdict |
|---|---|
| 2A foundation security (headers, CORS, rate limit, error leakage, body limits, legacy isolation) | **PASS with findings** — non-blocking for 2A close |
| Ready to start 2B (JWT auth) | **PASS** — proceed; address Medium findings in parallel |
| Ready to expose 2C document/audit routes | **BLOCKED** until 2B auth + authz middleware land and legacy stack is removed or quarantined |
| Production expose of current `/api/v1` surface alone | **Conditional PASS** — health/catalog only; fix SEC-P2A-003/004 before broad prod exposure |

**Highest residual risks before 2C:** shipping document routes without JWT verification; misusing `getServiceRoleClient()` for user CRUD (bypasses RLS); accidentally remounting legacy `x-user-id` MySQL routes.

---

## 2. Attack surface inventory (at `e1a6c85`)

### 2.1 Mounted Express endpoints

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | Public | Liveness |
| GET | `/api/v1` | Public | Catalog lists future endpoints |
| GET | `/api/v1/health` | Public | Liveness + `environment` |
| GET | `/api/v1/health/ready` | Public | Uses **service_role** client when configured |
| * | `/api/*` (non-v1) | Public | **308** `API_VERSION_REQUIRED` (legacy not mounted) |
| * | other | Public | Structured 404 |

**Not implemented:** `/api/v1/auth`, `/api/v1/documents`, `/api/v1/audit-logs`, `/api/v1/attachments`.

### 2.2 Middleware pipeline (`backend/src/app.js`)

`trust proxy: 1` → Helmet → CORS allowlist → `express.json/urlencoded` **10mb** → request logger → `/api` `apiLimiter` → health + v1 → legacy 308 → 404 → error handler.

**Absent:** JWT authenticate, `requireRole`, inactive-account gate, `authLimiter` mount, audit middleware.

### 2.3 Dead / hazardous code still on disk (not mounted)

| Path | Risk if remounted |
|---|---|
| `backend/routes/documents.js` | No auth; list/get/update/delete any doc; create trusts `x-user-id` \|\| `1` |
| `backend/routes/users.js` | Unauthenticated full user directory |
| `backend/routes/auditLogs.js` | Unauthenticated audit trail read with filters |
| `backend/middleware/auditLogger.js` | Actor from spoofable `x-user-id`; non-atomic `setImmediate` insert on 2xx only |
| `backend/db.js` | Legacy MySQL pool |

`backend/server.js` correctly delegates only to `src/server.js`. Adversarial test confirms `src/app.js` does not require legacy modules.

### 2.4 Database controls (Phase 1 — static review)

- Actor binding: `log_audit_event` forces `auth.uid()` for authenticated callers; mismatched `p_actor_id` raises forgery exception; anon forbidden.
- `log_audit_event` EXECUTE revoked from `PUBLIC`/`anon`/`authenticated`; granted to `service_role` only (`20261121000002_...`).
- Document RPCs: `auth.uid()`, `is_active_user()`, creator-or-admin mutate; audit in same transaction.
- `prevent_profile_role_self_escalation` blocks non-admin role/status changes.
- `handle_new_auth_user` hardcodes `role='USER'`, `status='ACTIVE'`.
- Audit immutability trigger blocks UPDATE/DELETE on `audit_logs`.

---

## 3. Security findings

### SEC-P2A-001 — No Express JWT verification or session middleware

| | |
|---|---|
| **Severity** | **High** (latent for 2B/2C; **not exploitable** on current mounted routes) |
| **Exploitability** | N/A today; **Critical** the moment protected routes ship without 2B |
| **Affected** | Missing middleware under `backend/src/`; `createUserClient` in `backend/src/config/supabase.js` |
| **Expected** | Bearer JWT verified (signature, exp, aud) via Supabase Auth before any user-scoped work |
| **Observed** | No `authenticate` middleware. `createUserClient(token)` only checks non-empty string and sets `Authorization` header — **no `getUser()` / JWKS / expiry check** |
| **Evidence** | Adversarial test: `createUserClient('not-a-real-jwt.definitely.forged')` succeeds; no auth files under `src/`; unit `supabase.test.js` documents same |
| **Remediation** | Milestone 2B: middleware that extracts Bearer token, calls `supabase.auth.getUser(token)` (or verified JWT), attaches `req.user`, rejects invalid/expired/malformed with 401. Never trust client `sub`/`role` claims alone. Wire `authLimiter` on auth routes. |
| **Milestone-blocking** | **Blocks 2C**. Does **not** block 2A close. |

---

### SEC-P2A-002 — Legacy unauthenticated MySQL API retained in tree

| | |
|---|---|
| **Severity** | **High** (dormant) / **Critical** if mounted |
| **Exploitability** | Low today (308 isolation + not required by `src/app.js`); high if entrypoint regresses |
| **Affected** | `backend/routes/documents.js`, `users.js`, `auditLogs.js`, `middleware/auditLogger.js`, `db.js` |
| **Expected** | Prototype removed or moved behind clearly non-production path; no spoofable actor header pattern |
| **Observed** | Full CRUD documents without auth; `x-user-id \|\| 1` actor; open user list; open audit read; audit logger trusts header |
| **Evidence** | Code review; adversarial tests: all legacy paths return **308**; static assert `src/app.js` does not require them |
| **Remediation** | Delete legacy routes/middleware/db or move to `backend/legacy/` excluded from packaging; add CI grep guard failing if `x-user-id` or `routes/documents` reappear under mounted app |
| **Milestone-blocking** | **Blocks production 2C** until removed or proven unreachable. Not blocking 2A. |

---

### SEC-P2A-003 — Public readiness probe uses service_role client

| | |
|---|---|
| **Severity** | **Medium** |
| **Exploitability** | Low–Medium (unauthenticated DB reachability oracle; privilege use on every probe) |
| **Affected** | `backend/src/routes/health.js` → `getServiceRoleClient()` |
| **Expected** | Readiness uses least privilege (anon key + trivial query, or internal-only network policy) |
| **Observed** | Any caller can hit `/api/v1/health/ready` and `/health/ready`; when credentials exist, service_role selects on `profiles` |
| **Evidence** | Source lines 44–50 of `health.js`; public route table; test mode short-circuits without live DB |
| **Remediation** | Prefer anon client or raw TCP/HTTP check; restrict `/ready` to private network / LB; rate-limit separately; never expand service_role usage on public routes |
| **Milestone-blocking** | **Non-blocking** for 2A; fix before internet-facing prod |

---

### SEC-P2A-004 — Information disclosure on public endpoints

| | |
|---|---|
| **Severity** | **Low** |
| **Exploitability** | Low (recon) |
| **Affected** | `routes/health.js` (`environment`), `routes/index.js` (future endpoint map) |
| **Expected** | Minimal public metadata in production |
| **Observed** | Health returns `environment`, `version`, `uptime`; catalog advertises auth/documents/audit/attachments paths |
| **Evidence** | `GET /api/v1/health` and `GET /api/v1` unit + adversarial tests |
| **Remediation** | Omit `environment` in production; reduce catalog to implemented routes only |
| **Milestone-blocking** | No |

---

### SEC-P2A-005 — `authLimiter` defined but never applied

| | |
|---|---|
| **Severity** | **Low** (latent Medium when auth ships) |
| **Exploitability** | N/A until `/auth` exists |
| **Affected** | `backend/src/middleware/rateLimiter.js`; `app.js` only mounts `apiLimiter` |
| **Expected** | Stricter limiter on login/invite/password endpoints |
| **Observed** | `authLimiter` (20/15min) exported, unused |
| **Evidence** | Adversarial static test on `app.js`; code review |
| **Remediation** | Mount on 2B auth and invite routes; consider per-IP + per-account limits |
| **Milestone-blocking** | **Blocks 2B sign-off** if auth ships without it. Not 2A. |

---

### SEC-P2A-006 — Client-controlled `X-Request-Id` accepted without validation

| | |
|---|---|
| **Severity** | **Low** |
| **Exploitability** | Low (log injection / correlation confusion) |
| **Affected** | `backend/src/middleware/requestLogger.js` |
| **Expected** | Validate length/charset or always generate server-side IDs; treat client value as optional secondary |
| **Observed** | Any non-empty string trimmed and trusted as `req.id` and response header |
| **Evidence** | `requestLogger.test.js` preserves client ID; source lines 14–17 |
| **Remediation** | Allowlist `^[A-Za-z0-9._-]{1,128}$` or UUID-only; otherwise `randomUUID()` |
| **Milestone-blocking** | No |

---

### SEC-P2A-007 — Real Supabase project ref in `.env.example`

| | |
|---|---|
| **Severity** | **Low** (hygiene) |
| **Exploitability** | Low |
| **Affected** | `backend/.env.example` (`uaelvqspfadmivpsmgca`), completion docs |
| **Expected** | Fully fictional placeholders |
| **Observed** | Real project host + JWT-shaped truncated placeholders |
| **Evidence** | File review (keys truncated with `...` — not full secrets) |
| **Remediation** | Replace with `https://your-project.supabase.co` and `your-anon-key` / `your-service-role-key` |
| **Milestone-blocking** | No |

---

### SEC-P2A-008 — Signup path sets profiles to ACTIVE USER immediately

| | |
|---|---|
| **Severity** | **Medium** (product/threat-model dependent) |
| **Exploitability** | Depends on Supabase Auth settings outside this repo |
| **Affected** | `handle_new_auth_user` in `supabase/migrations/20261121000001_security_performance_hardening.sql` |
| **Expected** | Invite-only / pending activation if threat model requires admin invitation |
| **Observed** | Trigger inserts `role='USER'`, `status='ACTIVE'`; no Express invite/activation API in 2A |
| **Evidence** | Migration lines 82–99; no invitation routes in `src/` |
| **Remediation** | If invite-only: default `PENDING`/`INVITED`, admin invite via service_role, activation endpoint in 2B; lock down Supabase Auth signup |
| **Milestone-blocking** | **Clarify threat model before 2B**. Not 2A code blocker. |

---

### SEC-P2A-009 — 10mb JSON body limit + trust proxy configuration

| | |
|---|---|
| **Severity** | **Low** |
| **Exploitability** | Low–Medium DoS if rate limit bypassed via IP spoofing behind misconfigured proxy |
| **Affected** | `app.js` (`express.json` 10mb; `trust proxy: 1`) |
| **Expected** | Body limits aligned to real payloads; proxy hop count matches deployment |
| **Observed** | 10mb global JSON; single proxy trust; global 100 req/15min on `/api` |
| **Evidence** | Adversarial oversized body test; code review |
| **Remediation** | Lower default (e.g. 1mb) except multipart upload routes; document required proxy hops; monitor `X-Forwarded-For` |
| **Milestone-blocking** | No |

---

### SEC-P2A-011 — `PayloadTooLargeError` not mapped to clean 413

| | |
|---|---|
| **Severity** | **Low** |
| **Exploitability** | Low (error shape / non-prod detail leak) |
| **Affected** | `backend/src/middleware/errorHandler.js` vs `express.json({ limit: '10mb' })` |
| **Expected** | Oversized body → **413** with stable `PAYLOAD_TOO_LARGE` code; no stack in any environment |
| **Observed** | body-parser throws `PayloadTooLargeError`; handler treats it as unhandled → **500** `INTERNAL_SERVER_ERROR`. In non-production, message/stack included in `details`. Body is still rejected (limit works). |
| **Evidence** | Adversarial oversized POST; console shows `request entity too large` unhandled path |
| **Remediation** | Detect `err.type === 'entity.too.large'` / status 413 and return operational AppError 413 without stack |
| **Milestone-blocking** | No |

---

### SEC-P2A-010 — Positive controls confirmed (informational)

| Control | Status |
|---|---|
| Helmet CSP / HSTS / frame deny / nosniff / hide Powered-By | Pass |
| CORS deny non-allowlisted Origin | Pass |
| Production env requires Supabase URL + anon + service_role | Pass |
| Production 500 responses mask stack and internal messages | Pass |
| Logger redacts token/authorization/service_role_key/Bearer | Pass |
| Malformed JSON → 400 `MALFORMED_JSON` without stack | Pass |
| Legacy `/api/*` → 308 (not accidentally serving MySQL routes) | Pass |
| `validate` Zod middleware available (not yet wired to domain routes) | Pass (foundation) |
| No string-concat SQL in `backend/src/` | Pass |
| Service role key not exported from supabase module API | Pass |

---

## 4. Required adversarial test cases — results

Legend: **Pass** / **Fail** / **Blocked** (no surface yet) / **N/A** / **Pass (static)**  

| # | Test case | Result | Environment | Notes |
|---|---|---|---|---|
| 1 | USER reads another user's restricted document | **Blocked** | N/A | No documents API (2C). DB RLS exists (static Pass). |
| 2 | USER updates/deletes another user's document | **Blocked** | N/A | RPC enforces creator-or-admin (static). |
| 3 | USER assigns ADMIN/AUDITOR to self | **Blocked** | N/A | No profile API; DB trigger blocks non-admin (static Pass). |
| 4 | AUDITOR prohibited write | **Blocked** | N/A | No write API for auditor path in Express. |
| 5 | Unauthenticated caller on protected endpoint | **Pass** | Mock/Express | Future paths → **404**; not 200 with data. |
| 6 | Forged actor ID | **Pass (isolation)** / **Blocked (API)** | Mock + static | Headers ignored on public routes; DB `log_audit_event` rejects mismatch (static). |
| 7 | Forged role / account status | **Pass (isolation)** / **Blocked (API)** | Mock + static | No elevation surface; trigger hardens DB. |
| 8 | Expired / invalid JWT | **Blocked** (auth N/A) | Mock | Factory accepts any non-empty string — **documented gap SEC-P2A-001**. |
| 9 | Access another user's private attachment | **Blocked** | N/A | No attachments API; storage policies in Phase 1 (static). |
| 10 | Failed DB mutation must not leave audit row | **Blocked** (API) / **Pass (static RPC)** | Static SQL | Doc RPCs log inside same transaction. |
| 11 | Successful mutation must persist matching audit | **Blocked** (API) / **Pass (static RPC)** | Static SQL | `create/update/delete_document_with_audit` call `log_audit_event`. |
| 12 | Malformed / oversized requests | **Pass** | Mock/Express | Malformed JSON 400; oversized rejected/not processed as OK. |
| 13 | Legacy IDOR via `/api/documents` | **Pass** (not mounted) | Mock/Express | 308 only. |
| 14 | CORS / security headers / rate limit unit behavior | **Pass** | Mock/Express | Existing unit + adversarial suite. |
| 15 | Service role key not in HTTP responses | **Pass** | Mock/Express | Health/ready/error bodies clean. |
| 16 | SQL injection via Express src | **Pass** | Static | No concat SQL in `src/`. |
| 17 | Invitation / activation abuse | **Blocked** / **N/A** | N/A | No invite API in 2A. |
| 18 | Inactive-account access | **Blocked** | N/A | RPC `is_active_user()` (static); no Express gate yet. |

### Mocks vs live Supabase

| Layer | How tested |
|---|---|
| Express 2A middleware & routes | **In-process Supertest** (real app, no network DB) |
| Supabase JS clients | **Local factory** with test placeholder keys — **not** live project |
| RLS / RPC anti-spoof / audit atomicity | **Static migration review only** — **not** executed against `uaelvqspfadmivpsmgca` in this review |
| Storage attachment policies | **Static** |

---

## 5. Detailed reproduction notes (executed)

### 5.1 Unauthenticated protected paths

```text
GET /api/v1/documents → 404 NOT_FOUND
POST /api/v1/documents {"title":"x"} → 404 NOT_FOUND
GET /api/v1/audit-logs → 404 NOT_FOUND
GET /api/documents + x-user-id: 999 → 308 API_VERSION_REQUIRED
```

### 5.2 Forged identity headers

```text
GET /api/v1
  x-user-id: 1
  x-user-role: ADMIN
  Authorization: Bearer forged.jwt.token
→ 200 catalog; body does not reflect ADMIN or forged actor
```

### 5.3 Invalid JWT factory behavior (gap)

```js
createUserClient('not-a-real-jwt.definitely.forged') // does NOT throw
createUserClient('') // throws — only empty check
```

### 5.4 Malformed JSON

```text
POST /api/v1  Content-Type: application/json  body={"title":
→ 400 MALFORMED_JSON, no stack in body
```

### 5.5 CORS deny

```text
GET /api/v1/health Origin: https://evil.example → 403 FORBIDDEN
```

### 5.6 Baseline unit suite

```bash
cd backend
set NODE_ENV=test
npm test
# 10 suites, 37 tests passed (pre-adversarial)
# After adversarial suite: see §7
```

**Note:** Shell `NODE_ENV=production` without Supabase keys causes `env.js` to `process.exit(1)` on load — tests **must** run with `NODE_ENV=test` (or provide keys). Recommend setting `process.env.NODE_ENV = 'test'` in `jest.config.js` `setupFiles` to prevent CI footguns (non-security finding / quality).

---

## 6. DB-layer residual notes (static, carry into 2C testing)

1. **Actor spoofing:** Authenticated `p_actor_id ≠ auth.uid()` → exception; service_role may set actor (backend must not forward client actor blindly when using service role).
2. **Direct audit insert:** `log_audit_event` not executable by `authenticated`/`anon` after Phase 1.2.
3. **Self-escalation:** Profile role/status changes require `is_admin()`.
4. **Inactive users:** Mutation RPCs call `is_active_user()`.
5. **IDOR:** USER document read limited by RLS (own + PUBLISHED); mutate own or admin.
6. **Audit immutability:** Trigger blocks update/delete.
7. **Gap:** Failed **auth** attempts and pure **reads** are not audited at RPC layer — product decision for 2B/2C.
8. **Gap:** `create_document_with_audit` accepts client `p_status` including `PUBLISHED` at create time — business-rule risk for 2C.

---

## 7. Adversarial test suite added on review branch

| Artifact | Path |
|---|---|
| Adversarial Jest suite | `backend/tests/security/phase2a_adversarial.test.js` |
| This report | `docs/phase-2/COMMANDCODE_PHASE2A_SECURITY_REVIEW.md` |

Run:

```bash
cd backend
set NODE_ENV=test
npx jest tests/security/phase2a_adversarial.test.js --runInBand
# or full: npm test
```

These tests intentionally **do not** call the live Supabase project and **do not** mutate production data.

---

## 8. Remediation priority checklist

| Priority | ID | Action | Owner suggestion |
|---|---|---|---|
| P0 before 2C | SEC-P2A-001 | JWT verify middleware + reject invalid/expired | 2B implementer |
| P0 before 2C | SEC-P2A-002 | Delete or quarantine legacy MySQL routes | 2A/2B |
| P1 before prod public | SEC-P2A-003 | Least-privilege or private `/ready` | 2A follow-up |
| P1 with 2B | SEC-P2A-005 | Mount `authLimiter` | 2B |
| P1 with 2B | SEC-P2A-008 | Invite/activation threat model + status defaults | Product + 2B |
| P2 | SEC-P2A-004, 006, 007, 009 | Hygiene / disclosure / body limits / request-id | Anytime |
| P0 ongoing | — | Never use service_role for user-scoped CRUD | All milestones |
| P0 for 2C QA | — | Live RLS/RPC integration tests (forgery, IDOR, inactive, audit atomicity) | Command Code + implementer |

---

## 9. Milestone sign-off

| Milestone | Security sign-off |
|---|---|
| **2A Backend foundation** | **APPROVED WITH FINDINGS** — non-blocking Medium/Low items tracked above; High items are latent/dormant |
| **2B Auth** | **NOT STARTED** — required before any protected data API |
| **2C Documents / audit / attachments HTTP** | **BLOCKED** pending 2B + legacy removal + live adversarial matrix re-run against isolated Supabase |

**Declaration:** This review did not modify `feature/phase-2-backend`. Findings and tests are committed only on `review/phase-2-commandcode`, referencing implementation commit **`e1a6c85e73e7b24c08eb6df2958eb96fdc81e215`**.

---

## 10. Finding ID index

| ID | Severity | Blocking? |
|---|---|---|
| SEC-P2A-001 | High (latent) | Blocks 2C |
| SEC-P2A-002 | High (dormant) | Blocks prod 2C |
| SEC-P2A-003 | Medium | Pre-prod public |
| SEC-P2A-004 | Low | No |
| SEC-P2A-005 | Low / latent Medium | Blocks 2B sign-off if unfixed |
| SEC-P2A-006 | Low | No |
| SEC-P2A-007 | Low | No |
| SEC-P2A-008 | Medium | Threat-model before 2B |
| SEC-P2A-009 | Low | No |
| SEC-P2A-010 | Info (passes) | N/A |
| SEC-P2A-011 | Low | No |
