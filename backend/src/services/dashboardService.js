const EventEmitter = require('events');
const { env } = require('../config/env');
const { getServiceRoleClient } = require('../config/supabase');
const { InternalServerError } = require('../utils/errors');
const { logger } = require('../utils/logger');

const SENSITIVE_AUDIT_ACTIONS = [
  'INVITE',
  'ACTIVATE',
  'SUSPEND',
  'REACTIVATE',
  'DELETE',
  'RESTORE',
  'ROLE_CHANGE',
  'UPDATE_ROLE',
  'DOCUMENT_DELETE'
];

class DashboardService extends EventEmitter {
  constructor({
    serviceClientFactory = getServiceRoleClient,
    fetchImpl = global.fetch,
    mlServiceUrl = env.ML_SERVICE_URL || 'http://127.0.0.1:8000'
  } = {}) {
    super();
    this.setMaxListeners(100);
    this.serviceClientFactory = serviceClientFactory;
    this.fetchImpl = fetchImpl;
    this.mlServiceUrl = mlServiceUrl;
  }

  /**
   * Broadcast an event to all connected dashboard SSE clients
   */
  publishEvent(eventType, payload = {}) {
    try {
      this.emit('dashboard_update', {
        type: eventType,
        payload,
        timestamp: new Date().toISOString()
      });
    } catch (err) {
      logger.warn('Failed to emit dashboard update event', { error: err.message });
    }
  }

  /**
   * Retrieves the 4 essential security metrics (Phase 6 contract):
   * 1. Total Incidents
   * 2. Open Incidents (OPEN or IN_INVESTIGATION)
   * 3. Critical Incidents (severity = CRITICAL)
   * 4. Active Investigations (investigation_runs status = RUNNING)
   */
  async getDashboardSummary({ client: callerClient } = {}) {
    const client = callerClient || this.serviceClientFactory();

    try {
      const [
        { count: totalIncidents, error: errTotal },
        { count: openIncidents, error: errOpen },
        { count: criticalIncidents, error: errCritical },
        { count: activeInvestigations, error: errActive }
      ] = await Promise.all([
        client.from('incidents').select('*', { count: 'exact', head: true }),
        client.from('incidents').select('*', { count: 'exact', head: true }).in('status', ['OPEN', 'IN_INVESTIGATION']),
        client.from('incidents').select('*', { count: 'exact', head: true }).eq('severity', 'CRITICAL'),
        client.from('investigation_runs').select('*', { count: 'exact', head: true }).eq('status', 'RUNNING')
      ]);

      if (errTotal || errOpen || errCritical || errActive) {
        const primaryError = errTotal || errOpen || errCritical || errActive;
        logger.error('Failed to compute dashboard summary metrics', { error: primaryError });
        throw new InternalServerError('Failed to retrieve dashboard security metrics');
      }

      return {
        metrics: {
          totalIncidents: totalIncidents || 0,
          openIncidents: openIncidents || 0,
          criticalIncidents: criticalIncidents || 0,
          activeInvestigations: activeInvestigations || 0
        },
        calculatedAt: new Date().toISOString()
      };
    } catch (err) {
      if (err.isOperational) throw err;
      logger.error('Unexpected error in getDashboardSummary', { error: err.message });
      throw new InternalServerError('Failed to retrieve dashboard security metrics');
    }
  }

