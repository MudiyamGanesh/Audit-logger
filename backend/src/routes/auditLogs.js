/**
 * Audit Log Retrieval Routes
 * 
 * Implements Stage 5 audit retrieval APIs:
 * - Paginated audit activity inspection
 * - Multi-criteria filtering (actor, action, entity, dates, correlation ID)
 * - Strict role-based gating (AUDITOR and ADMIN only)
 * - Absolute immutability (ordinary users cannot modify or delete logs)
 */

const express = require('express');
const router = express.Router();
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser, requireAuditorOrAdmin } = require('../middleware/auth');
const {
  InternalServerError,
  MethodNotAllowedError
} = require('../utils/errors');
const { logger } = require('../utils/logger');

// Enforce authentication, active user status, and AUDITOR or ADMIN role
router.use(requireAuth);
router.use(requireActiveUser);
router.use(requireAuditorOrAdmin);

// -----------------------------------------------------------------------------
// Validation Schemas
// -----------------------------------------------------------------------------

const listAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
  actorId: z.string().uuid().optional(),
  action: z.string().trim().max(50).optional(),
  entityType: z.string().trim().max(50).optional(),
  entityId: z.string().trim().max(100).optional(),
  correlationId: z.string().trim().max(100).optional(),
  startDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional(),
  endDate: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}/)).optional()
});

// -----------------------------------------------------------------------------
// Audit Log Query Route
// -----------------------------------------------------------------------------

/**
 * GET /api/v1/audit-logs
 * Retrieves paginated and filtered activity audit logs
 */
router.get('/', validate({ query: listAuditLogsQuerySchema }), async (req, res, next) => {
  try {
    const {
      page,
      limit,
      actorId,
      action,
      entityType,
      entityId,
      correlationId,
      startDate,
      endDate
    } = req.query;

    const offset = (page - 1) * limit;

    let query = req.supabase
      .from('audit_logs')
      .select('id, actor_id, actor_email_snapshot, actor_name_snapshot, actor_role_snapshot, action, entity_type, entity_id, old_data, new_data, ip_address, user_agent, correlation_id, metadata, timestamp', { count: 'exact' });

    if (actorId) {
      query = query.eq('actor_id', actorId);
    }

    if (action) {
      query = query.eq('action', action.toUpperCase());
    }

    if (entityType) {
      query = query.eq('entity_type', entityType);
    }

    if (entityId) {
      query = query.eq('entity_id', entityId);
    }

    if (correlationId) {
      query = query.eq('correlation_id', correlationId);
    }

    if (startDate) {
      query = query.gte('timestamp', startDate);
    }

    if (endDate) {
      query = query.lte('timestamp', endDate);
    }

    query = query
      .order('timestamp', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data: logs, count, error } = await query;

    if (error) {
      logger.error('Error fetching audit logs from Supabase:', { error: error.message });
      throw new InternalServerError('Failed to retrieve audit logs');
    }

    const total = count || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    res.json({
      status: 'success',
      data: {
        auditLogs: logs || [],
        pagination: {
          page,
          limit,
          total,
          totalPages
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
