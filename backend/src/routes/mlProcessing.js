const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser, requireAuditorOrAdmin } = require('../middleware/auth');
const { createLimiter } = require('../middleware/rateLimiter');
const { MlBatchProcessor } = require('../services/mlBatchProcessor');
const { InternalServerError } = require('../utils/errors');

const router = express.Router();
const batchLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
const batchSchema = z.object({
  maxWindows: z.coerce.number().int().min(1).max(24).default(6)
}).strict();
const featuresQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
  userId: z.string().uuid().optional()
});

let processorFactory = () => new MlBatchProcessor();
function setProcessorFactory(factory) { processorFactory = factory; }

router.post('/process-batch',
  batchLimiter,
  requireAuth,
  requireActiveUser,
  requireAuditorOrAdmin,
  validate({ body: batchSchema }),
  async (req, res, next) => {
    try {
      const processor = processorFactory();
      const result = await processor.process({
        userDb: req.supabase,
        requestId: req.id,
        actorId: req.user.id,
        maxWindows: req.body.maxWindows
      });
      return res.json({ status: 'success', data: result, requestId: req.id });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/features', requireAuth, requireActiveUser, requireAuditorOrAdmin, validate({ query: featuresQuerySchema }), async (req, res, next) => {
  try {
    const { page, limit, userId } = req.query;
    let query = req.supabase.from('user_activity_features')
      .select('id, user_id, window_start, window_end, activity_counts, feature_vector, metadata, computed_at', { count: 'exact' });
    if (userId) query = query.eq('user_id', userId);
    const offset = (page - 1) * limit;
    const { data, count, error } = await query.order('window_start', { ascending: false }).order('id', { ascending: true }).range(offset, offset + limit - 1);
    if (error) throw new InternalServerError('Failed to retrieve activity features');
    const total = count || 0;
    return res.json({ status: 'success', data: { features: data || [], pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } }, requestId: req.id });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
module.exports.setProcessorFactory = setProcessorFactory;
