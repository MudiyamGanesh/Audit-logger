import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import { useDemo } from '../../demo/DemoContext';

export function useDocuments({ page = 1, limit = 20, status, search, includeDeleted = false, enabled = true } = {}) {
  const demo = useDemo();
  const queryParams = {
    page,
    limit,
    ...(status && status !== 'ALL' ? { status } : {}),
    ...(search ? { search: search.trim() } : {}),
    ...(includeDeleted ? { includeDeleted: 'true' } : {}),
  };

  return useQuery({
    queryKey: ['documents', demo.isDemoMode ? 'demo' : 'live', demo.isDemoMode ? demo.documents : null, queryParams],
    queryFn: async () => {
      if (demo.isDemoMode) {
        let filtered = demo.documents.filter((d) => (includeDeleted ? true : !d.deleted_at));
        if (status && status !== 'ALL') {
          filtered = filtered.filter((d) => d.status === status);
        }
        if (search && search.trim()) {
          const q = search.trim().toLowerCase();
          filtered = filtered.filter(
            (d) =>
              (d.title && d.title.toLowerCase().includes(q)) ||
              (d.content && d.content.toLowerCase().includes(q))
          );
        }
        const total = filtered.length;
        const totalPages = Math.max(1, Math.ceil(total / limit));
        const start = (page - 1) * limit;
        return {
          documents: filtered.slice(start, start + limit),
          pagination: { page, limit, total, totalPages },
        };
      }
      const response = await apiClient.get('/api/v1/documents', { params: queryParams });
      return response?.documents !== undefined ? response : (response?.data || response);
    },
    keepPreviousData: true,
    staleTime: 10000,
    enabled,
  });
}

export function useDocument(id) {
  const demo = useDemo();
  return useQuery({
    queryKey: ['documents', demo.isDemoMode ? 'demo' : 'live', demo.isDemoMode ? demo.documents : null, id],
    queryFn: async () => {
      if (demo.isDemoMode) {
        return demo.documents.find((d) => d.id === id) || null;
      }
      const response = await apiClient.get(`/api/v1/documents/${id}`);
      return response?.document || response?.data?.document || response;
    },
    enabled: Boolean(id),
    staleTime: 10000,
  });
}

export function useCreateDocument() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async (docData) => {
      if (demo.isDemoMode) {
        return await demo.createDemoDocument(docData);
      }
      const response = await apiClient.post('/api/v1/documents', docData);
      return response?.document || response?.data?.document || response;
    },
    onSuccess: (newDoc) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      addToast({
        title: 'Document Created',
        message: `Successfully created "${newDoc?.title || 'document'}"`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Failed to create document',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useUpdateDocument(documentId) {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async (docData) => {
      if (demo.isDemoMode) {
        return await demo.updateDemoDocument(documentId, docData);
      }
      const response = await apiClient.patch(`/api/v1/documents/${documentId}`, docData);
      return response?.document || response?.data?.document || response;
    },
    onSuccess: (updatedDoc) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['documents', documentId] });
      queryClient.invalidateQueries({ queryKey: ['versions', documentId] });
      addToast({
        title: 'Document Updated',
        message: `Revision saved for "${updatedDoc?.title || 'document'}"`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Failed to update document',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async ({ id, permanent = false }) => {
      if (demo.isDemoMode) {
        return await demo.deleteDemoDocument({ id, permanent });
      }
      const url = `/api/v1/documents/${id}${permanent ? '?permanent=true' : ''}`;
      const response = await apiClient.delete(url);
      return response?.data || response;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['documents', variables.id] });
      addToast({
        title: 'Document Deleted',
        message: variables.permanent ? 'Document permanently removed' : 'Document soft-deleted',
        variant: 'default',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Failed to delete document',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useRestoreDocument(documentId) {
  const queryClient = useQueryClient();
  const { addToast } = useToast();
  const demo = useDemo();

  return useMutation({
    mutationFn: async (idParam) => {
      const targetId = idParam || documentId;
      if (demo.isDemoMode) {
        return await demo.restoreDemoDocument(targetId);
      }
      const response = await apiClient.post(`/api/v1/documents/${targetId}/restore`);
      return response?.document || response?.data?.document || response;
    },
    onSuccess: (restoredDoc, variables) => {
      const targetId = variables || documentId;
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      if (targetId) queryClient.invalidateQueries({ queryKey: ['documents', targetId] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
      addToast({
        title: 'Document Restored',
        message: `Successfully restored "${restoredDoc?.title || 'document'}"`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Failed to restore document',
        message: err.message,
        variant: 'error',
      });
    },
  });
}
