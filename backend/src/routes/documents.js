/**
 * Document Management & Version History Routes
 * 
 * Implements Phase 2C document lifecycle endpoints:
 * - CRUD operations backed by atomic PostgreSQL audit RPCs
 * - Immutable document revision history and structured version comparison
 * - Private attachment management and short-lived signed URLs
 */

const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser } = require('../middleware/auth');
const {
  BadRequestError,
  NotFoundError,
  ForbiddenError,
  ValidationError,
  InternalServerError
} = require('../utils/errors');
const { logger } = require('../utils/logger');
const { computeTextDiff } = require('../utils/diff');
const { getServiceRoleClient } = require('../config/supabase');

// Test harness hook for audit client failure injection / verification
let testAuditClient = null;
function setTestAuditClient(client) {
  testAuditClient = client;
}

function getAuditLoggingClient(req) {
  if (testAuditClient) {
    return testAuditClient;
  }
  if (process.env.NODE_ENV === 'test' && req.supabase && typeof req.supabase.rpc === 'function') {
    return req.supabase;
  }
  return getServiceRoleClient();
}

// All document routes require authenticated and active user context
router.use(requireAuth);
router.use(requireActiveUser);

// -----------------------------------------------------------------------------
// Validation Schemas
// -----------------------------------------------------------------------------

const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid document ID format')
});

const listDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED']).optional(),
  classification: z.string().trim().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  includeDeleted: z.enum(['true', 'false']).optional().transform(v => v === 'true')
});

const createDocumentSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255, 'Title must not exceed 255 characters').trim(),
  content: z.string().optional().default(''),
  status: z.enum(['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED']).optional().default('DRAFT'),
  classification: z.string().trim().max(100).optional(),
  metadata: z.record(z.any()).optional().default({})
});

const updateDocumentSchema = z.object({
  title: z.string().min(1).max(255).trim().optional(),
  content: z.string().optional(),
  status: z.enum(['DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED']).optional(),
  classification: z.string().trim().max(100).optional(),
  changeSummary: z.string().max(500).optional(),
  metadata: z.record(z.any()).optional()
}).refine(data => {
  return data.title !== undefined ||
         data.content !== undefined ||
         data.status !== undefined ||
         data.classification !== undefined ||
         data.metadata !== undefined;
}, { message: 'At least one field (title, content, status, classification, or metadata) must be provided for update' });

const deleteDocumentQuerySchema = z.object({
  permanent: z.enum(['true', 'false']).optional().transform(v => v === 'true')
});

const versionParamSchema = z.object({
  id: z.string().uuid('Invalid document ID format'),
  version: z.coerce.number().int().positive('Version must be a positive integer')
});

const compareVersionsParamSchema = z.object({
  id: z.string().uuid('Invalid document ID format'),
  v1: z.coerce.number().int().positive('v1 must be a positive integer'),
  v2: z.coerce.number().int().positive('v2 must be a positive integer')
});

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg'
];

const uploadAttachmentSchema = z.object({
  filename: z.string().min(1, 'Filename is required').max(255),
  mimeType: z.string().refine(val => ALLOWED_MIME_TYPES.includes(val), {
    message: `Unsupported MIME type. Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`
  }),
  fileSize: z.coerce.number().int().positive().max(52428800, 'File size exceeds maximum 50MB limit'),
  fileData: z.string().optional(), // Base64 encoded file payload (optional for metadata-first registration)
  checksum: z.string().max(64).optional(),
  metadata: z.record(z.any()).optional().default({})
});

const attachmentParamSchema = z.object({
  id: z.string().uuid('Invalid document ID format'),
  attachmentId: z.string().uuid('Invalid attachment ID format')
});

