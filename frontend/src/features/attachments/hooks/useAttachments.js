import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../api/client';
import { useToast } from '../../../context/ToastContext';
import { useDemo } from '../../demo/DemoContext';

export function useAttachments(documentId) {
  const demo = useDemo();
  return useQuery({
    queryKey: ['attachments', demo.isDemoMode ? 'demo' : 'live', documentId],
    queryFn: async () => {
      if (demo.isDemoMode) return [];
      const response = await apiClient.get(`/api/v1/documents/${documentId}/attachments`);
      return response?.attachments || response?.data?.attachments || [];
    },
    enabled: Boolean(documentId),
    staleTime: 10000,
  });
}

export function useUploadAttachment(documentId) {
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  return useMutation({
    mutationFn: async ({ filename, mimeType, fileSize, fileData, metadata = {} }) => {
      // DEC-04: Client-side size pre-validation <= 50 MiB
      if (fileSize > 52428800) {
        throw new Error('File exceeds the maximum allowed 50 MiB size limit.');
      }

      const response = await apiClient.post(`/api/v1/documents/${documentId}/attachments`, {
        filename,
        mimeType,
        fileSize,
        fileData,
        metadata,
      });

      return response?.attachment || response?.data?.attachment || response;
    },
    onSuccess: (newAtt) => {
      queryClient.invalidateQueries({ queryKey: ['attachments', documentId] });
      addToast({
        title: 'Attachment Uploaded',
        message: `Successfully uploaded "${newAtt?.filename || 'evidence file'}"`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Upload Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useDownloadAttachment(documentId) {
  const { addToast } = useToast();

  return useMutation({
    mutationFn: async ({ attachmentId, filename }) => {
      const response = await apiClient.get(`/api/v1/documents/${documentId}/attachments/${attachmentId}/download`);
      const payload = response?.data || response;
      const signedUrl = payload?.signedUrl;

      if (!signedUrl) {
        throw new Error('Signed URL was not returned by the server.');
      }

      // Trigger browser download via signed URL
      const a = document.createElement('a');
      a.href = signedUrl;
      a.download = filename || 'attachment';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      return payload;
    },
    onSuccess: (_, vars) => {
      addToast({
        title: 'Download Initiated',
        message: `Generated secure signed URL for "${vars.filename}" (expires in 5 min)`,
        variant: 'default',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Download Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}

export function useDeleteAttachment(documentId) {
  const queryClient = useQueryClient();
  const { addToast } = useToast();

  return useMutation({
    mutationFn: async (attachmentId) => {
      const response = await apiClient.delete(`/api/v1/documents/${documentId}/attachments/${attachmentId}`);
      return response?.data || response;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['attachments', documentId] });
      addToast({
        title: 'Attachment Removed',
        message: 'Attachment permanently deleted from storage and metadata record purged',
        variant: 'default',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Delete Failed',
        message: err.message,
        variant: 'error',
      });
    },
  });
}
