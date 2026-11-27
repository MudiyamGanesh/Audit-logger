import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../api/client';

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
    queryKey: ['audit-logs', queryParams],
    queryFn: async () => {
      const response = await apiClient.get('/api/v1/audit-logs', { params: queryParams });
      return response?.auditLogs !== undefined ? response : (response?.data || response);
    },
    keepPreviousData: true,
    staleTime: 10000,
  });
}
