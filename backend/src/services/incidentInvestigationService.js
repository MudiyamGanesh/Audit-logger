const crypto = require('crypto');
const { env } = require('../config/env');
const { getServiceRoleClient } = require('../config/supabase');
const { AppError, NotFoundError, BadRequestError, InternalServerError } = require('../utils/errors');
const { logger } = require('../utils/logger');
const { dashboardService } = require('./dashboardService');

const MAX_ML_RESPONSE_BYTES = 9 * 1024 * 1024;
const DEFAULT_PRIMARY_MODEL = 'openai/gpt-oss-120b';
const WORKFLOW_VERSION = 'v1.0.0';

class IncidentInvestigationService {
  constructor({
    fetchImpl = global.fetch,
    serviceClientFactory = getServiceRoleClient,
    serviceUrl = env.ML_SERVICE_URL,
    serviceSecret = env.ML_SERVICE_SECRET,
    timeoutMs = env.ML_SERVICE_TIMEOUT_MS || 30000
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.serviceClientFactory = serviceClientFactory;
    this.serviceUrl = serviceUrl ? serviceUrl.replace(/\/+$/, '') : '';
    this.serviceSecret = serviceSecret;
    this.timeoutMs = timeoutMs;
  }

  /**
   * Create a new security incident
   */
  async createIncident({ title, description, severity, category, assignedTo, metadata = {}, user }) {
    if (!title || !description || !severity || !category) {
      throw new BadRequestError('title, description, severity, and category are required');
    }

    const client = this.serviceClientFactory();
    const incidentPayload = {
      title,
      description,
      severity,
      category,
      status: 'OPEN',
      assigned_to: assignedTo || null,
      metadata
    };

    const { data: incident, error: insertError } = await client
      .from('incidents')
      .insert(incidentPayload)
      .select('*')
      .single();

    if (insertError) {
      logger.error('Failed to insert incident', { error: insertError });
      throw new InternalServerError('Failed to create incident');
    }

    // Record initial status history
    await client.from('incident_status_history').insert({
      incident_id: incident.id,
      previous_status: null,
      new_status: 'OPEN',
      changed_by: user?.id || null,
      reason: 'Initial incident creation'
    });

    dashboardService.publishEvent('INCIDENT_CREATED', {
      incidentId: incident.id,
      severity: incident.severity,
      title: incident.title
    });

    return incident;
  }

  /**
   * Escalate an existing anomaly detection into a full incident
   */
  async escalateAnomalyToIncident({ anomalyId, user, title, description, category }) {
    if (!anomalyId) {
      throw new BadRequestError('anomalyId is required');
    }

    const client = this.serviceClientFactory();
    const { data: anomaly, error: anomalyError } = await client
      .from('anomaly_detections')
      .select('*')
      .eq('id', anomalyId)
      .single();

    if (anomalyError || !anomaly) {
      throw new NotFoundError(`Anomaly detection '${anomalyId}' not found`);
    }

    const derivedTitle = title || `Investigate ${anomaly.severity || 'SUSPICIOUS'} Anomaly on ${anomaly.user_id ? `User ${anomaly.user_id}` : 'System'}`;
    const derivedDesc = description || `Automated escalation from ML Anomaly Detection (${anomaly.model_name || 'IsolationForest'}). Anomaly score: ${anomaly.anomaly_score}.`;
    const derivedCategory = category || 'SUSPICIOUS_MUTATION';

    const incident = await this.createIncident({
      title: derivedTitle,
      description: derivedDesc,
      severity: anomaly.severity || 'HIGH',
      category: derivedCategory,
      assignedTo: user?.id || null,
      metadata: {
        source_anomaly_id: anomaly.id,
        user_id: anomaly.user_id,
        window_start: anomaly.window_start,
        window_end: anomaly.window_end,
        feature_snapshot: anomaly.feature_snapshot
      },
      user
    });

    // Link the anomaly detection as initial evidence
    const { error: evError } = await client.from('incident_evidence').insert({
      incident_id: incident.id,
      evidence_type: 'ANOMALY_DETECTION',
      source_record_id: String(anomaly.id),
      evidence_snapshot: {
        anomaly_score: anomaly.anomaly_score,
        severity: anomaly.severity,
        model_name: anomaly.model_name,
        user_id: anomaly.user_id,
        supporting_evidence: anomaly.supporting_evidence || [],
        feature_snapshot: anomaly.feature_snapshot || {}
      }
    });

    if (evError) {
      logger.warn('Failed to insert initial anomaly evidence record', { error: evError });
    }

    // Update anomaly status to CONFIRMED_INCIDENT
    await client
      .from('anomaly_detections')
      .update({ status: 'CONFIRMED_INCIDENT' })
      .eq('id', anomalyId);

    return incident;
  }

  /**
   * Gathers raw evidence items for an incident
   */
  async gatherCorrelatedEvidence({ incidentId, incident }) {
    const client = this.serviceClientFactory();
    const rawItems = [];

    // 1. Fetch already recorded evidence (cap to most recent 50 to optimize payload and network transfer)
    const { data: linkedEvidence } = await client
      .from('incident_evidence')
      .select('*')
      .eq('incident_id', incidentId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (linkedEvidence && linkedEvidence.length > 0) {
      for (const ev of linkedEvidence) {
        rawItems.push({
          evidence_type: ev.evidence_type,
          source_record_id: ev.source_record_id,
          timestamp: ev.created_at,
          actor_id: ev.evidence_snapshot?.user_id || ev.evidence_snapshot?.actor_id || null,
          action: ev.evidence_snapshot?.action || 'RECORDED_EVIDENCE',
          payload: ev.evidence_snapshot || {}
        });
      }
    }

    // 2. If source anomaly exists, fetch related audit logs
    const userId = incident.metadata?.user_id || incident.assigned_to;
    if (userId) {
      const { data: auditLogs } = await client
        .from('audit_logs')
        .select('*')
        .eq('actor_id', userId)
        .order('timestamp', { ascending: false })
        .limit(20);

      if (auditLogs) {
        for (const log of auditLogs) {
          rawItems.push({
            evidence_type: 'AUDIT_LOG',
            source_record_id: String(log.id),
            timestamp: log.timestamp,
            actor_id: log.actor_id,
            action: log.action,
            entity_type: log.entity_type,
            entity_id: log.entity_id,
            ip_address: log.ip_address,
            payload: log.old_data || log.new_data || log.metadata || {}
          });
        }
      }
    }

    // 3. Fallback: If still empty, fetch the most recent audit logs so the investigation has evidence
    if (rawItems.length === 0) {
      const { data: recentLogs } = await client
        .from('audit_logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(10);

      if (recentLogs && recentLogs.length > 0) {
        for (const log of recentLogs) {
          rawItems.push({
            evidence_type: 'AUDIT_LOG',
            source_record_id: String(log.id),
            timestamp: log.timestamp,
            actor_id: log.actor_id,
            action: log.action,
            entity_type: log.entity_type,
            entity_id: log.entity_id,
            ip_address: log.ip_address,
            payload: log.old_data || log.new_data || log.metadata || {}
          });
        }
      }
    }

    return rawItems;
  }

  /**
   * Run the full LangGraph AI investigation workflow
   */
  async runInvestigation({ incidentId, user, primaryModel = DEFAULT_PRIMARY_MODEL, correlationId = crypto.randomUUID() }) {
    const client = this.serviceClientFactory();

    // 1. Fetch incident
    const { data: incident, error: incError } = await client
      .from('incidents')
      .select('*')
      .eq('id', incidentId)
      .single();

    if (incError || !incident) {
      throw new NotFoundError(`Incident '${incidentId}' not found`);
    }

    // 2. Transition status to IN_INVESTIGATION if OPEN
    if (incident.status === 'OPEN') {
      await client
        .from('incidents')
        .update({ status: 'IN_INVESTIGATION' })
        .eq('id', incidentId);

      await client.from('incident_status_history').insert({
        incident_id: incidentId,
        previous_status: 'OPEN',
        new_status: 'IN_INVESTIGATION',
        changed_by: user?.id || null,
        reason: 'Investigation triggered'
      });
      incident.status = 'IN_INVESTIGATION';
    }

    // 3. Gather evidence
    const rawEvidence = await this.gatherCorrelatedEvidence({ incidentId, incident });

    // 4. Record investigation run in DB
    const { data: run, error: runError } = await client
      .from('investigation_runs')
      .insert({
        incident_id: incidentId,
        status: 'RUNNING',
        model_provider: 'Groq',
        model_name: primaryModel,
        workflow_version: WORKFLOW_VERSION,
        input_parameters: {
          incident_id: incidentId,
          evidence_count: rawEvidence.length,
          correlation_id: correlationId
        },
        started_at: new Date().toISOString()
      })
      .select('*')
      .single();

    if (runError) {
      logger.error('Failed to create investigation_run record', { error: runError });
      throw new InternalServerError('Failed to initialize investigation run');
    }

    // 5. Call Python ML Service
    const mlUrl = `${this.serviceUrl}/api/v1/investigations/run`;
    let response;
    let responseData;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);

      const requestPayload = {
        incident: {
          id: incident.id,
          title: incident.title,
          description: incident.description,
          severity: incident.severity,
          status: incident.status,
          category: incident.category,
          metadata: incident.metadata || {}
        },
        evidence: rawEvidence,
        correlation_id: correlationId
      };

      response = await this.fetchImpl(mlUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Service-Key': this.serviceSecret,
          'X-Correlation-ID': correlationId
        },
        body: JSON.stringify(requestPayload),
        signal: controller.signal
      });

      clearTimeout(timer);

      if (!response.ok) {
        const errorText = await response.text();
        throw new AppError(
          `ML investigation service returned HTTP ${response.status}: ${errorText}`,
          response.status === 401 ? 502 : 503,
          'ML_INVESTIGATION_SERVICE_ERROR'
        );
      }

      responseData = await response.json();
    } catch (err) {
      logger.error('ML investigation execution failed', {
        incidentId,
        runId: run.id,
        error: err.message
      });

      // Update investigation run status to FAILED
      await client
        .from('investigation_runs')
        .update({
          status: 'FAILED',
          error_details: { message: err.message, timestamp: new Date().toISOString() },
          ended_at: new Date().toISOString()
        })
        .eq('id', run.id);

      if (err.name === 'AbortError') {
        throw new AppError('AI investigation service timed out after 30 seconds', 504, 'GATEWAY_TIMEOUT');
      }
      if (err instanceof TypeError && err.message?.includes('fetch failed')) {
        throw new AppError('AI investigation service is unreachable on port 8000. Please ensure the Python ML service is running.', 503, 'SERVICE_UNAVAILABLE');
      }
      if (!(err instanceof AppError)) {
        throw new AppError(`AI investigation workflow failed: ${err.message}`, 502, 'ML_INVESTIGATION_ERROR');
      }
      throw err;
    }

