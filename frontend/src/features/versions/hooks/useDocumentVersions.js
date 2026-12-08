import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../api/client';
import { useDemo } from '../../demo/DemoContext';

export function useDocumentVersions(documentId) {
  const demo = useDemo();
  return useQuery({
    queryKey: ['versions', demo.isDemoMode ? 'demo' : 'live', demo.isDemoMode ? demo.versionsByDoc : null, documentId],
    queryFn: async () => {
      if (demo.isDemoMode) {
        return demo.versionsByDoc[documentId] || [];
      }
      const response = await apiClient.get(`/api/v1/documents/${documentId}/versions`);
      return response?.versions || response?.data?.versions || [];
    },
    enabled: Boolean(documentId),
    staleTime: 10000,
  });
}

export function useCompareVersions(documentId, v1, v2) {
  const demo = useDemo();
  return useQuery({
    queryKey: ['compare-versions', demo.isDemoMode ? 'demo' : 'live', documentId, v1, v2],
    queryFn: async () => {
      if (demo.isDemoMode) {
        const versions = demo.versionsByDoc[documentId] || [];
        const left = versions.find((v) => String(v.version_number) === String(v1) || v.id === v1);
        const right = versions.find((v) => String(v.version_number) === String(v2) || v.id === v2);
        return { version1: left, version2: right };
      }
      const response = await apiClient.get(`/api/v1/documents/${documentId}/versions/${v1}/compare/${v2}`);
      return response?.comparison || response?.data?.comparison || response;
    },
    enabled: Boolean(documentId && v1 && v2 && v1 !== v2),
    staleTime: 30000,
  });
}