  /**
   * Retrieves recent security activity combined from anomaly detections and sensitive audit logs.
   * Bounded and sorted by timestamp descending.
   */
  async getRecentSecurityActivity({ limit = 10, client: callerClient } = {}) {
    const boundedLimit = Math.min(Math.max(1, parseInt(limit, 10) || 10), 50);
    const client = callerClient || this.serviceClientFactory();

    try {
      const [
        { data: anomalies, error: anomErr },
        { data: auditLogs, error: logErr }
      ] = await Promise.all([
        client
          .from('anomaly_detections')
          .select('id, user_id, anomaly_score, severity, status, model_name, detected_at, metadata')
          .order('detected_at', { ascending: false })
          .limit(boundedLimit),
        client
          .from('audit_logs')
          .select('id, actor_id, actor_email_snapshot, actor_name_snapshot, actor_role_snapshot, action, entity_type, entity_id, timestamp, ip_address')
          .in('action', SENSITIVE_AUDIT_ACTIONS)
          .order('timestamp', { ascending: false })
          .limit(boundedLimit)
      ]);

      if (anomErr) {
        logger.warn('Failed to retrieve anomaly detections for activity feed', { error: anomErr });
      }
      if (logErr) {
        logger.warn('Failed to retrieve audit logs for activity feed', { error: logErr });
      }

      const activities = [];

      // Map anomaly detections
      if (anomalies && Array.isArray(anomalies)) {
        for (const anom of anomalies) {
          activities.push({
            id: `anom-${anom.id}`,
            sourceId: anom.id,
            sourceType: 'ANOMALY_DETECTION',
            eventType: `ML Outlier (${anom.model_name || 'IsolationForest'})`,
            severity: anom.severity || 'HIGH',
            status: anom.status || 'DETECTED',
            score: anom.anomaly_score,
            actor: anom.user_id ? `User ${anom.user_id.substring(0, 8)}` : 'System',
            entityType: 'anomaly_detection',
            entityId: anom.id,
            timestamp: anom.detected_at,
            link: '/incidents'
          });
        }
      }

      // Map security audit events
      if (auditLogs && Array.isArray(auditLogs)) {
        for (const log of auditLogs) {
          activities.push({
            id: `audit-${log.id}`,
            sourceId: log.id,
            sourceType: 'AUDIT_LOG',
            eventType: log.action,
            severity: ['DELETE', 'DOCUMENT_DELETE', 'SUSPEND'].includes(log.action) ? 'HIGH' : 'MEDIUM',
            status: 'LOGGED',
            score: null,
            actor: log.actor_name_snapshot || log.actor_email_snapshot || (log.actor_id ? log.actor_id.substring(0, 8) : 'Unknown'),
            entityType: log.entity_type,
            entityId: log.entity_id,
            timestamp: log.timestamp,
            link: '/audit-logs'
          });
        }
      }

      // Sort combined activities by timestamp descending and slice to bounded limit
      activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

      return {
        activity: activities.slice(0, boundedLimit),
        total: activities.length
      };
    } catch (err) {
      if (err.isOperational) throw err;
      logger.error('Unexpected error in getRecentSecurityActivity', { error: err.message });
      throw new InternalServerError('Failed to retrieve recent security activity');
    }
  }