    const investigationResult = responseData?.data || responseData;

    // 6. Update investigation run to COMPLETED
    const { data: completedRun } = await client
      .from('investigation_runs')
      .update({
        status: investigationResult.status || 'COMPLETED',
        output_summary: investigationResult.output_summary || {},
        ended_at: new Date().toISOString()
      })
      .eq('id', run.id)
      .select('*')
      .single();

    // 7. Persist newly normalized evidence if present
    if (investigationResult.normalized_evidence && Array.isArray(investigationResult.normalized_evidence)) {
      for (const ev of investigationResult.normalized_evidence) {
        try {
          await client.from('incident_evidence').insert({
            incident_id: incidentId,
            evidence_type: ev.evidence_type,
            source_record_id: ev.source_record_id,
            evidence_snapshot: {
              evidence_id: ev.evidence_id,
              action: ev.action,
              actor_id: ev.actor_id,
              summary: ev.summary,
              snapshot: ev.snapshot || {}
            }
          });
        } catch (evErr) {
          // Non-blocking for evidence duplication
          logger.debug('Skipped duplicate or invalid evidence item', { error: evErr.message });
        }
      }
    }

    // 8. Persist incident report
    let persistedReport = null;
    if (investigationResult.report) {
      // Determine version number
      const { data: existingReports } = await client
        .from('incident_reports')
        .select('version')
        .eq('incident_id', incidentId)
        .order('version', { ascending: false })
        .limit(1);

      const nextVersion = (existingReports && existingReports[0]?.version) ? existingReports[0].version + 1 : 1;

      const reportPayload = {
        incident_id: incidentId,
        investigation_run_id: run.id,
        version: nextVersion,
        title: investigationResult.report.title || `Investigation Report: ${incident.title}`,
        summary: investigationResult.report.summary || 'AI forensic investigation completed.',
        detailed_findings: investigationResult.report.detailed_findings || '',
        root_cause_analysis: investigationResult.report.root_cause_analysis || null,
        recommended_remediations: investigationResult.report.recommended_remediations || [],
        threat_indicators: investigationResult.report.threat_indicators || [],
        created_by: user?.id || null
      };

      const { data: reportData, error: repError } = await client
        .from('incident_reports')
        .insert(reportPayload)
        .select('*')
        .single();

      if (repError) {
        logger.error('Failed to persist incident report', { error: repError });
      } else {
        persistedReport = reportData;
      }
    }

