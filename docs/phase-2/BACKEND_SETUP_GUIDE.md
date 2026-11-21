# Backend Setup and Architecture Guide

## Project: Intelligent Audit Log Anomaly Detection and Incident Reasoning System
**Phase 2 — Secure Express Backend**  
**Repository Branch:** `feature/phase-2-backend`  
**Target Supabase Instance:** `uaelvqspfadmivpsmgca` (Mumbai, `ap-south-1`)

---

## 1. Architectural Overview

The backend has been re-architected from the prototype into a modular, production-ready Express service located under `backend/src/`.

### Directory Layout

```
backend/
├── src/
│   ├── app.js                 # Express app assembly (middlewares, routing, error handlers)
│   ├── server.js              # HTTP server listener and graceful shutdown handling
│   ├── config/
│   │   ├── env.js             # Zod schema validation for runtime environment variables
│   │   └── supabase.js        # Context-aware Supabase client factories
│   ├── middleware/
│   │   ├── errorHandler.js    # Global centralized error handler & 404 router
│   │   ├── rateLimiter.js     # Tiered IP rate limiting (API & sensitive endpoints)
│   │   ├── requestLogger.js   # Request correlation ID generation & latency tracking
│   │   ├── security.js        # Helmet headers & strict CORS allowlist
│   │   └── validate.js        # Generic Zod request schema validation middleware
│   ├── routes/
│   │   ├── health.js          # Liveness (/health, /api/v1/health) & Readiness (/api/v1/health/ready)
│   │   └── index.js           # API v1 catalog & route aggregator
│   └── utils/
│       ├── errors.js          # Standard operational error hierarchy (AppError, ValidationError, etc.)
│       └── logger.js          # Structured JSON logging with credential redaction
├── tests/
│   └── unit/                  # Comprehensive unit tests for all foundation components
├── .env.example               # Sanitized template for local and production configuration
├── jest.config.js             # Jest test runner configuration
├── package.json               # Dependencies and test runner scripts
└── server.js                  # Backwards-compatible root delegation shim
```

---

## 2. Security Boundaries & Invariants

1. **Explicit API Versioning (`/api/v1`)**:
   - All modern endpoints are mounted strictly under `/api/v1`.
   - Legacy routes (e.g., `/api/users`, `/api/documents`) return HTTP `308 Permanent Redirect` with structured notice `API_VERSION_REQUIRED`.
2. **Context-Preserving Database Access**:
   - `createUserClient(jwt)` preserves the authenticated user's JWT context via `Authorization: Bearer <token>`. This ensures PostgreSQL transactional RPCs (`create_document_with_audit`, etc.) properly identify `auth.uid()`.
   - `getServiceRoleClient()` is strictly isolated for system-level operations (e.g., invitation dispatch, readiness probes). The service role key is NEVER passed to user document mutations.
3. **Strict CORS Allowlist**:
   - Configured via `CORS_ORIGIN`. Accepts single or comma-separated origins.
   - Disallows permissive `*` wildcards.
   - Rejects unlisted origins with HTTP 403 `FORBIDDEN`.
4. **Helmet Security Headers**:
   - Content Security Policy (CSP), HSTS (`maxAge: 1 year`), Frameguard (`DENY`), X-Content-Type-Options (`nosniff`), and X-Powered-By header suppression.
5. **Information Leakage Prevention**:
   - In production (`NODE_ENV === 'production'`), 500 errors return generic `"An unexpected internal server error occurred"` along with a unique `requestId`. Stack traces and SQL error details are never transmitted over the wire.
   - Sensitive attributes (`password`, `token`, `service_role_key`, `authorization`) are masked with `[REDACTED]` before logging.

---

## 3. Installation & Local Development

### Prerequisites
- Node.js >= 20.x (verified on v24.12.0)
- npm >= 10.x

### Setup Steps
```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Run automated test suite
npm test

# Run tests with code coverage
npm run test:coverage

# Start backend server in development mode
npm run dev
```

---

## 4. Endpoints Implemented in Milestone 2A

| Endpoint | Method | Description | Auth Required |
|---|---|---|---|
| `/health` | GET | Root liveness check for orchestrators / load balancers | None |
| `/api/v1` | GET | API catalog & status overview | None |
| `/api/v1/health` | GET | Full service liveness metadata (uptime, version, status) | None |
| `/api/v1/health/ready` | GET | Database readiness probe verifying Supabase connectivity | None |
| `/api/*` (legacy) | ALL | Rejection notice requiring `/api/v1` prefix | None |

---

## 5. Verification Command Reference

```bash
cd backend
npm test
```
**Current Test Coverage**: 10 test suites, 37 passing unit tests, 0 failures.
