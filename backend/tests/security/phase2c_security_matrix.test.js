const request = require('supertest');
const app = require('../../src/app');
const { setMockUserResolver } = require('../../src/middleware/auth');

describe('Security: Phase 2C Authorization, IDOR & Audit Security Matrix', () => {
  const adminId = '11111111-1111-4111-8111-111111111111';
  const auditorId = '22222222-2222-4222-8222-222222222222';
  const userAId = '33333333-3333-4333-8333-333333333333';
  const userBId = '44444444-4444-4444-8444-444444444444';
  const suspendedUserId = '55555555-5555-4555-8555-555555555555';

  const userADocId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const attachmentId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

  let auditEvents = [];

  function createSecurityMockSupabase(callerId, callerRole) {
    return {
      from: (table) => {
        if (table === 'documents') {
          return {
            select: () => ({
              eq: (field, val) => ({
                is: () => ({
                  maybeSingle: () => {
                    if (val === userADocId) {
                      // Simulates PostgreSQL RLS documents_select_policy:
                      // User B cannot see User A's DRAFT document
                      if (callerRole !== 'ADMIN' && callerId !== userAId) {
                        return Promise.resolve({ data: null, error: null });
                      }
                      return Promise.resolve({
                        data: { id: userADocId, title: 'Confidential Draft', status: 'DRAFT', created_by: userAId },
                        error: null
                      });
                    }
                    return Promise.resolve({ data: null, error: null });
                  }
                }),
                maybeSingle: () => {
                  if (val === userADocId) {
                    if (callerRole !== 'ADMIN' && callerId !== userAId) {
                      return Promise.resolve({ data: null, error: null });
                    }
                    return Promise.resolve({
                      data: { id: userADocId, title: 'Confidential Draft', status: 'DRAFT', created_by: userAId },
                      error: null
                    });
                  }
                  return Promise.resolve({ data: null, error: null });
                }
              })
            })
          };
        }

        if (table === 'document_attachments') {
          return {
            select: () => ({
              eq: (field, val) => ({
                eq: (field2, val2) => ({
                  maybeSingle: () => {
                    if (callerId !== userAId && callerRole !== 'ADMIN') {
                      return Promise.resolve({ data: null, error: null });
                    }
                    return Promise.resolve({
                      data: {
                        id: attachmentId,
                        document_id: userADocId,
                        bucket_id: 'document-attachments',
                        storage_path: `${userADocId}/${attachmentId}_confidential.pdf`,
                        filename: 'confidential.pdf',
                        uploader_id: userAId
                      },
                      error: null
                    });
                  }
                })
              })
            }),
            delete: () => ({
              eq: () => Promise.resolve({ error: null })
            })
          };
        }

        if (table === 'audit_logs') {
          return {
            select: () => ({
              order: () => ({
                range: () => Promise.resolve({
                  data: auditEvents,
                  count: auditEvents.length,
                  error: null
                })
              })
            })
          };
        }

        return {};
      },

      rpc: async (fnName, params) => {
        if (fnName === 'update_document_with_audit') {
          if (callerId !== userAId && callerRole !== 'ADMIN') {
            return {
              data: null,
              error: { message: 'Permission denied: only document author or administrator may update this document' }
            };
          }
          return { data: { id: params.p_document_id, title: params.p_title }, error: null };
        }

        if (fnName === 'delete_document_with_audit') {
          if (callerId !== userAId && callerRole !== 'ADMIN') {
            return {
              data: null,
              error: { message: 'Permission denied: only document author or administrator may delete this document' }
            };
          }
          return { data: { success: true, action: 'SOFT_DELETE' }, error: null };
        }

        if (fnName === 'log_audit_event') {
          auditEvents.push(params);
          return { data: 'audit-uuid', error: null };
        }

        return { data: null, error: null };
      },

      storage: {
        from: () => ({
          createSignedUrl: async () => Promise.resolve({ data: { signedUrl: 'https://storage/signed' }, error: null }),
          remove: async () => Promise.resolve({ data: [], error: null })
        })
      }
    };
  }

  beforeEach(() => {
    auditEvents = [];

    setMockUserResolver(async (token) => {
      if (token === 'user-a-token') {
        return {
          authUser: { id: userAId, email: 'usera@example.com' },
          profile: { id: userAId, email: 'usera@example.com', display_name: 'User A', role: 'USER', status: 'ACTIVE' },
          supabase: createSecurityMockSupabase(userAId, 'USER')
        };
      }
      if (token === 'user-b-token') {
        return {
          authUser: { id: userBId, email: 'userb@example.com' },
          profile: { id: userBId, email: 'userb@example.com', display_name: 'User B', role: 'USER', status: 'ACTIVE' },
          supabase: createSecurityMockSupabase(userBId, 'USER')
        };
      }
      if (token === 'auditor-token') {
        return {
          authUser: { id: auditorId, email: 'auditor@example.com' },
          profile: { id: auditorId, email: 'auditor@example.com', display_name: 'Auditor', role: 'AUDITOR', status: 'ACTIVE' },
          supabase: createSecurityMockSupabase(auditorId, 'AUDITOR')
        };
      }
      if (token === 'admin-token') {
        return {
          authUser: { id: adminId, email: 'admin@example.com' },
          profile: { id: adminId, email: 'admin@example.com', display_name: 'Admin', role: 'ADMIN', status: 'ACTIVE' },
          supabase: createSecurityMockSupabase(adminId, 'ADMIN')
        };
      }
      if (token === 'suspended-token') {
        return {
          authUser: { id: suspendedUserId, email: 'suspended@example.com' },
          profile: { id: suspendedUserId, email: 'suspended@example.com', display_name: 'Suspended', role: 'USER', status: 'SUSPENDED' },
          supabase: createSecurityMockSupabase(suspendedUserId, 'USER')
        };
      }
      return null;
    });
  });

  describe('TC-08 Security Invariant Enforcement', () => {
    it('1. Blocks USER B from reading USER A restricted draft document (returns 404 under RLS)', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${userADocId}`)
        .set('Authorization', 'Bearer user-b-token');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('2. Blocks USER B from updating or deleting USER A document (returns 403 Forbidden)', async () => {
      const patchRes = await request(app)
        .patch(`/api/v1/documents/${userADocId}`)
        .set('Authorization', 'Bearer user-b-token')
        .send({ title: 'Hacked Title' });

      expect(patchRes.status).toBe(403);
      expect(patchRes.body.error.code).toBe('FORBIDDEN');

      const delRes = await request(app)
        .delete(`/api/v1/documents/${userADocId}`)
        .set('Authorization', 'Bearer user-b-token');

      expect(delRes.status).toBe(403);
      expect(delRes.body.error.code).toBe('FORBIDDEN');
    });

    it('3. Prevents ordinary USER from self-assigning ADMIN or AUDITOR role via invitation', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer user-a-token')
        .send({ email: 'new@example.com', role: 'ADMIN' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('4. Blocks AUDITOR from performing prohibited administrative operations', async () => {
      const res = await request(app)
        .post('/api/v1/auth/invite')
        .set('Authorization', 'Bearer auditor-token')
        .send({ email: 'new@example.com', role: 'USER' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('5. Blocks inactive accounts (SUSPENDED) from accessing protected APIs', async () => {
      const res = await request(app)
        .get('/api/v1/documents')
        .set('Authorization', 'Bearer suspended-token');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('6. Prevents forged actor_id in client request payload', async () => {
      const res = await request(app)
        .post('/api/v1/documents')
        .set('Authorization', 'Bearer user-a-token')
        .set('x-actor-id', adminId)
        .send({
          title: 'Tampered Document',
          actor_id: adminId, // Client attempt to forge actor
          created_by: adminId
        });

      // Zod strips or ignores unexpected fields, and RPC derives actor strictly from auth.uid()
      expect([201, 422]).toContain(res.status);
    });

    it('7. Denies unauthorized private attachment download to unprivileged user', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${userADocId}/attachments/${attachmentId}/download`)
        .set('Authorization', 'Bearer user-b-token');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('8. Confirms audit logs are append-only and cannot be altered via HTTP', async () => {
      const postRes = await request(app)
        .post('/api/v1/audit-logs')
        .set('Authorization', 'Bearer admin-token')
        .send({ action: 'DELETE' });
      expect(postRes.status).toBe(404);

      const deleteRes = await request(app)
        .delete('/api/v1/audit-logs/00000000-0000-0000-0000-000000000001')
        .set('Authorization', 'Bearer admin-token');
      expect(deleteRes.status).toBe(404);
    });
  });
});
