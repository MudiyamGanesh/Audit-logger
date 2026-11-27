const request = require('supertest');
const app = require('../../src/app');
const { setMockUserResolver } = require('../../src/middleware/auth');

describe('Routes: Document Management & Version History (/api/v1/documents)', () => {
  const adminId = '11111111-1111-4111-8111-111111111111';
  const authorId = '22222222-2222-4222-8222-222222222222';
  const otherUserId = '33333333-3333-4333-8333-333333333333';
  const docId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const otherDocId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

  // In-memory mock database store for documents and versions
  let mockDocs = [];
  let mockVersions = [];

  function resetMockData() {
    mockDocs = [
      {
        id: docId,
        title: 'Author Policy Document',
        content: 'Version 1 Content\nSection A',
        status: 'PUBLISHED',
        created_by: authorId,
        deleted_at: null,
        metadata: { classification: 'RESTRICTED' },
        created_at: '2026-11-20T10:00:00Z',
        updated_at: '2026-11-20T10:00:00Z'
      },
      {
        id: otherDocId,
        title: 'Draft Other Document',
        content: 'Restricted draft',
        status: 'DRAFT',
        created_by: otherUserId,
        deleted_at: null,
        metadata: {},
        created_at: '2026-11-20T11:00:00Z',
        updated_at: '2026-11-20T11:00:00Z'
      }
    ];

    mockVersions = [
      {
        id: 'vvvvvvvv-1111-4111-8111-111111111111',
        document_id: docId,
        version_number: 1,
        title: 'Author Policy Document v1',
        content: 'Original Content\nLine 1\nLine 2',
        status: 'DRAFT',
        author_id: authorId,
        change_summary: 'Initial draft',
        metadata: {},
        created_at: '2026-11-20T10:00:00Z'
      },
      {
        id: 'vvvvvvvv-2222-4222-8222-222222222222',
        document_id: docId,
        version_number: 2,
        title: 'Author Policy Document v2',
        content: 'Updated Content\nLine 1\nLine 2 Modified\nLine 3 Added',
        status: 'PUBLISHED',
        author_id: authorId,
        change_summary: 'Updated to published',
        metadata: {},
        created_at: '2026-11-20T12:00:00Z'
      }
    ];
  }

  // Factory to create mock user-scoped Supabase client simulating RLS & RPCs
  function createMockSupabaseClient(callerId, callerRole) {
    return {
      from: (table) => {
        if (table === 'documents') {
          return {
            select: (cols, opts = {}) => {
              let currentDocs = [...mockDocs];
              const builder = {
                is: (col, val) => {
                  currentDocs = currentDocs.filter(d => val === null ? d[col] === null : d[col] === val);
                  return builder;
                },
                eq: (field, value) => {
                  currentDocs = currentDocs.filter(d => d[field] === value);
                  return builder;
                },
                filter: (col, op, value) => {
                  if (col === 'metadata->>classification' && op === 'eq') {
                    currentDocs = currentDocs.filter(d => (d.metadata?.classification || (d.metadata?.type === 'WORKING_PAPER' ? 'WORKING_PAPER' : 'INTERNAL')) === value);
                  }
                  return builder;
                },
                ilike: (field, pattern) => {
                  const cleanPattern = pattern.replace(/%/g, '').toLowerCase();
                  currentDocs = currentDocs.filter(d => (d[field] || '').toLowerCase().includes(cleanPattern));
                  return builder;
                },
                order: () => builder,
                range: (from, to) => {
                  let visible = currentDocs;
                  if (callerRole !== 'ADMIN') {
                    visible = visible.filter(d => d.status === 'PUBLISHED' || d.created_by === callerId);
                  }
                  return Promise.resolve({ data: visible.slice(from, to + 1), count: visible.length, error: null });
                },
                maybeSingle: () => {
                  let visible = currentDocs;
                  if (callerRole !== 'ADMIN') {
                    visible = visible.filter(d => d.status === 'PUBLISHED' || d.created_by === callerId);
                  }
                  return Promise.resolve({ data: visible[0] || null, error: null });
                }
              };
              return builder;
            }
          };
        }

        if (table === 'document_versions') {
          return {
            select: () => ({
              eq: (field, value) => {
                const res = mockVersions.filter(v => v[field] === value);
                return {
                  order: () => Promise.resolve({ data: res, error: null }),
                  eq: (field2, value2) => {
                    const single = res.find(v => v[field2] === value2);
                    return {
                      maybeSingle: () => Promise.resolve({ data: single || null, error: null })
                    };
                  },
                  in: (field2, values) => {
                    const inRes = res.filter(v => values.includes(v[field2]));
                    return Promise.resolve({ data: inRes, error: null });
                  }
                };
              }
            })
          };
        }

        return {};
      },

      rpc: async (fnName, params) => {
        if (fnName === 'create_document_with_audit') {
          if (!params.p_title) {
            return { data: null, error: { message: 'Document title is required' } };
          }
          const newDoc = {
            id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            title: params.p_title,
            content: params.p_content || '',
            status: params.p_status || 'DRAFT',
            created_by: callerId,
            deleted_at: null,
            metadata: params.p_metadata || {},
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          };
          mockDocs.push(newDoc);
          return { data: newDoc, error: null };
        }

        if (fnName === 'update_document_with_audit') {
          const doc = mockDocs.find(d => d.id === params.p_document_id && !d.deleted_at);
          if (!doc) {
            return { data: null, error: { message: 'Document not found or has been deleted' } };
          }
          if (doc.created_by !== callerId && callerRole !== 'ADMIN') {
            return { data: null, error: { message: 'Permission denied: only document author or administrator may update this document' } };
          }
          if (params.p_title) doc.title = params.p_title;
          if (params.p_content !== null) doc.content = params.p_content;
          if (params.p_status) doc.status = params.p_status;
          if (params.p_metadata) doc.metadata = { ...(doc.metadata || {}), ...params.p_metadata };
          doc.updated_at = new Date().toISOString();
          return { data: doc, error: null };
        }

        if (fnName === 'delete_document_with_audit') {
          const doc = mockDocs.find(d => d.id === params.p_document_id);
          if (!doc) {
            return { data: null, error: { message: 'Document not found' } };
          }
          if (doc.created_by !== callerId && callerRole !== 'ADMIN') {
            return { data: null, error: { message: 'Permission denied: only document author or administrator may delete this document' } };
          }
          if (params.p_soft_delete) {
            doc.deleted_at = new Date().toISOString();
            return { data: { success: true, id: params.p_document_id, action: 'SOFT_DELETE' }, error: null };
          } else {
            if (callerRole !== 'ADMIN') {
              return { data: null, error: { message: 'Hard deletion is restricted to administrators only' } };
            }
            mockDocs = mockDocs.filter(d => d.id !== params.p_document_id);
            return { data: { success: true, id: params.p_document_id, action: 'HARD_DELETE' }, error: null };
          }
        }

        return { data: null, error: null };
      }
    };
  }

  beforeEach(() => {
    resetMockData();

    setMockUserResolver(async (token) => {
      if (token === 'author-token') {
        return {
          authUser: { id: authorId, email: 'author@example.com' },
          profile: { id: authorId, email: 'author@example.com', display_name: 'Author User', role: 'USER', status: 'ACTIVE' },
          supabase: createMockSupabaseClient(authorId, 'USER')
        };
      }
      if (token === 'admin-token') {
        return {
          authUser: { id: adminId, email: 'admin@example.com' },
          profile: { id: adminId, email: 'admin@example.com', display_name: 'Admin User', role: 'ADMIN', status: 'ACTIVE' },
          supabase: createMockSupabaseClient(adminId, 'ADMIN')
        };
      }
      if (token === 'other-user-token') {
        return {
          authUser: { id: otherUserId, email: 'other@example.com' },
          profile: { id: otherUserId, email: 'other@example.com', display_name: 'Other User', role: 'USER', status: 'ACTIVE' },
          supabase: createMockSupabaseClient(otherUserId, 'USER')
        };
      }
      if (token === 'suspended-token') {
        return {
          authUser: { id: authorId, email: 'author@example.com' },
          profile: { id: authorId, email: 'author@example.com', display_name: 'Suspended User', role: 'USER', status: 'SUSPENDED' },
          supabase: createMockSupabaseClient(authorId, 'USER')
        };
      }
      return null;
    });
  });

  describe('Authentication & Account Lifecycle Guards', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/v1/documents');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects suspended accounts with 403 FORBIDDEN', async () => {
      const res = await request(app)
        .get('/api/v1/documents')
        .set('Authorization', 'Bearer suspended-token');
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('GET /api/v1/documents', () => {
    it('returns paginated documents list for active user under RLS', async () => {
      const res = await request(app)
        .get('/api/v1/documents')
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.documents).toBeDefined();
      expect(Array.isArray(res.body.data.documents)).toBe(true);
      expect(res.body.data.pagination).toEqual({
        page: 1,
        limit: 20,
        total: expect.any(Number),
        totalPages: expect.any(Number)
      });
    });

    it('filters documents by search query', async () => {
      const res = await request(app)
        .get('/api/v1/documents?search=Policy')
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.data.documents.length).toBeGreaterThan(0);
      expect(res.body.data.documents[0].title).toMatch(/Policy/i);
    });

    it('DEFECT-02 regression: exposes classification and version without querying non-existent columns', async () => {
      const res = await request(app)
        .get('/api/v1/documents')
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      const docs = res.body.data.documents;
      expect(docs.length).toBeGreaterThan(0);
      const targetDoc = docs.find(d => d.id === docId);
      expect(targetDoc).toBeDefined();
      expect(targetDoc.classification).toBe('RESTRICTED');
      expect(targetDoc.version).toBe(1);
    });

    it('DEFECT-02 regression: correctly filters by classification using metadata jsonb query', async () => {
      const res = await request(app)
        .get('/api/v1/documents?classification=RESTRICTED')
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.data.documents.length).toBe(1);
      expect(res.body.data.documents[0].id).toBe(docId);
      expect(res.body.data.documents[0].classification).toBe('RESTRICTED');
    });
  });

  describe('GET /api/v1/documents/:id', () => {
    it('retrieves single document by valid ID', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${docId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.document.id).toBe(docId);
      expect(res.body.data.document.title).toBe('Author Policy Document');
      expect(res.body.data.document.classification).toBe('RESTRICTED');
      expect(res.body.data.document.version).toBe(1);
    });

    it('returns 404 for non-existent document UUID', async () => {
      const res = await request(app)
        .get('/api/v1/documents/99999999-9999-4999-8999-999999999999')
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('returns 422 for malformed non-UUID id parameter', async () => {
      const res = await request(app)
        .get('/api/v1/documents/not-a-valid-uuid')
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/v1/documents', () => {
    it('creates document atomically with audit RPC', async () => {
      const res = await request(app)
        .post('/api/v1/documents')
        .set('Authorization', 'Bearer author-token')
        .send({
          title: 'New Secure Policy',
          content: 'Strict compliance requirements',
          status: 'DRAFT'
        });

      expect(res.status).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.document.title).toBe('New Secure Policy');
      expect(res.body.data.document.created_by).toBe(authorId);
    });

    it('rejects creation without title with 422 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/documents')
        .set('Authorization', 'Bearer author-token')
        .send({
          content: 'Missing title'
        });

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('DEFECT-02 regression: accepts top-level classification and maps to metadata in response', async () => {
      const res = await request(app)
        .post('/api/v1/documents')
        .set('Authorization', 'Bearer author-token')
        .send({
          title: 'Classified Investigation Paper',
          content: 'Confidential findings',
          status: 'DRAFT',
          classification: 'CONFIDENTIAL'
        });

      expect(res.status).toBe(201);
      expect(res.body.data.document.title).toBe('Classified Investigation Paper');
      expect(res.body.data.document.classification).toBe('CONFIDENTIAL');
      expect(res.body.data.document.version).toBe(1);
    });
  });

  describe('PATCH /api/v1/documents/:id', () => {
    it('allows document author to update document', async () => {
      const res = await request(app)
        .patch(`/api/v1/documents/${docId}`)
        .set('Authorization', 'Bearer author-token')
        .send({
          title: 'Author Policy Document Updated',
          changeSummary: 'Updated title for annual review'
        });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.document.title).toBe('Author Policy Document Updated');
    });

    it('allows administrator to update any document', async () => {
      const res = await request(app)
        .patch(`/api/v1/documents/${docId}`)
        .set('Authorization', 'Bearer admin-token')
        .send({
          title: 'Admin Overrode Policy'
        });

      expect(res.status).toBe(200);
      expect(res.body.data.document.title).toBe('Admin Overrode Policy');
    });

    it('blocks non-author non-admin user from updating document with 403', async () => {
      const res = await request(app)
        .patch(`/api/v1/documents/${docId}`)
        .set('Authorization', 'Bearer other-user-token')
        .send({
          title: 'Malicious Overwrite Attempt'
        });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('rejects empty update body with 422 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .patch(`/api/v1/documents/${docId}`)
        .set('Authorization', 'Bearer author-token')
        .send({});

      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('DEFECT-02 regression: updates document classification in metadata and returns serialized response', async () => {
      const res = await request(app)
        .patch(`/api/v1/documents/${docId}`)
        .set('Authorization', 'Bearer author-token')
        .send({
          classification: 'TOP_SECRET'
        });

      expect(res.status).toBe(200);
      expect(res.body.data.document.classification).toBe('TOP_SECRET');
    });
  });

  describe('DELETE /api/v1/documents/:id', () => {
    it('performs soft deletion by default', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.action).toBe('SOFT_DELETE');
    });

    it('allows admin to permanently delete document with ?permanent=true', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}?permanent=true`)
        .set('Authorization', 'Bearer admin-token');

      expect(res.status).toBe(200);
      expect(res.body.data.action).toBe('HARD_DELETE');
    });

    it('blocks non-admin from permanently deleting document with 403', async () => {
      const res = await request(app)
        .delete(`/api/v1/documents/${docId}?permanent=true`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('Version History & Comparison', () => {
    it('GET /api/v1/documents/:id/versions returns version records', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${docId}/versions`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.versions.length).toBe(2);
    });

    it('GET /api/v1/documents/:id/versions/:version returns single version snapshot', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${docId}/versions/1`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.data.version.version_number).toBe(1);
    });

    it('GET /api/v1/documents/:id/versions/:v1/compare/:v2 returns structured diff', async () => {
      const res = await request(app)
        .get(`/api/v1/documents/${docId}/versions/1/compare/2`)
        .set('Authorization', 'Bearer author-token');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.data.comparison.titleChanged).toBe(true);
      expect(res.body.data.comparison.statusChanged).toBe(true);
      expect(res.body.data.comparison.contentDiff.stats.totalChanges).toBeGreaterThan(0);
    });
  });
});
