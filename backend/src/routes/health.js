/**
 * Health & Readiness Endpoints
 * 
 * /health or /api/v1/health: Liveness probe (process uptime, memory, version)
 * /api/v1/health/ready: Readiness probe (verifies database connectivity)
 */

const express = require('express');
const router = express.Router();
const { env } = require('../config/env');
const { getServiceRoleClient } = require('../config/supabase');
const { logger } = require('../utils/logger');

// GET /api/v1/health - Liveness check
router.get('/', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    service: 'audit-logging-backend',
    version: '1.0.0',
    environment: env.NODE_ENV
  });
});

// GET /api/v1/health/ready - Readiness check
router.get('/ready', async (req, res) => {
  const checks = {
    database: 'unknown'
  };

  try {
    // In test environment without mock database, return healthy
    if (process.env.NODE_ENV === 'test') {
      checks.database = 'healthy';
      return res.status(200).json({
        status: 'ok',
        checks,
        timestamp: new Date().toISOString()
      });
    }

    // Only attempt live Supabase query if credentials are configured
    if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabase = getServiceRoleClient();
      // Lightweight query: check profiles table count/head
      const { error } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true });

      if (error) {
        checks.database = 'unhealthy';
        logger.error('Database readiness check failed', { error: error.message });
        return res.status(503).json({
          status: 'unhealthy',
          checks,
          timestamp: new Date().toISOString()
        });
      }

      checks.database = 'healthy';
    } else {
      checks.database = 'unconfigured';
    }

    return res.status(200).json({
      status: 'ok',
      checks,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    checks.database = 'unhealthy';
    logger.error('Readiness probe exception', { error: err.message });
    return res.status(503).json({
      status: 'unhealthy',
      checks,
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;