// -----------------------------------------------------------------------------
// Helper: Map Database / RPC Errors to Application Errors
// -----------------------------------------------------------------------------
function mapRpcError(err, defaultAction = 'perform operation') {
  const msg = err.message || '';
  if (/not found|has been deleted/i.test(msg)) {
    return new NotFoundError('Document not found');
  }
  if (/Permission denied/i.test(msg)) {
    return new ForbiddenError('Access forbidden: insufficient permissions for this document');
  }
  if (/restricted to administrators/i.test(msg)) {
    return new ForbiddenError('Hard deletion is restricted to administrators only');
  }
  if (/title is required/i.test(msg)) {
    return new BadRequestError('Document title is required');
  }
  if (/Account is not active/i.test(msg)) {
    return new ForbiddenError('Account is not active');
  }
  logger.error(`Database RPC error during ${defaultAction}:`, { error: msg });
  return new InternalServerError(`Failed to ${defaultAction}`);
}

// -----------------------------------------------------------------------------
// Document Serialization Helper
// -----------------------------------------------------------------------------

/**
 * Maps database document entity to client response contract.
 * Derives classification and version from document metadata / versions
 * to ensure backward compatibility without referencing non-existent columns.
 */
function serializeDocument(doc) {
  if (!doc) return null;
  const metadata = (doc.metadata && typeof doc.metadata === 'object') ? doc.metadata : {};
  const classification = metadata.classification || (metadata.type === 'WORKING_PAPER' ? 'WORKING_PAPER' : 'INTERNAL');
  const version = metadata.version || (doc.version_number !== undefined ? doc.version_number : 1);
  return {
    ...doc,
    classification,
    version
  };
}

// -----------------------------------------------------------------------------
// Document CRUD Routes
// -----------------------------------------------------------------------------

/**
 * GET /api/v1/documents
 * Lists documents accessible to caller under PostgreSQL RLS
 */
