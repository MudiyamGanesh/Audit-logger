# Audit Logger Phase 2A Architecture Review

**Review branch:** `review/phase-2-codex`  
**Implementation branch reviewed:** `feature/phase-2-backend`  
**Exact implementation commit:** `e1a6c85e73e7b24c08eb6df2958eb96fdc81e215`  
**Milestone:** 2A — Backend Foundation  
**Review scope:** This report reviews the stable Phase 2A commit only. No later Phase 2 implementation commits were present in the checkout.

## Executive assessment

The commit introduces a useful modular Express foundation: environment parsing, middleware modules, versioned routing, standardized errors, and an isolated app factory. It also adds a Supabase client factory that forwards the end-user bearer token as the PostgREST `Authorization` header. This is the correct mechanism for preserving JWT claims and `auth.uid()` in Supabase operations when the bearer token has first been verified.

However, Phase 2A does not yet implement JWT verification, authenticated route middleware, role resolution, document or audit-log routes, or any RPC calls. The completion report describes those as future consumer behavior, not code in this commit. As a backend security milestone, acceptance should be conditional on making the JWT verification boundary concrete before document operations are added. The readiness probe is the only database call introduced and uses a service-role client for a read-only connectivity check; no normal document operation in this commit uses a service-role path.

## Findings

### F-01 — No verified JWT-to-caller context middleware exists

