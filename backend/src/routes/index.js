/**
 * Root API v1 Router
 * 
 * Codex F-03 / CommandCode SEC-P2A-004:
 * - Advertises ONLY routes that are actively mounted in the current implementation.
 */

const express = require('express');
const router = express.Router();

const healthRoutes = require('./health');
const authRoutes = require('./auth');
const documentRoutes = require('./documents');
const auditLogRoutes = require('./auditLogs');

// Mount active sub-routers
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/audit-logs', auditLogRoutes);

// Informational root catalog endpoint for /api/v1
router.get('/', (req, res) => {
  res.json({
    message: 'Intelligent Audit Log API v1',
    status: 'operational',
    endpoints: {
      health: '/api/v1/health',
      ready: '/api/v1/health/ready',
      auth: {
        me: '/api/v1/auth/me',
        invite: '/api/v1/auth/invite',
        activate: '/api/v1/auth/activate',
        suspend: '/api/v1/auth/suspend',
        reactivate: '/api/v1/auth/reactivate'
      },
      documents: {
        list: 'GET /api/v1/documents',
        get: 'GET /api/v1/documents/:id',
        create: 'POST /api/v1/documents',
        update: 'PATCH /api/v1/documents/:id',
        delete: 'DELETE /api/v1/documents/:id',
        versions: 'GET /api/v1/documents/:id/versions',
        version: 'GET /api/v1/documents/:id/versions/:version',
        compareVersions: 'GET /api/v1/documents/:id/versions/:v1/compare/:v2',
        attachments: 'GET /api/v1/documents/:id/attachments',
        uploadAttachment: 'POST /api/v1/documents/:id/attachments',
        downloadAttachment: 'GET /api/v1/documents/:id/attachments/:attachmentId/download',
        deleteAttachment: 'DELETE /api/v1/documents/:id/attachments/:attachmentId'
      },
      auditLogs: {
        list: 'GET /api/v1/audit-logs'
      }
    }
  });
});

module.exports = router;
