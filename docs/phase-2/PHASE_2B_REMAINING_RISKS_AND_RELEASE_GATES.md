# Phase 2B Remaining Risks and Release Gates

**Project:** Intelligent Audit Log Anomaly Detection and Incident Reasoning System  
**Implementation Branch:** `feature/phase-2-backend`  

---

## 1. Untested Areas Against Live Supabase Services

While all 15 test suites and 138 automated tests pass locally, the following behaviors rely on remote third-party systems or future phases and have **not** been tested against a live production environment:

1. **Live Email Delivery & SMTP Provider:**  
   * Automated tests mock `supabase.auth.admin.inviteUserByEmail`. Actual email delivery, deliverability through custom SMTP (e.g., SendGrid, AWS SES), and email spam filtering have not been exercised live.
2. **Live Email Confirmation Link Flow:**  
   * In a live browser, an invited user clicks a magic link or confirmation link which redirects to the frontend with an access token in the URL fragment (`#access_token=...`). The frontend exchange and subsequent call to `POST /api/v1/auth/activate` must be tested in an end-to-end browser environment.
3. **JWT Token Expiration & Refresh Flow:**  
   * The backend validates tokens on each request using `anonClient.auth.getUser(token)`. Live token refresh via Supabase Auth client (`refreshSession`) and edge cases around clock drift have not been tested with live tokens.
4. **PostgreSQL Trigger Execution on Remote Database:**  
   * Migration `20261121000003_invitation_lifecycle.sql` has not been applied to remote project `uaelvqspfadmivpsmgca`. The live trigger execution of `handle_new_auth_user()` and `trg_prevent_profile_role_self_escalation` has been verified via source analysis and AST testing, but not by inserting a live row into `auth.users` on the remote database.

---

## 2. Prerequisites Before Staging / Production Deployment (Release Gates)

The following release gates must be cleared before promoting Phase 2B to staging or production:

- [ ] **Gate 1: Code Review & User Approval:**  
  Human operator reviews the Phase 2B remediation diff and grants explicit approval to apply migration `20261121000003_invitation_lifecycle.sql`.
- [ ] **Gate 2: Database Migration Application:**  
  Execute `npx supabase db push` or apply the SQL statements via Supabase SQL Editor in a controlled maintenance window.
- [ ] **Gate 3: Post-Migration Database Verification:**  
  Run the four verification SQL queries documented in [`PHASE_2B_MIGRATION_HANDOFF.md`](file:///E:/wrkspc/Audit-logger/docs/phase-2/PHASE_2B_MIGRATION_HANDOFF.md) to confirm constraints, column defaults, and trigger attachments.
- [ ] **Gate 4: Supabase Dashboard Configuration:**  
  Verify that public signups are disabled in Supabase Auth settings and email confirmation is required.
- [ ] **Gate 5: Staging Smoke Test:**  
  Dispatch a real invitation via `POST /api/v1/auth/invite` to a test mailbox, confirm email, activate account via `POST /api/v1/auth/activate`, and verify profile row in `public.profiles`.

---

## 3. Transition Plan & Dependencies for Phase 2C (Document Management & Storage)

Phase 2C builds directly on the security foundation established in Phase 2B.

### Architectural Dependencies for Phase 2C:
1. **User Scoped Client (`req.supabase`):**  
   Phase 2C document mutation endpoints (`POST /api/v1/documents`, `PUT /api/v1/documents/:id`, `DELETE /api/v1/documents/:id`) will invoke the existing transactional PostgreSQL RPCs:
   - `create_document_with_audit`
   - `update_document_with_audit`
   - `delete_document_with_audit`  
   Because `req.supabase` is authenticated with the user's Bearer token (established in Phase 2B), `auth.uid()` inside PostgreSQL correctly reflects the author, and audit logs record the genuine caller.
2. **Private Storage Bucket (`document-attachments`):**  
   Attachment uploads and downloads in Phase 2C will use `req.supabase.storage.from('document-attachments')` to enforce Supabase Storage RLS policies, ensuring users only access attachments belonging to their permitted documents.
3. **Role Gating:**  
   Phase 2C will use `requireActiveUser` to ensure suspended/invited users cannot access documents, and `requireRole` / document RLS to ensure `AUDITOR` accounts have read-only access and cannot invoke document mutation RPCs.
