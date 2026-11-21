/**
 * Phase 2C Security and Reliability Remediation Test Suite
 * 
 * Verifies targeted fixes for:
 * 1. Document ownership authorization (null-safe IS DISTINCT FROM comparison)
 * 2. Storage and attachment authorization (active user check & uploader vs document author)
 * 3. Attachment audit logging (verified actor & fail-safe error handling with compensation)
 * 4. Attachment upload and deletion reliability (scoped 70MB parser, upload compensation, storage cleanup on permanent delete)
 */

const request = require('supertest');
const app = require('../../src/app');
const { setMockUserResolver } = require('../../src/middleware/auth');
const documentRouter = require('../../src/routes/documents');

describe('Security & Reliability: Phase 2C Targeted Remediation', () => {
  const adminId = '11111111-1111-4111-8111-111111111111';
  const authorId = '22222222-2222-4222-8222-222222222222';
  const otherUserId = '33333333-3333-4333-8333-333333333333';
  const suspendedUserId = '44444444-4444-4444-8444-444444444444';

  const docId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const nullOwnerDocId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const attachmentId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

  let mockDocs = [];
  let mockAttachments = [];
  let mockStorageFiles = [];
  let emittedAuditLogs = [];
  let simulateDbInsertError = false;
  let simulateAuditRpcError = false;
  let simulateStorageRemoveError = null;

  function resetState() {
    simulateDbInsertError = false;
    simulateAuditRpcError = false;
    simulateStorageRemoveError = null;
    documentRouter.setTestAuditClient(null);

    mockDocs = [
      {
        id: docId,
        title: 'Author Policy Document',
        content: 'Original content',
        status: 'PUBLISHED',
        created_by: authorId,
        deleted_at: null
      },
      {
        id: nullOwnerDocId,
        title: 'Unowned Legacy Document',
        content: 'Created without author',
        status: 'PUBLISHED',
        created_by: null,
        deleted_at: null
      }
    ];

    mockAttachments = [
      {
        id: attachmentId,
        document_id: docId,
        bucket_id: 'document-attachments',
        storage_path: `${docId}/${attachmentId}_sample.pdf`,
        filename: 'sample.pdf',
        mime_type: 'application/pdf',
        file_size: 1024,
        uploader_id: otherUserId, // Uploaded by otherUser, but doc owned by authorId
        uploaded_at: '2026-11-20T10:00:00Z'
      }
    ];

    mockStorageFiles = [`${docId}/${attachmentId}_sample.pdf`];
    emittedAuditLogs = [];
  }

  function createMockSupabase(callerId, callerRole) {
    return {
      from: (table) => {
        if (table === 'documents') {
          return {
            select: () => ({
              eq: (field, val) => ({
                is: () => ({
                  maybeSingle: () => {
                    const doc = mockDocs.find(d => d[field] === val && !d.deleted_at);
                    return Promise.resolve({ data: doc || null, error: null });
                  }
                }),
                maybeSingle: () => {
                  const doc = mockDocs.find(d => d[field] === val);
                  return Promise.resolve({ data: doc || null, error: null });
                }
              })
            })
          };
        }

        if (table === 'document_attachments') {
          return {
            select: () => ({
              eq: (field, val) => {
                const filtered = mockAttachments.filter(a => a[field] === val);
                const promise = Promise.resolve({ data: filtered, error: null });
                promise.order = () => Promise.resolve({ data: filtered, error: null });
                promise.eq = (field2, val2) => ({
                  maybeSingle: () => {
                    const match = mockAttachments.find(a => a[field] === val && a[field2] === val2);
                    return Promise.resolve({ data: match || null, error: null });
                  }
                });
                return promise;
              }
            }),
            insert: (record) => {
              if (simulateDbInsertError) {
                return {
                  select: () => ({
                    single: () => Promise.resolve({ data: null, error: { message: 'Database insert failed' } })
                  })
                };
              }
              mockAttachments.push(record);
              return {
                select: () => ({
                  single: () => Promise.resolve({ data: record, error: null })
                })
              };
            },
            delete: () => ({
              eq: (field, val) => {
                mockAttachments = mockAttachments.filter(a => a[field] !== val);
                return Promise.resolve({ error: null });
              }
            })
          };
        }

        return {};
      },

      storage: {
        from: (bucket) => ({
          upload: async (path, buffer) => {
            mockStorageFiles.push(path);
            return Promise.resolve({ data: { path }, error: null });
          },
          remove: async (paths) => {
            if (simulateStorageRemoveError === 'service_failure') {
              return Promise.resolve({
                data: null,
                error: { message: 'Storage service unavailable: 503 Internal Server Error', status: 503 }
              });
            }
            if (simulateStorageRemoveError === 'not_found') {
              return Promise.resolve({
                data: null,
                error: { message: 'The resource was not found: NoSuchKey', status: 404 }
              });
            }
            mockStorageFiles = mockStorageFiles.filter(f => !paths.includes(f));
            return Promise.resolve({ data: paths, error: null });
          },
          createSignedUrl: async (path, expiresIn) => {
            return Promise.resolve({
              data: { signedUrl: `https://mock.supabase.co/storage/v1/sign/${bucket}/${path}?token=mock-token` },
              error: null
            });
          }
        })
      },

      rpc: async (fnName, params) => {
        if (fnName === 'update_document_with_audit') {
          const doc = mockDocs.find(d => d.id === params.p_document_id && !d.deleted_at);
          if (!doc) {
            return { data: null, error: { message: 'Document not found or has been deleted' } };
          }
          // Null-safe ownership check simulating IS DISTINCT FROM
          const isDistinct = doc.created_by !== callerId;
          if (isDistinct && callerRole !== 'ADMIN') {
            return { data: null, error: { message: 'Permission denied: only document author or administrator may update this document' } };
          }
          if (params.p_title) doc.title = params.p_title;
          return { data: doc, error: null };
        }

        if (fnName === 'delete_document_with_audit') {
          const doc = mockDocs.find(d => d.id === params.p_document_id);
          if (!doc) {
            return { data: null, error: { message: 'Document not found' } };
          }
          // Null-safe ownership check simulating IS DISTINCT FROM
          const isDistinct = doc.created_by !== callerId;
          if (isDistinct && callerRole !== 'ADMIN') {
            return { data: null, error: { message: 'Permission denied: only document author or administrator may delete this document' } };
          }
          if (params.p_soft_delete) {
            doc.deleted_at = new Date().toISOString();
            return { data: { success: true, id: doc.id, action: 'SOFT_DELETE' }, error: null };
          } else {
            if (callerRole !== 'ADMIN') {
              return { data: null, error: { message: 'Hard deletion is restricted to administrators only' } };
            }
            mockDocs = mockDocs.filter(d => d.id !== params.p_document_id);
            return { data: { success: true, id: doc.id, action: 'HARD_DELETE' }, error: null };
          }
        }

        if (fnName === 'log_audit_event') {
          if (simulateAuditRpcError) {
            return { data: null, error: { message: 'RPC execution failed: permission denied or connection error' } };
          }
          emittedAuditLogs.push(params);
          return { data: 'audit-log-uuid', error: null };
        }

        return { data: null, error: null };
      }
    };
  }

  beforeEach(() => {
    resetState();

    setMockUserResolver(async (token) => {
      if (token === 'admin-token') {
        return {
          authUser: { id: adminId, email: 'admin@example.com' },
          profile: { id: adminId, email: 'admin@example.com', display_name: 'Admin', role: 'ADMIN', status: 'ACTIVE' },
          supabase: createMockSupabase(adminId, 'ADMIN')
        };
      }
      if (token === 'author-token') {
        return {
          authUser: { id: authorId, email: 'author@example.com' },
          profile: { id: authorId, email: 'author@example.com', display_name: 'Author', role: 'USER', status: 'ACTIVE' },
          supabase: createMockSupabase(authorId, 'USER')
        };
      }
      if (token === 'other-token') {
        return {
          authUser: { id: otherUserId, email: 'other@example.com' },
          profile: { id: otherUserId, email: 'other@example.com', display_name: 'Other', role: 'USER', status: 'ACTIVE' },
          supabase: createMockSupabase(otherUserId, 'USER')
        };
      }
      if (token === 'suspended-token') {
        return {
          authUser: { id: suspendedUserId, email: 'suspended@example.com' },
          profile: { id: suspendedUserId, email: 'suspended@example.com', display_name: 'Suspended', role: 'USER', status: 'SUSPENDED' },
          supabase: createMockSupabase(suspendedUserId, 'USER')
        };
      }
      return null;
    });
  });

  describe('1. Document Ownership Authorization (Null-safe comparisons)', () => {
    it('blocks non-admin from updating a document with created_by = NULL (returns 403)', async () => {
      const res = await request(app)
        .patch(`/api/v1/documents/${nullOwnerDocId}`)
        .set('Authorization', 'Bearer author-token')
        .send({ title: 'Hijacked Title' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('blocks non-admin from deleting a document with created_by = NULL (returns 403)', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${nullOwnerDocId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('allows administrator to update a document with created_by = NULL (returns 200)', async () => {
      const res = await request(app)
        .patch(`/api/v1/documents/${nullOwnerDocId}`)
        .set('Authorization', 'Bearer admin-token')
        .send({ title: 'Admin Reclaimed Document' });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.document.title).toBe('Admin Reclaimed Document');
    });

    it('allows administrator to delete a document with created_by = NULL (returns 200)', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${nullOwnerDocId}`)
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.action).toBe('SOFT_DELETE');
    });
  });

  describe('2. Storage and Attachment Authorization', () => {
    it('blocks third-party uploader from deleting attachment if not document author (returns 403)', async () => {
      // otherUserId uploaded the attachment, but authorId owns the document
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer other-token');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      // Verify storage file was NOT removed
      expect(mockStorageFiles.length).toBe(1);
    });

    it('allows document author to delete attachment (returns 200)', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(mockStorageFiles.length).toBe(0);
    });

    it('allows administrator to delete attachment on any document (returns 200)', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(mockStorageFiles.length).toBe(0);
    });

    it('blocks inactive (SUSPENDED) user from accessing attachment endpoints with 403', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer suspended-token');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('successfully deletes attachment and metadata on Storage deletion success', async () => {
      expect(mockStorageFiles.length).toBe(1);
      expect(mockAttachments.length).toBe(1);

      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.attachmentId).toBe(attachmentId);
      expect(mockStorageFiles.length).toBe(0);
      expect(mockAttachments.length).toBe(0);
      expect(emittedAuditLogs.some(l => l.p_action === 'ATTACHMENT_DELETE')).toBe(true);
    });

    it('safely handles missing Storage objects by deleting DB metadata and emitting audit log (returns 200)', async () => {
      simulateStorageRemoveError = 'not_found';

      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.attachmentId).toBe(attachmentId);
      // DB record is deleted even though storage object was already absent
      expect(mockAttachments.find(a => a.id === attachmentId)).toBeUndefined();
      // Audit log is reliably emitted
      expect(emittedAuditLogs.some(l => l.p_action === 'ATTACHMENT_DELETE')).toBe(true);
    });

    it('aborts and preserves DB metadata when genuine Storage service failure occurs (returns 500)', async () => {
      simulateStorageRemoveError = 'service_failure';

      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
      // DB metadata MUST be preserved intact
      expect(mockAttachments.find(a => a.id === attachmentId)).toBeDefined();
      // Audit log must NOT be emitted for a failed deletion
      expect(emittedAuditLogs.some(l => l.p_action === 'ATTACHMENT_DELETE')).toBe(false);
    });
  });

  describe('3. Attachment Audit Logging & Compensation', () => {
    it('records audit log with verified actor_id from JWT (not client-supplied)', async () => {
      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer author-token')
        .send({
          filename: 'audit_test.pdf',
          mimeType: 'application/pdf',
          fileSize: 1024,
          fileData: Buffer.from('Audit test content').toString('base64'),
          actorId: 'fake-client-actor-id' // Attempting to spoof actor
        });

      expect(res.status).toBe(201);
      expect(emittedAuditLogs.length).toBe(1);
      const auditEntry = emittedAuditLogs[0];
      expect(auditEntry.p_action).toBe('ATTACHMENT_UPLOAD');
      expect(auditEntry.p_actor_id).toBe(authorId); // Strictly uses req.user.id
      expect(auditEntry.p_actor_id).not.toBe('fake-client-actor-id');
    });

    it('executes compensating cleanup and returns 500 when audit logging fails on upload', async () => {
      simulateAuditRpcError = true;

      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer author-token')
        .send({
          filename: 'failing_audit.pdf',
          mimeType: 'application/pdf',
          fileSize: 1024,
          fileData: Buffer.from('Content to rollback').toString('base64')
        });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');

      // Compensating action: DB record must be rolled back
      expect(mockAttachments.find(a => a.filename === 'failing_audit.pdf')).toBeUndefined();
      // Compensating action: Storage file must be cleaned up
      expect(mockStorageFiles.some(f => f.includes('failing_audit.pdf'))).toBe(false);
    });

    it('returns 500 when audit logging fails on attachment deletion', async () => {
      simulateAuditRpcError = true;

      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    });
  });

  describe('4. Attachment Upload & Deletion Reliability', () => {
    it('rejects oversized payloads (> 1MB) on non-attachment endpoints with 413', async () => {
      // 1.5MB JSON payload to POST /api/v1/documents
      const largePayload = {
        title: 'Large Document',
        content: 'x'.repeat(1.5 * 1024 * 1024)
      };

      const res = await request(app)
        .post('/api/v1/documents')
        .set('Authorization', 'Bearer author-token')
        .send(largePayload);

      expect(res.status).toBe(413);
      expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    });

    it('accepts > 1MB payload on attachment upload endpoint (scoped parser)', async () => {
      // 1.5MB base64 payload to POST /api/v1/documents/:id/attachments
      const largeFileBase64 = Buffer.alloc(1.2 * 1024 * 1024, 'a').toString('base64');

      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer author-token')
        .send({
          filename: 'large_document.pdf',
          mimeType: 'application/pdf',
          fileSize: Math.floor(1.2 * 1024 * 1024),
          fileData: largeFileBase64
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.attachment.filename).toBe('large_document.pdf');
    });

    it('cleans up Storage file if metadata database insert fails (upload compensation)', async () => {
      simulateDbInsertError = true;

      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer author-token')
        .send({
          filename: 'db_fail.pdf',
          mimeType: 'application/pdf',
          fileSize: 1024,
          fileData: Buffer.from('Storage cleanup test').toString('base64')
        });

      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
      // Storage file must have been cleaned up after DB failure
      expect(mockStorageFiles.some(f => f.includes('db_fail.pdf'))).toBe(false);
    });

    it('cleans up Storage objects on permanent document deletion (?permanent=true)', async () => {
      expect(mockStorageFiles.length).toBe(1);

      const res = await request(app)
        .delete(`/api/v1/documents/${docId}?permanent=true`)
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.action).toBe('HARD_DELETE');

      // Verify associated storage files were removed
      expect(mockStorageFiles.length).toBe(0);
    });
  });
});