  /**
   * Retrieves the comprehensive Operations Dashboard dataset:
   * 1. 4 Primary Metrics:
   *    - Audit Events Today (count of audit_logs where timestamp >= UTC midnight)
   *    - Active Incidents (incidents where status IN ('OPEN', 'IN_INVESTIGATION'))
   *    - Unreviewed Alerts (anomaly_detections where status = 'DETECTED')
   *    - Active Investigations (investigation_runs where status = 'RUNNING')
   * 2. System Activity (bounded chronological list across logs, anomalies, incidents, runs)
   * 3. Needs Attention (up to 5 prioritized unresolved items)
   * 4. Platform Health (backend, database, ML service, vehicle node, gateway node)
   */
  async getOperationsDashboard({ client: callerClient } = {}) {
    const client = callerClient || this.serviceClientFactory();

    // UTC start of today boundary
    const now = new Date();
    const todayStartIso = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)).toISOString();

    try {
      // Helper for audit logs today query (supports both real Supabase client and mocks with or without .gte)
      let todayQuery = client.from('audit_logs').select('*', { count: 'exact', head: true });
      if (typeof todayQuery.gte === 'function') {
        todayQuery = todayQuery.gte('timestamp', todayStartIso);
      }

      // Parallel execution of all metric queries and dataset fetches
      const [
        auditTodayRes,
        activeIncidentsRes,
        unreviewedAlertsRes,
        activeInvestigationsRes,
        recentAuditLogsRes,
        urgentIncidentsRes,
        unreviewedAnomaliesRes,
        failedInvestigationsRes
      ] = await Promise.all([
        todayQuery,
        client.from('incidents').select('*', { count: 'exact', head: true }).in('status', ['OPEN', 'IN_INVESTIGATION']),
        client.from('anomaly_detections').select('*', { count: 'exact', head: true }).eq('status', 'DETECTED'),
        client.from('investigation_runs').select('*', { count: 'exact', head: true }).eq('status', 'RUNNING'),

        // Audit stream: strictly authoritative audit log records
        client.from('audit_logs')
          .select('id, actor_id, actor_email_snapshot, actor_name_snapshot, actor_role_snapshot, action, entity_type, entity_id, old_data, new_data, metadata, ip_address, user_agent, correlation_id, timestamp')
          .order('timestamp', { ascending: false })
          .limit(15),

        // Needs Attention candidates
        client.from('incidents')
          .select('id, title, severity, status, category, created_at')
          .in('status', ['OPEN', 'IN_INVESTIGATION', 'CONTAINED'])
          .in('severity', ['CRITICAL', 'HIGH'])
          .order('created_at', { ascending: false })
          .limit(10),
        client.from('anomaly_detections')
          .select('id, user_id, anomaly_score, severity, status, model_name, detected_at')
          .eq('status', 'DETECTED')
          .order('detected_at', { ascending: false })
          .limit(10),
        client.from('investigation_runs')
          .select('id, incident_id, status, error_details, started_at, ended_at')
          .eq('status', 'FAILED')
          .order('started_at', { ascending: false })
          .limit(10)
      ]);

      // Metrics object
      const metrics = {
        auditEventsToday: auditTodayRes?.count || 0,
        activeIncidents: activeIncidentsRes?.count || 0,
        unreviewedAlerts: unreviewedAlertsRes?.count || 0,
        activeInvestigations: activeInvestigationsRes?.count || 0
      };

      // 1. Build Audit Stream Activity Feed (Strictly pure Audit Log details, chronological, bounded to 15)
      const activityFeed = [];

      if (recentAuditLogsRes?.data && Array.isArray(recentAuditLogsRes.data)) {
        for (const log of recentAuditLogsRes.data) {
          const docTitle = log.new_data?.title || log.old_data?.title || (log.entity_type ? `${log.entity_type}${log.entity_id ? ` #${String(log.entity_id).substring(0, 8)}` : ''}` : 'Document');
          activityFeed.push({
            id: `audit-${log.id}`,
            sourceId: log.id,
            sourceType: 'AUDIT_LOG',
            title: docTitle,
            action: log.action,
            entityType: log.entity_type,
            entityId: log.entity_id,
            description: docTitle,
            actor: log.actor_name_snapshot || log.actor_email_snapshot || (log.actor_id ? String(log.actor_id).substring(0, 8) : 'System'),
            actorRole: log.actor_role_snapshot || null,
            status: 'LOGGED',
            severity: ['DELETE', 'DOCUMENT_DELETE', 'SOFT_DELETE', 'HARD_DELETE', 'SUSPEND'].includes(log.action)
              ? 'HIGH'
              : (['UPDATE', 'DOCUMENT_UPDATE', 'REVERT'].includes(log.action) ? 'MEDIUM' : 'LOW'),
            timestamp: log.timestamp,
            link: '/audit-logs',
            // Pass complete audit record context so frontend quick-view drawer can immediately render it
            rawLog: {
              id: log.id,
              action: log.action,
              entity_type: log.entity_type,
              entity_id: log.entity_id,
              actor_id: log.actor_id,
              actor_name_snapshot: log.actor_name_snapshot,
              actor_email_snapshot: log.actor_email_snapshot,
              actor_role_snapshot: log.actor_role_snapshot,
              old_data: log.old_data,
              new_data: log.new_data,
              metadata: log.metadata,
              ip_address: log.ip_address,
              user_agent: log.user_agent,
              correlation_id: log.correlation_id,
              timestamp: log.timestamp,
            },
            old_data: log.old_data,
            new_data: log.new_data,
            metadata: log.metadata,
            ip_address: log.ip_address,
            user_agent: log.user_agent,
            correlation_id: log.correlation_id,
          });
        }
      }

      // Sort chronological descending and bound to 15
      activityFeed.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      const boundedActivity = activityFeed.slice(0, 15);

      // 2. Build Needs Attention Items (prioritized, deduplicated, bounded to 5)
      const attentionItems = [];

      // Incidents: Critical weight 100, High weight 60
      if (urgentIncidentsRes?.data && Array.isArray(urgentIncidentsRes.data)) {
        for (const inc of urgentIncidentsRes.data) {
          attentionItems.push({
            id: `attention-inc-${inc.id}`,
            sourceId: inc.id,
            incidentId: inc.id,
            sourceType: 'INCIDENT',
            title: inc.title,
            severity: inc.severity,
            status: inc.status,
            timestamp: inc.created_at,
            referenceId: String(inc.id).substring(0, 8),
            link: `/incidents?id=${inc.id}`,
            reason: inc.severity === 'CRITICAL' ? 'Critical security incident requires immediate triage' : 'High-severity incident awaiting resolution',
            priorityWeight: inc.severity === 'CRITICAL' ? 100 : 60
          });
        }
      }

      // Failed Investigations: weight 80
      if (failedInvestigationsRes?.data && Array.isArray(failedInvestigationsRes.data)) {
        for (const run of failedInvestigationsRes.data) {
          const rawDetails = run.error_details;
          const extractedMessage = (rawDetails && typeof rawDetails === 'object')
            ? (rawDetails.message || rawDetails.error || rawDetails.errorMessage || JSON.stringify(rawDetails))
            : (typeof rawDetails === 'string' ? rawDetails : null);
          const failureReason = extractedMessage || 'Forensic investigation workflow failed during execution';

          attentionItems.push({
            id: `attention-run-${run.id}`,
            sourceId: run.id,
            incidentId: run.incident_id || null,
            sourceType: 'INVESTIGATION',
            title: 'Failed AI Forensics Investigation',
            severity: 'HIGH',
            status: 'FAILED',
            timestamp: run.ended_at || run.started_at,
            referenceId: String(run.id).substring(0, 8),
            link: `/incidents?id=${run.incident_id || run.id}`,
            reason: failureReason,
            error_message: extractedMessage || failureReason,
            error_details: run.error_details || null,
            priorityWeight: 80
          });
        }
      }

      // Unreviewed Anomalies: weight 40 (or 70 if critical)
      if (unreviewedAnomaliesRes?.data && Array.isArray(unreviewedAnomaliesRes.data)) {
        for (const anom of unreviewedAnomaliesRes.data) {
          const userSuffix = anom.user_id ? ` (User ${String(anom.user_id).substring(0, 8)})` : '';
          attentionItems.push({
            id: `attention-anom-${anom.id}`,
            sourceId: anom.id,
            sourceType: 'ANOMALY',
            title: `Unreviewed ML Anomaly${userSuffix}`,
            severity: anom.severity || 'HIGH',
            status: anom.status || 'DETECTED',
            timestamp: anom.detected_at,
            referenceId: String(anom.id).substring(0, 8),
            link: '/incidents',
            reason: 'High-confidence ML outlier awaiting security operator review',
            priorityWeight: anom.severity === 'CRITICAL' ? 70 : 40
          });
        }
      }

      // Sort by priority weight desc, then timestamp desc
      attentionItems.sort((a, b) => {
        if (b.priorityWeight !== a.priorityWeight) {
          return b.priorityWeight - a.priorityWeight;
        }
        return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      });

      // Deduplicate by unique item ID and bound to top 5
      const seenIds = new Set();
      const boundedAttention = [];

      for (const item of attentionItems) {
        if (seenIds.has(item.id)) {
          continue;
        }
        seenIds.add(item.id);
        boundedAttention.push(item);

        if (boundedAttention.length >= 5) {
          break;
        }
      }

      // 3. Platform Health Signals Check
      let dbStatus = 'OPERATIONAL';
      let dbLatency = null;
      try {
        const start = Date.now();
        const { error: pingErr } = await client.from('profiles').select('id', { count: 'exact', head: true });
        dbLatency = Date.now() - start;
        if (pingErr && pingErr.code !== 'PGRST116') {
          dbStatus = 'UNAVAILABLE';
        }
      } catch (pingEx) {
        dbStatus = 'UNAVAILABLE';
      }

      let mlStatus = 'OPERATIONAL';
      let mlLatency = null;
      try {
        const mlUrl = (this.mlServiceUrl || 'http://127.0.0.1:8000').replace(/\/+$/, '');
        const start = Date.now();
        const mlRes = await this.fetchImpl(`${mlUrl}/health`, {
          signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(1500) : undefined
        });
        mlLatency = Date.now() - start;
        if (!mlRes || !mlRes.ok) {
          mlStatus = 'DEGRADED';
        }
      } catch (mlEx) {
        mlStatus = 'UNAVAILABLE';
      }

      let overallStatus = 'OPERATIONAL';
      if (dbStatus === 'UNAVAILABLE') {
        overallStatus = 'UNAVAILABLE';
      } else if (mlStatus === 'UNAVAILABLE' || mlStatus === 'DEGRADED') {
        overallStatus = 'DEGRADED';
      }

      const services = [
        {
          id: 'backend',
          name: 'Backend API',
          status: 'OPERATIONAL',
          latencyMs: 1,
          description: 'Express REST & SSE API operational'
        },
        {
          id: 'database',
          name: 'Cloud Database',
          status: dbStatus,
          latencyMs: dbLatency,
          description: dbStatus === 'OPERATIONAL' ? 'Supabase PostgreSQL reachable' : 'Database connectivity issue'
        },
        {
          id: 'ml_service',
          name: 'ML Detection Service',
          status: mlStatus,
          latencyMs: mlLatency,
          description: mlStatus === 'OPERATIONAL' ? 'FastAPI & Isolation Forest ready' : (mlStatus === 'DEGRADED' ? 'Service degraded' : 'FastAPI service offline')
        },
        {
          id: 'vehicle_node',
          name: 'Vehicle Node',
          status: 'UNKNOWN',
          latencyMs: null,
          description: 'No active telemetry stream'
        },
        {
          id: 'gateway_node',
          name: 'Gateway Node',
          status: 'UNKNOWN',
          latencyMs: null,
          description: 'No active telemetry stream'
        }
      ];

      return {
        metrics,
        systemActivity: boundedActivity,
        needsAttention: boundedAttention,
        platformHealth: {
          overallStatus,
          services
        },
        calculatedAt: new Date().toISOString()
      };
    } catch (err) {
      if (err.isOperational) throw err;
      logger.error('Unexpected error in getOperationsDashboard', { error: err.message });
      throw new InternalServerError('Failed to retrieve operations dashboard data');
    }
  }
}

module.exports = {
  DashboardService,
  dashboardService: new DashboardService()
};