router.get('/', validate({ query: listDocumentsQuerySchema }), async (req, res, next) => {
  try {
    const { page, limit, status, classification, search, includeDeleted } = req.query;
    const offset = (page - 1) * limit;

    let query = req.supabase
      .from('documents')
      .select('id, title, content, status, created_by, deleted_at, metadata, created_at, updated_at', { count: 'exact' });

    // Handle soft-deletion filter: only admins can inspect soft-deleted documents
    if (req.user.role === 'ADMIN' && includeDeleted) {
      // Admin requested all documents, including deleted
    } else {
      query = query.is('deleted_at', null);
    }

    if (status) {
      query = query.eq('status', status);
    }

    if (classification) {
      // Safely filter on jsonb metadata rather than non-existent top-level column
      query = query.filter('metadata->>classification', 'eq', classification);
    }

    if (search) {
      query = query.ilike('title', `%${search}%`);
    }

    query = query
      .order('updated_at', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data: documents, count, error } = await query;

    if (error) {
      logger.error('Error fetching documents from Supabase:', { error: error.message });
      throw new InternalServerError('Failed to retrieve documents');
    }

    const total = count || 0;
    const totalPages = Math.ceil(total / limit) || 1;
    const serializedDocuments = (documents || []).map(serializeDocument);

    res.json({
      status: 'success',
      data: {
        documents: serializedDocuments,
        pagination: {
          page,
          limit,
          total,
          totalPages
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/documents/:id
 * Retrieves a single document by UUID
 */
router.get('/:id', validate({ params: uuidParamSchema }), async (req, res, next) => {
  try {
    const { id } = req.params;

    const { data: document, error } = await req.supabase
      .from('documents')
      .select('id, title, content, status, created_by, deleted_at, metadata, created_at, updated_at')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) {
      logger.error('Error fetching document by ID:', { id, error: error.message });
      throw new InternalServerError('Failed to retrieve document');
    }

    if (!document) {
      throw new NotFoundError('Document not found');
    }

    res.json({
      status: 'success',
      data: {
        document: serializeDocument(document)
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/documents
 * Creates a new document via transactional PostgreSQL RPC with guaranteed audit logging
 */
router.post('/', validate({ body: createDocumentSchema }), async (req, res, next) => {
  try {
    const { title, content, status, classification, metadata: userMetadata } = req.body;
    const metadata = { ...(userMetadata || {}) };
    if (classification) {
      metadata.classification = classification;
    }

    const { data: newDoc, error } = await req.supabase.rpc('create_document_with_audit', {
      p_title: title,
      p_content: content || '',
      p_status: status || 'DRAFT',
      p_metadata: metadata,
      p_ip_address: req.ip || null,
      p_user_agent: req.get('user-agent') || null,
      p_correlation_id: req.id || null
    });

    if (error) {
      throw mapRpcError(error, 'create document');
    }

    res.status(201).json({
      status: 'success',
      message: 'Document created successfully.',
      data: {
        document: serializeDocument(newDoc)
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/v1/documents/:id
 * Updates an existing document via transactional PostgreSQL RPC with revision tracking
 */
router.patch(
  '/:id',
  validate({ params: uuidParamSchema, body: updateDocumentSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { title, content, status, classification, changeSummary, metadata: userMetadata } = req.body;
      let metadata = userMetadata;
      if (classification !== undefined) {
        metadata = { ...(userMetadata || {}), classification };
      }

      const { data: updatedDoc, error } = await req.supabase.rpc('update_document_with_audit', {
        p_document_id: id,
        p_title: title || null,
        p_content: content !== undefined ? content : null,
        p_status: status || null,
        p_change_summary: changeSummary || null,
        p_metadata: metadata || null,
        p_ip_address: req.ip || null,
        p_user_agent: req.get('user-agent') || null,
        p_correlation_id: req.id || null
      });

      if (error) {
        throw mapRpcError(error, 'update document');
      }

      res.json({
        status: 'success',
        message: 'Document updated successfully.',
        data: {
          document: serializeDocument(updatedDoc)
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/v1/documents/:id
 * Deletes document via transactional RPC (soft delete by default, permanent delete for Admin only)
 */
router.delete(
  '/:id',
  validate({ params: uuidParamSchema, query: deleteDocumentQuerySchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { permanent } = req.query;

      if (permanent && req.user.role !== 'ADMIN') {
        throw new ForbiddenError('Hard deletion is restricted to administrators only');
      }

      // If hard deletion (permanent === true), clean up Storage objects to prevent orphans
      if (permanent) {
        try {
          const { data: attachments } = await req.supabase
            .from('document_attachments')
            .select('storage_path, bucket_id')
            .eq('document_id', id);

          if (attachments && attachments.length > 0) {
            const paths = attachments.map(a => a.storage_path).filter(Boolean);
            if (paths.length > 0 && req.supabase.storage?.from) {
              await req.supabase.storage
                .from('document-attachments')
                .remove(paths);
            }
          }
        } catch (storageErr) {
          logger.warn('Failed to clean up attachments from storage during hard delete:', { error: storageErr.message });
        }
      }

      const { data: result, error } = await req.supabase.rpc('delete_document_with_audit', {
        p_document_id: id,
        p_soft_delete: !permanent,
        p_ip_address: req.ip || null,
        p_user_agent: req.get('user-agent') || null,
        p_correlation_id: req.id || null
      });

      if (error) {
        throw mapRpcError(error, 'delete document');
      }

      res.json({
        status: 'success',
        message: permanent ? 'Document permanently deleted.' : 'Document soft-deleted successfully.',
        data: result
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /api/v1/documents/:id/restore
 * Restores a soft-deleted document (restricted to author or administrator)
 */
router.post(
  '/:id/restore',
  validate({ params: uuidParamSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const callerId = req.user.id;
      const isAdmin = req.user.role === 'ADMIN';

      // 1. Fetch document including soft-deleted state
      const { data: doc, error: fetchError } = await req.supabase
        .from('documents')
        .select('id, title, created_by, deleted_at')
        .eq('id', id)
        .maybeSingle();

      if (fetchError || !doc) {
        throw new NotFoundError('Document not found');
      }

      if (!doc.deleted_at) {
        throw new BadRequestError('Document is not deleted');
      }

      // 2. Author or Admin permission check
      if (doc.created_by !== callerId && !isAdmin) {
        throw new ForbiddenError('Only the document author or an administrator may restore this document');
      }

      // 3. Clear soft-deletion timestamps
      const { data: restoredDoc, error: updateError } = await req.supabase
        .from('documents')
        .update({
          deleted_at: null,
          deleted_by: null,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (updateError) {
        logger.error('Failed to restore document in database:', { id, error: updateError.message });
        throw new InternalServerError('Failed to restore document');
      }

      // 4. Record audit event
      const auditClient = getAuditLoggingClient(req);
      try {
        await auditClient.rpc('log_audit_event', {
          p_action: 'RESTORE',
          p_entity_type: 'documents',
          p_entity_id: id,
          p_old_data: { deleted_at: doc.deleted_at },
          p_new_data: { deleted_at: null },
          p_metadata: { restored_by: callerId },
          p_ip_address: req.ip || null,
          p_user_agent: req.get('user-agent') || null,
          p_correlation_id: req.id || null,
          p_actor_id: callerId
        });
      } catch (auditErr) {
        logger.warn('Failed to record audit log for document restoration:', { id, error: auditErr.message });
      }

      res.json({
        status: 'success',
        message: 'Document restored successfully.',
        data: {
          document: restoredDoc
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

// -----------------------------------------------------------------------------
// Document Version History Routes
// -----------------------------------------------------------------------------

/**
 * GET /api/v1/documents/:id/versions
 * Retrieves revision history for a document
 */
router.get('/:id/versions', validate({ params: uuidParamSchema }), async (req, res, next) => {
  try {
    const { id } = req.params;

    // Verify parent document access under RLS
    const { data: parentDoc, error: docError } = await req.supabase
      .from('documents')
      .select('id, title')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (docError) {
      logger.error('Error verifying parent document access:', { id, error: docError.message });
      throw new InternalServerError('Failed to retrieve version history');
    }

    if (!parentDoc) {
      throw new NotFoundError('Document not found');
    }

    const { data: versions, error: verError } = await req.supabase
      .from('document_versions')
      .select('id, document_id, version_number, title, content, status, author_id, change_summary, metadata, created_at')
      .eq('document_id', id)
      .order('version_number', { ascending: false });

    if (verError) {
      logger.error('Error fetching document versions:', { id, error: verError.message });
      throw new InternalServerError('Failed to retrieve version history');
    }

    res.json({
      status: 'success',
      data: {
        documentId: id,
        versions: versions || []
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/documents/:id/versions/:version
 * Retrieves a specific historical snapshot of a document
 */
router.get('/:id/versions/:version', validate({ params: versionParamSchema }), async (req, res, next) => {
  try {
    const { id, version } = req.params;

    const { data: ver, error } = await req.supabase
      .from('document_versions')
      .select('id, document_id, version_number, title, content, status, author_id, change_summary, metadata, created_at')
      .eq('document_id', id)
      .eq('version_number', version)
      .maybeSingle();

    if (error) {
      logger.error('Error fetching document version:', { id, version, error: error.message });
      throw new InternalServerError('Failed to retrieve version');
    }

    if (!ver) {
      throw new NotFoundError(`Version ${version} not found for this document`);
    }

    res.json({
      status: 'success',
      data: {
        version: ver
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/v1/documents/:id/versions/:v1/compare/:v2
 * Computes structured delta between two document revisions
 */
router.get(
  '/:id/versions/:v1/compare/:v2',
  validate({ params: compareVersionsParamSchema }),
  async (req, res, next) => {
    try {
      const { id, v1, v2 } = req.params;

      const { data: versions, error } = await req.supabase
        .from('document_versions')
        .select('version_number, title, content, status, author_id, created_at')
        .eq('document_id', id)
        .in('version_number', [v1, v2]);

      if (error) {
        logger.error('Error fetching versions for comparison:', { id, v1, v2, error: error.message });
        throw new InternalServerError('Failed to compare versions');
      }

      const versionA = versions?.find(v => v.version_number === v1);
      const versionB = versions?.find(v => v.version_number === v2);

      if (!versionA) {
        throw new NotFoundError(`Version ${v1} not found for this document`);
      }
      if (!versionB) {
        throw new NotFoundError(`Version ${v2} not found for this document`);
      }

      const diff = computeTextDiff(versionA.content || '', versionB.content || '');

      res.json({
        status: 'success',
        data: {
          documentId: id,
          comparison: {
            fromVersion: {
              versionNumber: versionA.version_number,
              title: versionA.title,
              status: versionA.status,
              createdAt: versionA.created_at
            },
            toVersion: {
              versionNumber: versionB.version_number,
              title: versionB.title,
              status: versionB.status,
              createdAt: versionB.created_at
            },
            titleChanged: versionA.title !== versionB.title,
            statusChanged: versionA.status !== versionB.status,
            contentDiff: diff
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

// -----------------------------------------------------------------------------
// Private Attachment Management Routes
// -----------------------------------------------------------------------------

/**
 * GET /api/v1/documents/:id/attachments
 * Lists metadata for all attachments of a document
 */
router.get('/:id/attachments', validate({ params: uuidParamSchema }), async (req, res, next) => {
  try {
    const { id } = req.params;

    // Verify parent document exists and is accessible
    const { data: parentDoc, error: docError } = await req.supabase
      .from('documents')
      .select('id')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (docError) {
      logger.error('Error verifying parent document for attachments:', { id, error: docError.message });
      throw new InternalServerError('Failed to retrieve attachments');
    }

    if (!parentDoc) {
      throw new NotFoundError('Document not found');
    }

    const { data: attachments, error: attError } = await req.supabase
      .from('document_attachments')
      .select('id, document_id, bucket_id, storage_path, filename, mime_type, file_size, checksum, uploader_id, uploaded_at')
      .eq('document_id', id)
      .order('uploaded_at', { ascending: false });

    if (attError) {
      logger.error('Error fetching document attachments:', { id, error: attError.message });
      throw new InternalServerError('Failed to retrieve attachments');
    }

    res.json({
      status: 'success',
      data: {
        documentId: id,
        attachments: attachments || []
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/v1/documents/:id/attachments
 * Uploads an attachment to the private Storage bucket and registers its metadata
 */
router.post(
  '/:id/attachments',
  validate({ params: uuidParamSchema, body: uploadAttachmentSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { filename, mimeType, fileSize, fileData, checksum, metadata } = req.body;

      // 1. Verify parent document exists and caller has write permission
      const { data: doc, error: docError } = await req.supabase
        .from('documents')
        .select('id, created_by, status')
        .eq('id', id)
        .is('deleted_at', null)
        .maybeSingle();

      if (docError || !doc) {
        throw new NotFoundError('Document not found');
      }

      if ((!doc.created_by || doc.created_by !== req.user.id) && req.user.role !== 'ADMIN') {
        throw new ForbiddenError('Access forbidden: only document author or administrator may add attachments');
      }

      // 2. Sanitize filename to prevent directory traversal
      const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const attachmentId = crypto.randomUUID();
      const storagePath = `${id}/${attachmentId}_${safeFilename}`;
      let uploadedToStorage = false;

      // 3. Upload file to private Supabase Storage if fileData is provided
      if (fileData) {
        const fileBuffer = Buffer.from(fileData, 'base64');
        if (fileBuffer.length > 52428800) {
          throw new BadRequestError('Uploaded binary data exceeds 50MB limit');
        }

        if (req.supabase.storage?.from) {
          const { error: storageError } = await req.supabase.storage
            .from('document-attachments')
            .upload(storagePath, fileBuffer, {
              contentType: mimeType,
              upsert: false
            });

          if (storageError) {
            logger.error('Supabase Storage upload error:', { storagePath, error: storageError.message });
            throw new InternalServerError('Failed to upload file to storage');
          }
          uploadedToStorage = true;
        }
      }

      // 4. Persist metadata in public.document_attachments
      const { data: attachmentRecord, error: dbError } = await req.supabase
        .from('document_attachments')
        .insert({
          id: attachmentId,
          document_id: id,
          bucket_id: 'document-attachments',
          storage_path: storagePath,
          filename: safeFilename,
          mime_type: mimeType,
          file_size: fileSize,
          checksum: checksum || null,
          uploader_id: req.user.id,
          metadata: metadata || {}
        })
        .select()
        .single();

      if (dbError) {
        logger.error('Error inserting document attachment record:', { error: dbError.message });
        if (uploadedToStorage && req.supabase.storage?.from) {
          try {
            await req.supabase.storage.from('document-attachments').remove([storagePath]);
          } catch (compErr) {
            logger.error('Compensating storage cleanup failed:', { storagePath, error: compErr.message });
          }
        }
        throw new InternalServerError('Failed to save attachment metadata');
      }

      // 5. Record lifecycle audit event via privileged service role client with verified actor
      const auditClient = getAuditLoggingClient(req);
      const { error: auditError } = await auditClient.rpc('log_audit_event', {
        p_action: 'ATTACHMENT_UPLOAD',
        p_entity_type: 'document_attachments',
        p_entity_id: attachmentId,
        p_old_data: null,
        p_new_data: {
          document_id: id,
          filename: safeFilename,
          file_size: fileSize,
          mime_type: mimeType,
          storage_path: storagePath
        },
        p_metadata: { document_id: id },
        p_ip_address: req.ip || null,
        p_user_agent: req.get('user-agent') || null,
        p_correlation_id: req.id || null,
        p_actor_id: req.user.id // Verified from JWT, never client-supplied
      });

      if (auditError) {
        logger.error('Failed to log attachment upload audit event:', { error: auditError.message });
        // Compensating cleanup: delete metadata row and remove storage file
        try {
          await req.supabase.from('document_attachments').delete().eq('id', attachmentId);
        } catch (dbCompErr) {
          logger.error('Compensating DB cleanup failed:', { attachmentId, error: dbCompErr.message });
        }
        if (uploadedToStorage && req.supabase.storage?.from) {
          try {
            await req.supabase.storage.from('document-attachments').remove([storagePath]);
          } catch (compErr) {
            logger.error('Compensating storage cleanup failed after audit error:', { storagePath, error: compErr.message });
          }
        }
        throw new InternalServerError('Failed to record attachment upload audit log');
      }

      res.status(201).json({
        status: 'success',
        message: 'Attachment uploaded successfully.',
        data: {
          attachment: attachmentRecord
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /api/v1/documents/:id/attachments/:attachmentId/download
 * Generates a short-lived signed URL for authorized attachment download
 */
router.get(
  '/:id/attachments/:attachmentId/download',
  validate({ params: attachmentParamSchema }),
  async (req, res, next) => {
    try {
      const { id, attachmentId } = req.params;

      // 1. Fetch attachment record under RLS
      const { data: attachment, error: attError } = await req.supabase
        .from('document_attachments')
        .select('id, document_id, bucket_id, storage_path, filename')
        .eq('id', attachmentId)
        .eq('document_id', id)
        .maybeSingle();

      if (attError || !attachment) {
        throw new NotFoundError('Attachment not found');
      }

      // 2. Validate storage path to prevent path traversal
      if (!attachment.storage_path.startsWith(`${id}/`)) {
        logger.warn('Path traversal attempt detected in attachment storage_path:', {
          attachmentId,
          storagePath: attachment.storage_path
        });
        throw new ForbiddenError('Invalid storage path');
      }

      // 3. Generate short-lived signed URL (300 seconds / 5 minutes expiration)
      const expiresIn = 300;
      const { data: signedData, error: signError } = await req.supabase.storage
        .from(attachment.bucket_id || 'document-attachments')
        .createSignedUrl(attachment.storage_path, expiresIn);

      if (signError || !signedData?.signedUrl) {
        logger.error('Error generating signed download URL:', { error: signError?.message });
        throw new InternalServerError('Failed to generate download URL');
      }

      res.json({
        status: 'success',
        data: {
          attachmentId: attachment.id,
          filename: attachment.filename,
          signedUrl: signedData.signedUrl,
          expiresIn
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /api/v1/documents/:id/attachments/:attachmentId
 * Deletes attachment file from Storage and removes metadata record
 */
router.delete(
  '/:id/attachments/:attachmentId',
  validate({ params: attachmentParamSchema }),
  async (req, res, next) => {
    try {
      const { id, attachmentId } = req.params;

      // 1. Fetch attachment record
      const { data: attachment, error: attError } = await req.supabase
        .from('document_attachments')
        .select('id, document_id, bucket_id, storage_path, filename, uploader_id')
        .eq('id', attachmentId)
        .eq('document_id', id)
        .maybeSingle();

      if (attError || !attachment) {
        throw new NotFoundError('Attachment not found');
      }

      // 2. Authorization: parent document author or Admin only (NOT third-party uploader)
      const { data: doc, error: docError } = await req.supabase
        .from('documents')
        .select('created_by')
        .eq('id', id)
        .maybeSingle();

      if (docError || !doc) {
        throw new NotFoundError('Document not found');
      }

      const isAuthorized = (doc.created_by && doc.created_by === req.user.id) || req.user.role === 'ADMIN';
      if (!isAuthorized) {
        throw new ForbiddenError('Access forbidden: only document author or administrator may delete attachments');
      }

      // 3. Delete from Supabase Storage first to prevent orphaned files
      if (req.supabase.storage?.from) {
        let storageError = null;
        try {
          const res = await req.supabase.storage
            .from(attachment.bucket_id || 'document-attachments')
            .remove([attachment.storage_path]);
          storageError = res?.error || null;
        } catch (err) {
          storageError = err;
        }

        if (storageError) {
          const msg = (storageError.message || '').toLowerCase();
          const status = storageError.statusCode || storageError.status;
          const isNotFound = status === 404 || status === '404' ||
            msg.includes('not found') || msg.includes('does not exist') || msg.includes('nosuchkey');

          if (isNotFound) {
            // Missing Storage object is safe to treat as already removed; proceed with metadata cleanup
            logger.info('Attachment storage object already missing, proceeding with metadata deletion:', {
              storagePath: attachment.storage_path
            });
          } else {
            // Genuine Storage service failure: abort operation, preserve DB metadata and throw error
            logger.error('Failed to delete attachment from storage:', {
              storagePath: attachment.storage_path,
              error: storageError.message
            });
            throw new InternalServerError('Failed to delete attachment file from storage');
          }
        }
      }

      // 4. Delete metadata row
      const { error: deleteError } = await req.supabase
        .from('document_attachments')
        .delete()
        .eq('id', attachmentId);

      if (deleteError) {
        logger.error('Error deleting attachment record:', { error: deleteError.message });
        throw new InternalServerError('Failed to delete attachment record');
      }

      // 5. Record audit log via privileged service role client with verified actor
      const auditClient = getAuditLoggingClient(req);
      const { error: auditError } = await auditClient.rpc('log_audit_event', {
        p_action: 'ATTACHMENT_DELETE',
        p_entity_type: 'document_attachments',
        p_entity_id: attachmentId,
        p_old_data: {
          document_id: id,
          filename: attachment.filename,
          storage_path: attachment.storage_path
        },
        p_new_data: null,
        p_metadata: { document_id: id },
        p_ip_address: req.ip || null,
        p_user_agent: req.get('user-agent') || null,
        p_correlation_id: req.id || null,
        p_actor_id: req.user.id // Verified from JWT, never client-supplied
      });

      if (auditError) {
        logger.error('Failed to log attachment deletion audit event:', { error: auditError.message });
        throw new InternalServerError('Failed to record attachment deletion audit log');
      }

      res.json({
        status: 'success',
        message: 'Attachment deleted successfully.',
        data: {
          attachmentId,
          documentId: id
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

router.setTestAuditClient = setTestAuditClient;
module.exports = router;
