# Phase 2B Implementation Report — Authentication & Account Lifecycle

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Implementation Branch:** `feature/phase-2-backend`  
**Base Commit:** `78b8a0dceeb1bfefe78442ba304adfc48430ec0d`  
**Node Engine:** v24.12.0 / npm 11.6.2  
**Target Database:** PostgreSQL 17 via Supabase (`uaelvqspfadmivpsmgca`)  

---

## 1. Architecture Overview & Identity Flow

The Audit Logger backend relies on Supabase Auth as the identity provider while enforcing role-based authorization, account status gating, and audit logging in Express and PostgreSQL.

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Express as Express (requireAuth)
    participant UserClient as User-Scoped Supabase Client
    participant SupabaseAuth as Supabase Auth (getUser)
    participant Postgres as Postgres (profiles table under RLS)
    participant AuditRPC as Postgres (log_audit_event RPC)
    participant Route as Route Handler

    Client->>Express: HTTP Request + Authorization: Bearer <JWT>
    Express->>Express: Validate Bearer header format
    Express->>SupabaseAuth: anonClient.auth.getUser(token)
    alt Invalid / Expired / Forged JWT
        SupabaseAuth-->>Express: AuthError
        Express-->>Client: 401 UNAUTHORIZED (INVALID_TOKEN)
    else Valid JWT
        SupabaseAuth-->>Express: authUser { id, email, confirmed_at, invited_at }
        Express->>UserClient: createUserClient(token)
        Express->>Postgres: userClient.from('profiles').select().eq('id', authUser.id)
        Note over Express,Postgres: Resolved via RLS policy profiles_select_policy (no service_role)
        Postgres-->>Express: profile { role, status, display_name }
        Express->>Express: Bind req.user { id, email, role, status, confirmedAt, invitedAt }
        Express->>Express: Bind req.supabase = userClient (caller context)
        Express->>Route: next()
        Route->>AuditRPC: log_audit_event() for lifecycle changes
        Route-->>Client: HTTP Response
    end
