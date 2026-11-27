import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../api/client';

export function useDocumentVersions(documentId) {
  return useQuery({
    queryKey: ['versions', documentId],
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/documents/${documentId}/versions`);
      return response?.versions || response?.data?.versions || [];
    },
    enabled: Boolean(documentId),
    staleTime: 10000,
  });
}

export function useCompareVersions(documentId, v1, v2) {
  return useQuery({
    queryKey: ['compare-versions', documentId, v1, v2],
    queryFn: async () => {
      const response = await apiClient.get(`/api/v1/documents/${documentId}/versions/${v1}/compare/${v2}`);
      return response?.comparison || response?.data?.comparison || response;
    },
    enabled: Boolean(documentId && v1 && v2 && v1 !== v2),
    staleTime: 30000,
  });
}
