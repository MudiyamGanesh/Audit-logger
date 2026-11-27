/**
 * Health & Readiness Endpoints
 * 
 * Codex F-03 / CommandCode SEC-P2A-003 & SEC-P2A-004:
 * - /health or /api/v1/health: Liveness probe. In production, minimizes returned metadata.
 * - /api/v1/health/ready: Readiness probe. Tests database reachability using the UNPRIVILEGED
 *   anon client (getAnonClient) instead of the privileged service-role client.
 */

const express = require('express');
const router = express.Router();
const { env } = require('../config/env');
const { getAnonClient } = require('../config/supabase');
const { logger } = require('../utils/logger');

// GET /api/v1/health - Liveness check
router.get('/', (req, res) => {
  const isProduction = process.env.NODE_ENV === 'production' || env.NODE_ENV === 'production';

  if (isProduction) {
    return res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString()
    });
  }

  return res.status(200).json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    service: 'audit-logging-backend',
    version: '1.0.0',
    environment: env.NODE_ENV
  });
});

// GET /api/v1/health/ready - Readiness check using unprivileged client
router.get('/ready', async (req, res) => {
  const checks = {
    database: 'unknown'
  };

  try {
    if (process.env.NODE_ENV === 'test') {
      checks.database = 'healthy';
      return res.status(200).json({
        status: 'ok',
        checks,
        timestamp: new Date().toISOString()
      });
    }

    // Verify database connectivity using the unprivileged anon client
    if (env.SUPABASE_URL && env.SUPABASE_ANON_KEY) {
      const anonClient = getAnonClient();
      // Lightweight unprivileged query against profiles (or PostgREST root ping)
      const { error } = await anonClient
        .from('profiles')
        .select('id', { count: 'exact', head: true });

      // Note: With RLS enabled on profiles, unauthenticated anon head select returns 200/count=0 with no error,
      // which confirms the database and PostgREST are reachable and responding.
      if (error && error.code !== 'PGRST116') {
        checks.database = 'unhealthy';
        logger.error('Public readiness probe failed', { error: error.message });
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