```

### Core Design Principles:
1. **Zero Client Trust for Authorization:**  
   Roles and statuses are never accepted from client JWT claims, client request bodies, or Auth `raw_user_meta_data`. All authorization decisions evaluate the authoritative `public.profiles` database record.
2. **Context Scoping & Least Privilege (Finding F):**  
   `requireAuth` resolves the caller's profile using a user-scoped Supabase client (`createUserClient(token)`), not the administrative `service_role` client. PostgreSQL Row Level Security policy `profiles_select_policy` explicitly permits `id = auth.uid()` to select their own profile.
3. **Atomic Account Lifecycle (Finding A):**  
   Account state transitions (`INVITED -> ACTIVE`, `ACTIVE -> SUSPENDED`, `SUSPENDED -> ACTIVE`) use atomic conditional SQL updates with race condition detection.
4. **Lifecycle Audit Persistence (Finding G):**  
   Every state change (`INVITE`, `ACTIVATE`, `SUSPEND`, `REACTIVATE`) logs an immutable audit event via the `public.log_audit_event()` RPC.

---

## 2. API Endpoints & Request/Response Contracts

All authentication and lifecycle endpoints are mounted under `/api/v1/auth` and rate-limited via `authLimiter` (`max: 20` requests per 15-minute window per IP).

### 2.1 GET `/api/v1/auth/me`
* **Purpose:** Returns the verified user context and profile.
* **Authentication:** Required (`requireAuth`).
* **Status Gating:** `requireActiveUser` (`status = 'ACTIVE'`).
* **Request:** No body. Requires `Authorization: Bearer <token>`.
* **Response (200 OK):**
  ```json
  {
    "status": "success",
    "data": {
      "user": {
        "id": "12345678-1234-1234-1234-123456789012",
        "email": "user@example.com",
        "displayName": "User",
        "role": "USER",
        "status": "ACTIVE",
        "confirmedAt": "2026-11-21T06:00:00.000Z",
        "invitedAt": "2026-11-21T05:00:00.000Z"
      }
    }
  }
  ```
* **Error Responses:**
  * `401 UNAUTHORIZED`: Missing, malformed, or invalid Bearer token.
  * `403 ACCOUNT_NOT_ACTIVATED`: Account is in `INVITED` status.
  * `403 ACCOUNT_SUSPENDED`: Account is in `SUSPENDED` status.
  * `403 ACCOUNT_DEACTIVATED`: Account is in `DEACTIVATED` status.

---

### 2.2 POST `/api/v1/auth/invite`
* **Purpose:** Administrator-only onboarding endpoint. Dispatches an invitation via Supabase Auth Admin API and provisions profile.
* **Authentication:** Required (`requireAuth`).
* **Authorization:** `requireAdmin` (`role = 'ADMIN'`).
* **Request Schema (Zod):**
  ```json
  {
    "email": "auditor@example.com",
    "role": "AUDITOR",
    "displayName": "Internal Auditor"
  }
  ```
  * `email`: Valid email address (mandatory, trimmed, lowercased).
  * `role`: Optional enum: `['USER', 'AUDITOR']`. **Defaults to `'USER'`. Attempting to invite `'ADMIN'` returns HTTP 422 (SEC-P2B-002).**
  * `displayName`: Optional string, max 100 characters.
* **Response (201 Created):**
  ```json
  {
    "status": "success",
    "message": "Invitation dispatched successfully.",
    "data": {
      "user": {
        "id": "98765432-9876-9876-9876-987654321098",
        "email": "auditor@example.com",
        "displayName": "Internal Auditor",
        "role": "AUDITOR",
        "status": "INVITED"
      }
    }
  }
  ```
* **Reconciliation & Idempotency (Finding D):**
  * If the profile already exists in `INVITED` status, re-invites without failing or creating duplicates.
  * If the profile exists in `ACTIVE`, `SUSPENDED`, or `DEACTIVATED` status, returns HTTP `409 CONFLICT`.
* **Metadata Sanitization (Finding J):**
  * Does NOT send `role` in Auth `data: { full_name }`, preventing role pollution in `raw_user_meta_data`.

---

### 2.3 POST `/api/v1/auth/activate`
* **Purpose:** Transitions the authenticated invited caller from `INVITED` to `ACTIVE`.
* **Authentication:** Required (`requireAuth`).
* **Caller Binding & Isolation (SEC-P2B-003):**
  * Operates strictly on `req.user.id`. Any client body parameter targeting other user IDs is completely ignored.
* **Prerequisites:**
  1. `req.user.confirmedAt` must be non-null (email must be verified in Supabase Auth).
  2. Profile must be in `INVITED` status.
* **Concurrency Protection (Finding A):**
  * Executes atomic conditional update: `.update({ status: 'ACTIVE' }).eq('id', callerId).eq('status', 'INVITED')`.
  * If 0 rows are affected (e.g., administrator suspended the user concurrently), queries current status and returns specific HTTP 400 rejection message.
* **Response (200 OK):**
  ```json
  {
    "status": "success",
    "message": "Account activated successfully.",
    "data": {
      "user": {
        "id": "12345678-1234-1234-1234-123456789012",
        "email": "user@example.com",
        "role": "USER",
        "status": "ACTIVE"
      }
    }
  }
  ```
* **Idempotency:** If the account is already `ACTIVE`, returns HTTP 200 with message `"Account is already active."` without altering data.

---

### 2.4 POST `/api/v1/auth/suspend`
* **Purpose:** Administrator-only suspension of an active or invited account.
* **Authentication:** Required (`requireAuth`).
* **Authorization:** `requireAdmin` (`role = 'ADMIN'`).
* **Request Schema (Zod):**
  ```json
  {
    "userId": "12345678-1234-1234-1234-123456789012",
    "reason": "Security incident investigation"
  }
  ```
* **Safety Guards:**
  * Self-suspension is strictly blocked (`req.user.id !== userId`). Returns HTTP `400 BAD_REQUEST`.
  * Target profile must exist; returns HTTP `404 NOT_FOUND` if absent.
* **Response (200 OK):**
  ```json
  {
    "status": "success",
    "message": "User account suspended.",
    "data": {
      "user": {
        "id": "12345678-1234-1234-1234-123456789012",
        "status": "SUSPENDED"
      }
    }
  }
  ```

---

### 2.5 POST `/api/v1/auth/reactivate`
* **Purpose:** Administrator-only reactivation of a suspended account.
* **Authentication:** Required (`requireAuth`).
* **Authorization:** `requireAdmin` (`role = 'ADMIN'`).
* **Strict State Machine (Finding E):**
  * Allowed transition: **strictly `SUSPENDED -> ACTIVE`**.
  * Rejection rules:
    * Target is `ACTIVE` -> HTTP `400 BAD_REQUEST` (`Account is already active.`)
    * Target is `INVITED` -> HTTP `400 BAD_REQUEST` (`Cannot reactivate an account in INVITED status. User must complete activation.`)
    * Target is `DEACTIVATED` -> HTTP `400 BAD_REQUEST` (`Deactivated accounts cannot be reactivated via this endpoint.`)
* **Response (200 OK):**
  ```json
  {
    "status": "success",
    "message": "User account reactivated.",
    "data": {
      "user": {
        "id": "12345678-1234-1234-1234-123456789012",
        "status": "ACTIVE"
      }
    }
  }
  ```

---

## 3. Account Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> INVITED : POST /api/v1/auth/invite (Admin)
    
    INVITED --> ACTIVE : POST /api/v1/auth/activate (User, confirmed email)
    INVITED --> SUSPENDED : POST /api/v1/auth/suspend (Admin)
    
    ACTIVE --> SUSPENDED : POST /api/v1/auth/suspend (Admin)
    SUSPENDED --> ACTIVE : POST /api/v1/auth/reactivate (Admin only)
    
    ACTIVE --> DEACTIVATED : Offboarding / Admin ceremony
    SUSPENDED --> DEACTIVATED : Offboarding / Admin ceremony
    
    note right of INVITED
      Protected API access: BLOCKED (403)
      Reactivation endpoint: REJECTED (400)
    end note
    
    note right of SUSPENDED
      Protected API access: BLOCKED (403)
      Self-activation: REJECTED (400)
    end note
```

---

## 4. Integration Points & Security Controls

1. **PostgreSQL RLS Integration:**  
   Standard profile inspection executes under `profiles_select_policy` (`USING (public.is_auditor() OR id = auth.uid())`). Because `req.supabase` transmits the caller's JWT, `auth.uid()` is evaluated natively by PostgreSQL.
2. **Database Escalation Prevention (`trg_prevent_profile_role_self_escalation`):**  
   Attached BEFORE UPDATE on `public.profiles`. Prevents any non-service-role update from modifying the `role` column.
3. **Audit Event Integration (`public.log_audit_event`):**  
   Whenever an administrative or lifecycle mutation succeeds, the route calls `serviceRoleClient.rpc('log_audit_event', ...)` recording:
   * `action`: `'INVITE'`, `'ACTIVATE'`, `'SUSPEND'`, `'REACTIVATE'`
   * `target_type`: `'profile'`
   * `target_id`: Affected user ID
   * `actor_id`: Caller user ID
   * `metadata`: Operational details (e.g. assigned role, reason, caller IP)
