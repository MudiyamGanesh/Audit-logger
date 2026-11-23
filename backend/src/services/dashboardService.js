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

class DashboardService {
  constructor({ serviceClientFactory = getServiceRoleClient } = {}) {
    this.serviceClientFactory = serviceClientFactory;
  }

  /**
   * Retrieves the 4 essential security metrics:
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
      logger.error('Unexpected error in getRecentSecurityActivity', { error: err.message });
      throw new InternalServerError('Failed to retrieve recent security activity');
    }
  }
}

module.exports = {
  DashboardService,
  dashboardService: new DashboardService()
};