    dashboardService.publishEvent('INVESTIGATION_COMPLETED', {
      incidentId,
      runId: run.id,
      status: (completedRun || run).status
    });

    return {
      incident,
      investigationRun: completedRun || run,
      report: persistedReport,
      verifiedFindings: investigationResult.verified_findings || [],
      outputSummary: investigationResult.output_summary || {},
      executionTimeMs: investigationResult.execution_time_ms || 0
    };
  }

  /**
   * List incidents with pagination and filters
   */
  async listIncidents({ page = 1, limit = 50, status, severity, category, assignedTo, userRole, userId }) {
    const client = this.serviceClientFactory();
    let query = client.from('incidents').select('*', { count: 'exact' });

    if (status) query = query.eq('status', status);
    if (severity) query = query.eq('severity', severity);
    if (category) query = query.eq('category', category);
    if (assignedTo) query = query.eq('assigned_to', assignedTo);

    const offset = (page - 1) * limit;
    const { data, count, error } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      logger.error('Failed to list incidents', { error });
      throw new InternalServerError('Failed to retrieve incidents');
    }

    const total = count || 0;
    return {
      incidents: data || [],
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    };
  }

  /**
   * Get single incident with evidence, runs, reports, and status history
   */
  async getIncidentById({ incidentId }) {
    const client = this.serviceClientFactory();

    const { data: incident, error: incError } = await client
      .from('incidents')
      .select('*, assigned_profile:profiles!assigned_to(id, email, display_name, role)')
      .eq('id', incidentId)
      .single();

    if (incError || !incident) {
      if (incError && incError.code !== 'PGRST116') {
        logger.error('Database error retrieving incident by ID', { incidentId, error: incError });
        throw new InternalServerError('Failed to retrieve incident details');
      }
      throw new NotFoundError(`Incident '${incidentId}' not found`);
    }

    // Parallel fetch related details
    const [
      { data: evidence },
      { data: runs },
      { data: reports },
      { data: history }
    ] = await Promise.all([
      client.from('incident_evidence').select('*').eq('incident_id', incidentId).order('created_at', { ascending: true }),
      client.from('investigation_runs').select('*').eq('incident_id', incidentId).order('started_at', { ascending: false }),
      client.from('incident_reports').select('*').eq('incident_id', incidentId).order('version', { ascending: false }),
      client.from('incident_status_history').select('*, changed_profile:profiles!changed_by(id, email, display_name)').eq('incident_id', incidentId).order('changed_at', { ascending: true })
    ]);

    return {
      ...incident,
      evidence: evidence || [],
      investigation_runs: runs || [],
      reports: reports || [],
      status_history: history || []
    };
  }

  /**
   * Update status of an incident
   */
  async updateIncidentStatus({ incidentId, status, reason, user }) {
    const client = this.serviceClientFactory();

    const { data: incident, error: fetchErr } = await client
      .from('incidents')
      .select('status')
      .eq('id', incidentId)
      .single();

    if (fetchErr || !incident) {
      throw new NotFoundError(`Incident '${incidentId}' not found`);
    }

    const updateFields = {
      status,
      updated_at: new Date().toISOString()
    };
    if (['RESOLVED', 'CLOSED'].includes(status)) {
      updateFields.resolved_at = new Date().toISOString();
    }

    const { data: updated, error: updateErr } = await client
      .from('incidents')
      .update(updateFields)
      .eq('id', incidentId)
      .select('*')
      .single();

    if (updateErr) {
      logger.error('Failed to update incident status', { error: updateErr });
      throw new InternalServerError('Failed to update incident status');
    }

    await client.from('incident_status_history').insert({
      incident_id: incidentId,
      previous_status: incident.status,
      new_status: status,
      changed_by: user?.id || null,
      reason: reason || `Status changed from ${incident.status} to ${status}`
    });

    dashboardService.publishEvent('INCIDENT_STATUS_CHANGED', {
      incidentId,
      status,
      previousStatus: incident.status
    });

    return updated;
  }
}

module.exports = {
  IncidentInvestigationService,
  incidentInvestigationService: new IncidentInvestigationService()
};
