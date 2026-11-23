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
 * GET /api/v1/dashboard/summary
 * Retrieves the four essential security dashboard metrics:
 * Total Incidents, Open Incidents, Critical Incidents, Active Investigations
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
 * Retrieves bounded recent security activity stream (anomalies + sensitive audit logs)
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
