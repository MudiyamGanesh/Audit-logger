import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../api/client';
import { useDemo } from '../../demo/DemoContext';

export function useAuditLogs({
  page = 1,
  limit = 25,
  actorId,
  action,
  entityType,
  entityId,
  correlationId,
  startDate,
  endDate,
} = {}) {
  const demo = useDemo();
  const queryParams = {
    page,
    limit,
    ...(actorId ? { actorId } : {}),
    ...(action && action !== 'ALL' ? { action } : {}),
    ...(entityType && entityType !== 'ALL' ? { entityType } : {}),
    ...(entityId ? { entityId } : {}),
    ...(correlationId ? { correlationId } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
  };

  return useQuery({
    queryKey: ['audit-logs', demo.isDemoMode ? 'demo' : 'live', demo.isDemoMode ? demo.auditLogs : null, queryParams],
    queryFn: async () => {
      if (demo.isDemoMode) {
        let filtered = [...demo.auditLogs];
        if (action && action !== 'ALL') filtered = filtered.filter((l) => l.action === action);
        if (entityType && entityType !== 'ALL') filtered = filtered.filter((l) => l.entity_type === entityType);
        if (actorId) filtered = filtered.filter((l) => l.actor_id?.includes(actorId) || l.actor_email_snapshot?.includes(actorId));
        if (entityId) filtered = filtered.filter((l) => l.entity_id?.includes(entityId));
        if (correlationId) filtered = filtered.filter((l) => l.correlation_id?.includes(correlationId));
        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const start = (page - 1) * limit;
        return {
          auditLogs: filtered.slice(start, start + limit),
          pagination: { page, limit, total, totalPages },
        };
      }
      const response = await apiClient.get('/api/v1/audit-logs', { params: queryParams });
      return response?.auditLogs !== undefined ? response : (response?.data || response);
    },
    keepPreviousData: true,
    staleTime: 10000,
  });
}
