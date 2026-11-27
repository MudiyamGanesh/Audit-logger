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
const mlProcessingRoutes = require('./mlProcessing');
const anomalyRoutes = require('./anomalies');
const agentRoutes = require('./agent');
const incidentRoutes = require('./incidents');
const dashboardRoutes = require('./dashboard');
const notificationRoutes = require('./notifications');

// Mount active sub-routers
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/documents', documentRoutes);
router.use('/audit-logs', auditLogRoutes);
router.use('/ml', mlProcessingRoutes);
router.use('/anomalies', anomalyRoutes);
router.use('/agent', agentRoutes);
router.use('/incidents', incidentRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationRoutes);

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
      },
      ml: {
        processBatch: 'POST /api/v1/ml/process-batch'
      },
      anomalies: {
        list: 'GET /api/v1/anomalies'
      },
      incidents: {
        list: 'GET /api/v1/incidents',
        create: 'POST /api/v1/incidents',
        get: 'GET /api/v1/incidents/:id',
        investigate: 'POST /api/v1/incidents/:id/investigate',
        escalateFromAnomaly: 'POST /api/v1/incidents/from-anomaly/:anomalyId',
        updateStatus: 'PATCH /api/v1/incidents/:id/status',
        evidence: 'GET /api/v1/incidents/:id/evidence',
        reports: 'GET /api/v1/incidents/:id/reports',
        investigations: 'GET /api/v1/incidents/:id/investigations'
      },
      dashboard: {
        operations: 'GET /api/v1/dashboard/operations',
        stream: 'GET /api/v1/dashboard/stream',
        summary: 'GET /api/v1/dashboard/summary',
        activity: 'GET /api/v1/dashboard/activity'
      },
      notifications: {
        list: 'GET /api/v1/notifications',
        unreadCount: 'GET /api/v1/notifications/unread-count',
        markRead: 'PATCH /api/v1/notifications/:id/read',
        markAllRead: 'POST /api/v1/notifications/read-all'
      }
    }
  });
});

module.exports = router;
