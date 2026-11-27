const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser, requireAuditorOrAdmin } = require('../middleware/auth');
const { dashboardService } = require('../services/dashboardService');

const router = express.Router();

let serviceFactory = () => dashboardService;
function setServiceFactory(factory) {
  serviceFactory = factory || (() => dashboardService);
}

const activityQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).default(10)
});

// All dashboard endpoints require active authenticated AUDITOR or ADMIN
router.use(requireAuth, requireActiveUser, requireAuditorOrAdmin);

/**
 * GET /api/v1/dashboard/operations
 * Unified Operations Dashboard dataset (Phase 7):
 * - 4 Primary Platform Metrics (Audit Events Today, Active Incidents, Unreviewed Alerts, Active Investigations)
 * - Chronological bounded System Activity Feed
 * - Prioritized Needs Attention section
 * - Real Platform Health signals
 */
router.get('/operations', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const result = await service.getOperationsDashboard({ client: req.supabase });

    return res.json({
      status: 'success',
      data: result,
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/dashboard/stream
 * Server-Sent Events (SSE) live updates stream for Operations Dashboard
 */
router.get('/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });

  // Initial connection handshake
  res.write(`event: connected\ndata: ${JSON.stringify({ status: 'connected', timestamp: new Date().toISOString() })}\n\n`);

  const onUpdate = (eventPayload) => {
    try {
      res.write(`event: update\ndata: ${JSON.stringify(eventPayload)}\n\n`);
    } catch (err) {
      // client disconnected
    }
  };

  const service = serviceFactory();
  if (typeof service.on === 'function') {
    service.on('dashboard_update', onUpdate);
  }

  // 25-second keepalive heartbeat
  const heartbeat = setInterval(() => {
    try {
      res.write(`event: ping\ndata: {}\n\n`);
    } catch (err) {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    if (typeof service.off === 'function') {
      service.off('dashboard_update', onUpdate);
    } else if (typeof service.removeListener === 'function') {
      service.removeListener('dashboard_update', onUpdate);
    }
  });
});

/**
 * GET /api/v1/dashboard/summary
 * Retrieves the four essential security dashboard metrics (Phase 6 compatibility)
 */
router.get('/summary', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const result = await service.getDashboardSummary({ client: req.supabase });

    return res.json({
      status: 'success',
      data: result,
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/dashboard/activity
 * Retrieves bounded recent security activity stream (Phase 6 compatibility)
 */
router.get('/activity', validate({ query: activityQuerySchema }), async (req, res, next) => {
  try {
    const { limit } = req.query;
    const service = serviceFactory();
    const result = await service.getRecentSecurityActivity({
      limit,
      client: req.supabase
    });

    return res.json({
      status: 'success',
      data: result,
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports.setServiceFactory = setServiceFactory;
