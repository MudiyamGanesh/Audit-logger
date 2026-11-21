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

// Mount active sub-routers
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);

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
      }
    }
  });
});

module.exports = router;
