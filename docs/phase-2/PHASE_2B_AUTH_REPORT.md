# Phase 2B Authentication & Authorization Architecture

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Implementation Branch:** `feature/phase-2-backend`

---

## 1. Authentication Architecture & Token Verification

Supabase Auth serves as the single source of truth for user identity.
The Express backend enforces token verification and context scoping via [`backend/src/middleware/auth.js`](file:///E:/wrkspc/Audit-logger/backend/src/middleware/auth.js):

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Express as Express (requireAuth)
    participant SupabaseAuth as Supabase Auth (getUser)
    participant Postgres as Postgres (profiles table)
    participant Route as Express Route Handler

    Client->>Express: Request + Authorization: Bearer <JWT>
    Express->>Express: Validate Bearer header format
    Express->>SupabaseAuth: anonClient.auth.getUser(token)
    alt Invalid / Expired / Forged JWT
        SupabaseAuth-->>Express: AuthError
        Express-->>Client: 401 UNAUTHORIZED (INVALID_TOKEN)
    else Valid JWT
        SupabaseAuth-->>Express: authUser { id, email }
        Express->>Postgres: Fetch profile by authUser.id
        Postgres-->>Express: profile { role, status, display_name }
        Express->>Express: Construct req.user & req.supabase (with Bearer token)
        Express->>Route: next() with verified context
    end
```

### Context Isolation Guarantee:
* `req.user`: Contains verified `{ id, email, displayName, role, status }` resolved authoritatively from the PostgreSQL database.
* `req.token`: Stores the raw verified JWT.
* `req.supabase`: A user-scoped Supabase client instantiated via `createUserClient(token)`. When invoking document mutation RPCs or queries, this client transmits `Authorization: Bearer <token>`, ensuring PostgreSQL `auth.uid()` evaluates to the real caller. The administrative `service_role` client is never passed to user document operations.

---

## 2. Role-Based Access Control (RBAC) Permission Matrix

| Role | Description | Allowed Operations | Prohibited Operations |
|---|---|---|---|
| **ADMIN** | System Administrator | - Invite users (`POST /api/v1/auth/invite`)<br>- Suspend/Reactivate users<br>- View all documents & audit trails<br>- Create/Update/Delete own documents | - Delete audit logs (enforced immutable by Postgres trigger)<br>- Self-suspend account |
| **AUDITOR** | Compliance Auditor | - Read-only inspection of audit logs & document versions<br>- Verify compliance reports<br>- Read published & own documents | - Mutate/Delete documents (enforced by RLS & document RPCs)<br>- Invite/Suspend users<br>- Write audit events |
| **USER** | Standard Application User | - Read own documents & PUBLISHED documents<br>- Create documents via transactional RPC<br>- Update/Delete own documents via transactional RPC<br>- Activate own invited account | - Access AUDITOR or ADMIN endpoints<br>- Modify other users' documents<br>- Self-assign roles or change account status |

---

## 3. Account Lifecycle & Invitation Onboarding

The system strictly enforces an administrator-invitation-only policy:

```
[ ADMIN DISPATCHES INVITATION ]
                │
                ▼
         status: 'INVITED' ────(Attempt protected API)────► 403 ACCOUNT_NOT_ACTIVATED
                │
                ▼ (User sets password & calls /api/v1/auth/activate)
         status: 'ACTIVE'  ────(Normal API access granted according to role)
                │
                ▼ (Admin suspends user via /api/v1/auth/suspend)
        status: 'SUSPENDED' ───(All protected endpoints)───► 403 ACCOUNT_SUSPENDED
```

### Lifecycle Rules:
1. **Self-Registration Disabled:** Open signups are blocked. Users can only be created via administrator invitation (`POST /api/v1/auth/invite`).
2. **Pending Activation (`INVITED`):** Newly invited users receive status `'INVITED'`. While in this state, calling protected application endpoints returns HTTP `403 FORBIDDEN` with code `ACCOUNT_NOT_ACTIVATED`.
3. **Activation (`POST /api/v1/auth/activate`):** Authenticated invited users transition their account to `'ACTIVE'`.
4. **Suspension (`POST /api/v1/auth/suspend`):** Administrators can suspend user accounts. Suspended accounts immediately receive HTTP `403 FORBIDDEN` with code `ACCOUNT_SUSPENDED` across all endpoints.
5. **No Self-Activation for Suspended Accounts:** Suspended users attempting `/api/v1/auth/activate` are rejected with HTTP 400.
6. **No Self-Suspension:** Administrators cannot suspend their own account.

---

## 4. Endpoints Implemented in Milestone 2B

| Endpoint | Method | Required Role | Required Status | Description |
|---|---|---|---|---|
| `/api/v1/auth/me` | GET | Any | `ACTIVE` | Retrieves current verified user profile & role |
| `/api/v1/auth/invite` | POST | `ADMIN` | `ACTIVE` | Dispatches invitation; creates profile in `INVITED` status |
| `/api/v1/auth/activate` | POST | Any | `INVITED` | Activates an invited user account |
| `/api/v1/auth/suspend` | POST | `ADMIN` | `ACTIVE` | Suspends a user account (blocks self-suspension) |
| `/api/v1/auth/reactivate` | POST | `ADMIN` | `ACTIVE` | Reactivates a suspended user account |

All `/api/v1/auth/*` endpoints are rate-limited via `authLimiter` (`max: 20` requests per 15 minutes).