- **Severity:** High
- **Location:** `backend/src/config/supabase.js:27-56`; `backend/src/app.js:42-43`; `backend/src/routes/index.js:10-13`
- **Technical explanation:** `createUserClient(token)` accepts any non-empty string and places it in an `Authorization` header. This preserves a JWT context, but does not verify that the token is a valid Supabase access token, is unexpired, or belongs to the configured project. There is no authentication middleware in the mounted API router that validates the bearer token before attaching it to a request context. No document mutation route exists yet, so this commit does not currently expose a document operation that can be exploited through this omission. The gap becomes security-critical if a later route passes a caller-provided token into this factory without verification.
- **Reproducible scenario:** Call `createUserClient('not-a-jwt')`; client creation succeeds and a subsequent query/RPC would send that value as the bearer credential. Supabase should reject the token at the database API, but application authentication has not established caller identity or returned a controlled 401 before the database call.
- **Recommended correction:** Add bearer extraction and Supabase JWT verification (for example, call Supabase Auth `getUser(token)` or validate the JWT against the project's trusted signing configuration). Attach the verified user ID and original access token to a request-scoped auth context. Require that middleware on all protected routes, and have database/RPC code obtain its user client only from that verified context.
- **Blocks milestone acceptance:** **Yes for authenticated Phase 2 API acceptance; conditional for the narrower foundation-only 2A scope.** No exploit is confirmed in currently mounted document functionality because that functionality is absent.

### F-02 — Production error responses can expose operational `AppError` details

- **Severity:** Medium
- **Location:** `backend/src/middleware/errorHandler.js:36-40, 69-75`
- **Technical explanation:** The production suppression check is only in the unknown-error branch. Any `AppError` with status 500 bypasses it, and its message and `details` are serialized to the client. The `InternalServerError` type accepts an arbitrary message and details, so a future handler can unintentionally expose database messages, identifiers, or other internal data while still using the standardized error classes.
- **Reproducible scenario:** In production, pass `new InternalServerError('database host db.internal failed', { query: '...' })` to `errorHandler`; the response includes that message and details.
- **Recommended correction:** For every 5xx response in production, use a generic public message and omit details, regardless of error subclass. Keep the full error and stack in sanitized server logs with the request ID.
- **Blocks milestone acceptance:** **No** for 2A foundation; **yes** before production routes begin returning internal errors through this handler.

### F-03 — `/api/v1` advertises routes that are not mounted

- **Severity:** Low
- **Location:** `backend/src/routes/index.js:20-27`
- **Technical explanation:** The discovery response lists `/api/v1/auth`, `/documents`, `/audit-logs`, and `/attachments`, while the router mounts only `/health`. Clients discover endpoints that return 404, creating a false API contract. The completion report lists only health and discovery endpoints as implemented, which is accurate; the route catalog is not.
- **Reproducible scenario:** `GET /api/v1` returns `/api/v1/documents`; `GET /api/v1/documents` reaches the not-found handler because no such router is mounted.
- **Recommended correction:** Advertise only mounted endpoints until their route modules exist, or generate the discovery response from the mounted route set.
- **Blocks milestone acceptance:** **No.**

### F-04 — Legacy paths return status 308 without a redirect target

- **Severity:** Low
- **Location:** `backend/src/app.js:45-55`
- **Technical explanation:** The middleware returns `308 Permanent Redirect` with a JSON body but does not set a `Location` header. HTTP clients that treat 308 as a redirect have no target to follow, and the response is effectively a version error using a redirect status. This also conflicts with the code comment calling the response a “redirect / notice.”
- **Reproducible scenario:** `GET /api/documents` receives status 308 and JSON; inspect response headers and no `Location: /api/v1/documents` is supplied.
- **Recommended correction:** Either return a documented 4xx version-required response (for example 400 or 404) with the target in the JSON body, or issue a true 308 with a safe, correctly constructed `Location` header. Avoid redirecting mutation methods unless preserving method and body is intended.
- **Blocks milestone acceptance:** **No.**

### F-05 — Request logs trust the client-supplied forwarding header

- **Severity:** Low
- **Location:** `backend/src/middleware/requestLogger.js:22-25`; `backend/src/app.js:20-21`
- **Technical explanation:** Express is configured to trust one proxy hop, but the logger independently selects the leftmost `X-Forwarded-For` value directly from the raw request header. A caller able to reach the app can supply that header and make the logged `clientIp` arbitrary. This undermines log attribution and can mislead incident review. It does not bypass authorization by itself.
- **Reproducible scenario:** Send a request with `X-Forwarded-For: 203.0.113.99` directly to the service; the access log uses that value even if the socket peer is the actual client.
- **Recommended correction:** Use Express's computed `req.ip` (after setting a deployment-specific trusted proxy configuration) or explicitly parse only the trusted proxy chain. Do not infer trusted client identity from an unvalidated raw header.
- **Blocks milestone acceptance:** **No.**

## Supabase and database review

The repository contains six migrations (`20261120000001` through `20261121000002`) defining 13 RLS-protected tables. The Phase 2A code adds no migration and makes no changes to RLS policies or database grants. The review checked the existing schema and security model as context:

- `profiles`, `legacy_user_mapping`, `documents`, `document_versions`, `document_attachments`, `audit_logs`, `user_activity_features`, `anomaly_detections`, `incidents`, `incident_evidence`, `investigation_runs`, `incident_reports`, and `incident_status_history` are created in the initial schema.
- The RLS migration defines caller and role-based policies; the hardening migration uses trusted database role helpers, caller-bound document mutation RPCs, and `auth.uid()`.
- The hardened `create_document_with_audit`, `update_document_with_audit`, and `delete_document_with_audit` functions are `SECURITY DEFINER` functions granted to `authenticated`. Their implementation derives the actor from `auth.uid()`, writes version/audit data in the database transaction, and soft-deletes by setting deletion metadata.
- `createUserClient()` forwards the user's JWT to Supabase, so a call made through that client can preserve `auth.uid()`. The current commit does not call any of these mutation RPCs, nor demonstrate the actual token verification / forwarding chain in a route.
- `getServiceRoleClient()` is used by `/health/ready` for a `profiles` connectivity query. It is not used for normal document access or mutation in this commit. No recommendation is made to remove any existing protected function or permission; the reviewed code contains no migration proposing that change.

The legacy MySQL routes and `backend/db.js` remain in the repository from Phase 1, but the new `src/app.js` does not mount those routers. Their presence is migration debt; they are not active in the new Phase 2 API path covered by this commit.

## Architecture assessment

**Positive:** The app and listening server are separated, enabling isolated route tests; middleware responsibilities are separated into focused modules; configuration is parsed centrally; the logger has key-based redaction; and the new entry point centralizes error handling. The service-role client is distinct from the per-user client, which is a sound boundary.

**Concern:** The architecture currently stops before the critical identity boundary. The exported user-client factory is documented as taking a verified JWT, but the code cannot enforce that invariant. Authentication, trusted role lookup, route authorization, service-layer boundaries, and database adapters remain to be implemented. The phase report's architectural assertions about caller-context RPC execution should be treated as design intent until a route-level integration path proves it.

## API contract assessment

API versioning is consistently mounted under `/api/v1`, but only health and discovery routes exist. The root catalog overstates the implemented surface (F-03), and the legacy status is not a functional redirect (F-04). No document, audit-log, attachment, or auth contract can be assessed in this milestone. Payload schemas, pagination conventions, idempotency, and resource-level authorization are consequently unresolved.

## Test coverage assessment

The commit adds 10 Jest unit suites, listed as 37 tests in its completion report. Tests cover configuration, error types/handler, logger, security middleware, request logger, rate limiting, validation, health, and Supabase client construction. Tests are largely isolated unit tests; the report provides no end-to-end test proving a verified bearer token reaches a protected RPC and results in the expected `auth.uid()`, nor any RLS/role/version/audit consistency tests against Supabase. Coverage percentages in the completion report are implementation-reported and were not independently rerun as part of this review.

## Performance and maintainability concerns

- `trust proxy` is hard-coded to one hop; deployments with a different proxy chain may derive the wrong client address and rate-limit key. Configure this from a known deployment topology.
- The rate limiter uses its default in-memory store. That is suitable for a single process but does not share counters across replicas and resets on restart; deployment scale should determine whether a shared store is needed.
- The rate-limit handler logs client IP separately from the request logger; prefer one trusted request identity source.
- The user client is instantiated per call. This is a defensible way to isolate JWT headers; if request volume later makes construction costly, optimize only while preserving request-level authorization isolation.
- Existing MySQL modules and dependencies remain alongside the Supabase foundation, so future code needs a clear removal/migration plan to avoid accidental use of the legacy path.

## Positive findings

- `createUserClient(token)` uses the anon key and explicitly sets `Authorization: Bearer <token>`; this is the right Supabase client pattern for preserving end-user JWT claims in database and RPC requests.
- The service-role client is a separate singleton and, in this commit, is used only for a readiness query.
- Express app construction is separated from server startup, improving testability.
- Configuration has a single schema and startup validation; validation middleware converts Zod issues into a consistent error shape.
- The request logger emits correlation IDs and the logger redacts common secret field names and bearer strings.
- Existing RLS and RPC protections are preserved; this commit does not weaken or replace them.

## Unresolved design decisions

1. Which Supabase JWT verification method and signing-key rotation strategy will the API use?
2. How will trusted roles be resolved from `profiles` / database helpers rather than request payloads or headers, and which roles can perform each document action?
3. Will every document mutation call the existing transactional RPCs, and how will the route layer pass only the verified user's JWT?
4. What are the API contracts for document version retrieval, soft-delete visibility/restore, attachments, audit-log filtering, pagination, and idempotency?
5. How will private Storage object access be authorized (short-lived signed URLs versus authenticated proxy access), and how will object metadata changes remain consistent with audit events?
6. What deployment proxy topology and rate-limit store are expected?

## Milestone decision

**Phase 2A foundation:** Acceptable as a structural foundation with the low/medium findings tracked.  
**Authenticated Phase 2 backend / document operations:** Not ready for acceptance until F-01 is closed and integration tests prove verified JWT propagation into RLS-protected RPCs. Do not use service-role credentials for ordinary document reads or mutations.
