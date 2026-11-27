const request = require('supertest');
const app = require('../../src/app');
const { setMockUserResolver } = require('../../src/middleware/auth');

describe('Routes: Private Document Attachments (/api/v1/documents/:id/attachments)', () => {
  const authorId = '22222222-2222-4222-8222-222222222222';
  const otherUserId = '33333333-3333-4333-8333-333333333333';
  const docId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const attachmentId = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

  let mockAttachments = [];

  function resetAttachments() {
    mockAttachments = [
      {
        id: attachmentId,
        document_id: docId,
        bucket_id: 'document-attachments',
        storage_path: `${docId}/${attachmentId}_sample.pdf`,
        filename: 'sample.pdf',
        mime_type: 'application/pdf',
        file_size: 1024,
        uploader_id: authorId,
        uploaded_at: '2026-11-20T10:00:00Z'
      }
    ];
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
                    if (val === docId) {
                      return Promise.resolve({ data: { id: docId, created_by: authorId, status: 'PUBLISHED' }, error: null });
                    }
                    return Promise.resolve({ data: null, error: null });
                  }
                }),
                maybeSingle: () => {
                  if (val === docId) {
                    return Promise.resolve({ data: { id: docId, created_by: authorId, status: 'PUBLISHED' }, error: null });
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
                order: () => Promise.resolve({ data: mockAttachments.filter(a => a[field] === val), error: null }),
                eq: (field2, val2) => ({
                  maybeSingle: () => {
                    const match = mockAttachments.find(a => a[field] === val && a[field2] === val2);
                    return Promise.resolve({ data: match || null, error: null });
                  }
                })
              })
            }),
            insert: (record) => ({
              select: () => ({
                single: () => {
                  mockAttachments.push(record);
                  return Promise.resolve({ data: record, error: null });
                }
              })
            }),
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
          upload: async (path, buffer) => Promise.resolve({ data: { path }, error: null }),
          createSignedUrl: async (path, expiresIn) => {
            return Promise.resolve({
              data: { signedUrl: `https://mock.supabase.co/storage/v1/sign/${bucket}/${path}?token=mock-signed-token` },
              error: null
            });
          },
          remove: async (paths) => Promise.resolve({ data: paths, error: null })
        })
      },

      rpc: async () => Promise.resolve({ data: null, error: null })
    };
  }

  beforeEach(() => {
    resetAttachments();

    setMockUserResolver(async (token) => {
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
      return null;
    });
  });

  describe('POST /api/v1/documents/:id/attachments', () => {
    it('author successfully uploads attachment', async () => {
      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer author-token')
        .send({
          filename: 'report.pdf',
          mimeType: 'application/pdf',
          fileSize: 2048,
          fileData: Buffer.from('PDF Content').toString('base64')
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.attachment.filename).toBe('report.pdf');
    });

    it('rejects unsupported MIME types with 422 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer author-token')
        .send({
          filename: 'malicious.exe',
          mimeType: 'application/x-msdownload',
          fileSize: 1024
        });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('rejects oversized files exceeding 50MB with 422', async () => {
      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer author-token')
        .send({
          filename: 'huge.pdf',
          mimeType: 'application/pdf',
          fileSize: 60000000 // 60MB
        });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('blocks non-author non-admin from uploading attachment to document with 403', async () => {
      const res = await request(app)
        .post(`/api/v1/documents/${docId}/attachments`)
        .set('Authorization', 'Bearer other-token')
        .send({
          filename: 'intruder.pdf',
          mimeType: 'application/pdf',
          fileSize: 1024
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('GET /api/v1/documents/:id/attachments/:attachmentId/download', () => {
    it('generates short-lived signed URL for download', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${docId}/attachments/${attachmentId}/download`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.signedUrl).toMatch(/https:\/\/.*sign/);
      expect(res.body.data.expiresIn).toBe(300);
    });
  });

  describe('DELETE /api/v1/documents/:id/attachments/:attachmentId', () => {
    it('author deletes attachment', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.attachmentId).toBe(attachmentId);
    });

    it('blocks non-author from deleting attachment with 403', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}/attachments/${attachmentId}`)
        .set('Authorization', 'Bearer other-token');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });
});
