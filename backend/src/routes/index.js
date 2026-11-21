/**
 * Root API v1 Router
 * 
 * Mounts all v1 sub-routers under /api/v1
 */

const express = require('express');
const router = express.Router();

const healthRoutes = require('./health');

// Mount sub-routers
router.use('/health', healthRoutes);

// Informational root endpoint for /api/v1
router.get('/', (req, res) => {
  res.json({
    message: 'Intelligent Audit Log API v1',
    status: 'operational',
    documentation: '/api/v1/docs',
    endpoints: {
      health: '/api/v1/health',
      ready: '/api/v1/health/ready',
      auth: '/api/v1/auth',
      documents: '/api/v1/documents',
      auditLogs: '/api/v1/audit-logs',
      attachments: '/api/v1/attachments'
    }
  });
});

module.exports = router;
