const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser, requireAuditorOrAdmin } = require('../middleware/auth');
const { InternalServerError } = require('../utils/errors');
const { logger } = require('../utils/logger');

const router = express.Router();
const listSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
  userId: z.string().uuid().optional(),
  status: z.enum(['DETECTED', 'INVESTIGATING', 'CONFIRMED_INCIDENT', 'FALSE_POSITIVE', 'RESOLVED']).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional()
});

router.use(requireAuth, requireActiveUser, requireAuditorOrAdmin);

router.get('/', validate({ query: listSchema }), async (req, res, next) => {
  try {
    const { page, limit, userId, status, severity } = req.query;
    let query = req.supabase.from('anomaly_detections')
      .select('id, user_id, anomaly_score, severity, status, model_name, model_version, feature_snapshot, supporting_evidence, metadata, detected_at', { count: 'exact' });
    if (userId) query = query.eq('user_id', userId);
    if (status) query = query.eq('status', status);
    if (severity) query = query.eq('severity', severity);
    const offset = (page - 1) * limit;
    const { data, count, error } = await query.order('detected_at', { ascending: false }).order('id', { ascending: true }).range(offset, offset + limit - 1);
    if (error) {
      logger.error('Anomaly retrieval failed', { requestId: req.id, errorCode: error.code });
      throw new InternalServerError('Failed to retrieve anomaly detections');
    }
    const total = count || 0;
    return res.json({
      status: 'success',
      data: { detections: data || [], pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } },
      requestId: req.id
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
