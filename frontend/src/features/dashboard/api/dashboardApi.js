import { apiRequest } from '../../../api/client';

/**
 * Fetch the unified Operations Dashboard dataset (Phase 7):
 * 4 Primary Metrics, System Activity feed, Needs Attention items, Platform Health signals
 */
export async function fetchOperationsDashboard() {
  const res = await apiRequest('/dashboard/operations');
  return res.data || res;
}

/**
 * Fetch the 4 essential security metrics:
 * Total Incidents, Open Incidents, Critical Incidents, Active Investigations
 */
export async function fetchDashboardSummary() {
  const res = await apiRequest('/dashboard/summary');
  return res.data?.metrics || res.metrics || {
    totalIncidents: 0,
    openIncidents: 0,
    criticalIncidents: 0,
    activeInvestigations: 0
  };
}

/**
 * Fetch the recent security activity stream (anomalies + sensitive audit logs)
 */
export async function fetchRecentSecurityActivity(limit = 10) {
  const res = await apiRequest(`/dashboard/activity?limit=${limit}`);
  return res.data?.activity || res.activity || [];
}

/**
 * Fetch anomaly detections (Phase 4 integration)
 */
export async function fetchAnomalies(params = {}) {
  const query = {};
  if (params.page) query.page = params.page;
  if (params.limit) query.limit = params.limit;
  if (params.status) query.status = params.status;
  if (params.severity) query.severity = params.severity;

  const res = await apiRequest('/anomalies', { params: query });
  return res.data?.detections || res.detections || [];
}
