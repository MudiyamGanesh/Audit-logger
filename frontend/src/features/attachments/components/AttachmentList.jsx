import React, { useState } from 'react';
import { Download, Trash2, File, Paperclip, Loader2 } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { TableSkeleton } from '../../../components/common/LoadingSkeleton';
import { EmptyState } from '../../../components/common/EmptyState';
import { formatBytes, truncateId, formatDate } from '../../../utils/formatters';
import { useAuth } from '../../../context/AuthContext';

export function AttachmentList({
  attachments = [],
  isLoading = false,
  onDownload,
  onDelete,
  canDelete = false,
  isDownloading = false,
  isDeleting = false,
}) {
  const { user, role } = useAuth();
  const [deletingAttachment, setDeletingAttachment] = useState(null);

  if (isLoading) {
    return <TableSkeleton rows={3} columns={4} />;
  }

  if (!attachments || attachments.length === 0) {
    return (
      <EmptyState
        icon={Paperclip}
        title="No attachments uploaded"
        description="Attach supporting evidence files (up to 50 MiB) to associate them with this document."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 text-light-text-secondary dark:text-dark-text-secondary uppercase tracking-wider font-mono text-[10px]">
              <th className="py-3 px-4 font-semibold">Filename</th>
              <th className="py-3 px-4 font-semibold">Format</th>
              <th className="py-3 px-4 font-semibold">File Size</th>
              <th className="py-3 px-4 font-semibold">Uploaded</th>
              <th className="py-3 px-4 font-semibold">Uploader</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border">
            {attachments.map((att) => {
              const isUploader = user?.id && att.uploader_id === user.id;
              const hasDeletePermission = canDelete || isUploader || role === 'ADMIN';

              return (
                <tr
                  key={att.id}
                  className="hover:bg-light-surface-2/50 dark:hover:bg-dark-surface-2/50 transition-colors"
                >
                  {/* Filename */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <File className="w-4 h-4 text-brand-accent shrink-0" />
                      <span className="font-medium text-light-text-primary dark:text-dark-text-primary truncate max-w-xs">
                        {att.filename}
                      </span>
                    </div>
                  </td>

                  {/* Format */}
                  <td className="py-3 px-4 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                    {att.mime_type}
                  </td>

                  {/* Size */}
                  <td className="py-3 px-4 font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                    {formatBytes(att.file_size)}
                  </td>

                  {/* Uploaded */}
                  <td className="py-3 px-4 text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                    {formatDate(att.uploaded_at)}
                  </td>

                  {/* Uploader */}
                  <td className="py-3 px-4 font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                    {isUploader ? (
                      <span className="text-brand-accent font-semibold">You</span>
                    ) : (
                      truncateId(att.uploader_id)
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onDownload(att)}
                        disabled={isDownloading}
                        aria-label={`Download ${att.filename}`}
                        title="Download file with 5-minute signed URL"
                        className="p-1.5 h-8 w-8"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </Button>

                      {hasDeletePermission && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDeletingAttachment(att)}
                          disabled={isDeleting}
                          aria-label={`Delete ${att.filename}`}
                          title="Delete Attachment"
                          className="p-1.5 h-8 w-8 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Modal */}
      <Dialog
        isOpen={Boolean(deletingAttachment)}
        onClose={() => setDeletingAttachment(null)}
        title="Delete Attachment"
        description="Permanently delete this attachment from storage? This action cannot be undone."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border">
            <p className="font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
              {deletingAttachment?.filename}
            </p>
            <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
              Size: {formatBytes(deletingAttachment?.file_size)}
            </p>
          </div>

          <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
            <Button
              variant="ghost"
              onClick={() => setDeletingAttachment(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (deletingAttachment) {
                  try {
                    await onDelete(deletingAttachment.id);
                  } finally {
                    setDeletingAttachment(null);
                  }
                }
              }}
              isLoading={isDeleting}
            >
              Permanently Remove
            </Button>
          </DialogFooter>
        </div>
      </Dialog>
    </div>
  );
}
