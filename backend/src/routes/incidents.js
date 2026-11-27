const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser, requireAuditorOrAdmin } = require('../middleware/auth');
const { incidentInvestigationService } = require('../services/incidentInvestigationService');
const { BadRequestError } = require('../utils/errors');
const { logger } = require('../utils/logger');

const router = express.Router();

let serviceFactory = () => incidentInvestigationService;
function setServiceFactory(factory) {
  serviceFactory = factory || (() => incidentInvestigationService);
}

const listIncidentsSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
  status: z.enum(['OPEN', 'IN_INVESTIGATION', 'CONTAINED', 'RESOLVED', 'CLOSED']).optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  category: z.enum([
    'UNAUTHORIZED_ACCESS',
    'DATA_EXFILTRATION',
    'SUSPICIOUS_MUTATION',
    'PRIVILEGE_ABUSE',
    'RATE_ANOMALY',
    'OTHER'
  ]).optional(),
  assignedTo: z.string().uuid().optional()
});

const createIncidentSchema = z.object({
  title: z.string().min(3).max(255),
  description: z.string().min(5),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  category: z.enum([
    'UNAUTHORIZED_ACCESS',
    'DATA_EXFILTRATION',
    'SUSPICIOUS_MUTATION',
    'PRIVILEGE_ABUSE',
    'RATE_ANOMALY',
    'OTHER'
  ]),
  assignedTo: z.string().uuid().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().default({})
});

const updateStatusSchema = z.object({
  status: z.enum(['OPEN', 'IN_INVESTIGATION', 'CONTAINED', 'RESOLVED', 'CLOSED']),
  reason: z.string().max(500).optional()
});

const escalateSchema = z.object({
  title: z.string().max(255).optional(),
  description: z.string().optional(),
  category: z.enum([
    'UNAUTHORIZED_ACCESS',
    'DATA_EXFILTRATION',
    'SUSPICIOUS_MUTATION',
    'PRIVILEGE_ABUSE',
    'RATE_ANOMALY',
    'OTHER'
  ]).optional()
});

// All incident endpoints require active authenticated AUDITOR or ADMIN
router.use(requireAuth, requireActiveUser, requireAuditorOrAdmin);

/**
 * GET /api/v1/incidents
 * List incidents with pagination and filters
 */
router.get('/', validate({ query: listIncidentsSchema }), async (req, res, next) => {
  try {
    const { page, limit, status, severity, category, assignedTo } = req.query;
    const service = serviceFactory();
    const result = await service.listIncidents({
      page,
      limit,
      status,
      severity,
      category,
      assignedTo,
      userRole: req.user.role,
      userId: req.user.id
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
 * POST /api/v1/incidents
 * Create a new incident
 */
router.post('/', validate({ body: createIncidentSchema }), async (req, res, next) => {
  try {
    const { title, description, severity, category, assignedTo, metadata } = req.body;
    const service = serviceFactory();
    const incident = await service.createIncident({
      title,
      description,
      severity,
      category,
      assignedTo,
      metadata,
      user: req.user
    });

    return res.status(201).json({
      status: 'success',
      data: { incident },
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/incidents/from-anomaly/:anomalyId
 * Escalate an existing anomaly detection into an incident
 */
router.post('/from-anomaly/:anomalyId', validate({ body: escalateSchema }), async (req, res, next) => {
  try {
    const { anomalyId } = req.params;
    const { title, description, category } = req.body;
    const service = serviceFactory();

    const incident = await service.escalateAnomalyToIncident({
      anomalyId,
      user: req.user,
      title,
      description,
      category
    });

    return res.status(201).json({
      status: 'success',
      data: { incident },
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/incidents/:id
 * Retrieve single incident details with evidence, runs, reports, and status history
 */
router.get('/:id', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const incident = await service.getIncidentById({
      incidentId: req.params.id
    });

    return res.json({
      status: 'success',
      data: { incident },
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/incidents/:id/investigate
 * Trigger LangGraph AI investigation pipeline for this incident
 */
router.post('/:id/investigate', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const result = await service.runInvestigation({
      incidentId: req.params.id,
      user: req.user,
      correlationId: req.id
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
 * PATCH /api/v1/incidents/:id/status
 * Transition incident status (with audit trail in incident_status_history)
 */
router.patch('/:id/status', validate({ body: updateStatusSchema }), async (req, res, next) => {
  try {
    const { status, reason } = req.body;
    const service = serviceFactory();
    const updated = await service.updateIncidentStatus({
      incidentId: req.params.id,
      status,
      reason,
      user: req.user
    });

    return res.json({
      status: 'success',
      data: { incident: updated },
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/incidents/:id/evidence
 * Retrieve linked evidence for an incident
 */
router.get('/:id/evidence', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const incident = await service.getIncidentById({
      incidentId: req.params.id
    });

    return res.json({
      status: 'success',
      data: { evidence: incident.evidence || [] },
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/incidents/:id/reports
 * Retrieve forensic reports generated for an incident
 */
router.get('/:id/reports', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const incident = await service.getIncidentById({
      incidentId: req.params.id
    });

    return res.json({
      status: 'success',
      data: { reports: incident.reports || [] },
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/incidents/:id/investigations
 * Retrieve investigation execution runs for an incident
 */
router.get('/:id/investigations', async (req, res, next) => {
  try {
    const service = serviceFactory();
    const incident = await service.getIncidentById({
      incidentId: req.params.id
    });

    return res.json({
      status: 'success',
      data: { investigation_runs: incident.investigation_runs || [] },
      requestId: req.id
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports.setServiceFactory = setServiceFactory;
