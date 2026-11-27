import { apiRequest } from '../../../api/client';

export async function fetchIncidents(params = {}) {
  const query = {};
  if (params.page) query.page = params.page;
  if (params.limit) query.limit = params.limit;
  if (params.status) query.status = params.status;
  if (params.severity) query.severity = params.severity;
  if (params.category) query.category = params.category;

  const res = await apiRequest('/incidents', { params: query });
  return res.data || res;
}

export async function fetchIncidentDetails(id) {
  const res = await apiRequest(`/incidents/${id}`);
  return res.data?.incident || res.incident;
}

export async function createIncident(payload) {
  const res = await apiRequest('/incidents', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return res.data?.incident || res.incident;
}

export async function triggerInvestigation(id) {
  const res = await apiRequest(`/incidents/${id}/investigate`, {
    method: 'POST'
  });
  return res.data || res;
}

export async function updateIncidentStatus(id, { status, reason }) {
  const res = await apiRequest(`/incidents/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, reason })
  });
  return res.data?.incident || res.incident;
}

export async function escalateAnomaly(anomalyId, payload = {}) {
  const res = await apiRequest(`/incidents/from-anomaly/${anomalyId}`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return res.data?.incident || res.incident;
}
