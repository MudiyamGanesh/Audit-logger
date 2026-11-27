const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser } = require('../middleware/auth');
const { notificationService } = require('../services/notificationService');

const router = express.Router();

let serviceFactory = () => notificationService;
function setServiceFactory(factory) {
  serviceFactory = factory || (() => notificationService);
}

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  unread: z.enum(['true', 'false', '1', '0']).optional(),
  category: z.enum(['CRITICAL_SECURITY', 'INVESTIGATION', 'INCIDENT_MANAGEMENT', 'SYSTEM']).optional()
});

const paramIdSchema = z.object({
  id: z.string().min(1)
});

// All notification endpoints require authenticated active user
router.use(requireAuth, requireActiveUser);

/**
 * GET /api/v1/notifications
 * Retrieves real-time prioritized, deduplicated, role-aware system notifications.
 */
router.get('/', validate({ query: listQuerySchema }), async (req, res, next) => {
  try {
    const { page, limit, unread, category } = req.query;
    const unreadOnly = unread === 'true' || unread === '1';

    const service = serviceFactory();
    const result = await service.getNotifications({
      user: req.user,
      role: req.userRole || req.user?.role,
      page,
      limit,
      unreadOnly,
      category,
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

/**
 * GET /api/v1/notifications/unread-count
 * Fast endpoint to retrieve the current unread notifications count.
 */
router.get('/unread-count', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const result = await service.getUnreadCount({
      user: req.user,
      role: req.userRole || req.user?.role,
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

/**
 * PATCH /api/v1/notifications/:id/read
 * Marks a specific notification as read.
 */
router.patch('/:id/read', validate({ params: paramIdSchema }), async (req, res, next) => {
  try {
    const { id } = req.params;
    const service = serviceFactory();
    const result = await service.markAsRead({
      user: req.user,
      notificationId: id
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

/**
 * POST /api/v1/notifications/read-all (also PATCH)
 * Marks all notifications as read for the authenticated caller.
 */
const handleMarkAllRead = async (req, res, next) => {
  try {
    const service = serviceFactory();
    const result = await service.markAllAsRead({
      user: req.user,
      role: req.userRole || req.user?.role,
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
};

router.post('/read-all', handleMarkAllRead);
router.patch('/read-all', handleMarkAllRead);

module.exports = router;
module.exports.setServiceFactory = setServiceFactory;
