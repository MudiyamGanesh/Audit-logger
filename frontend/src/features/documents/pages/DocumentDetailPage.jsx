import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAppNavigate } from '../../demo/DemoContext';
import {
  ArrowLeft,
  Edit3,
  Trash2,
  Calendar,
  User,
  Paperclip,
  History,
  FileText,
  ShieldAlert,
  GitCommit,
  RotateCcw,
  CheckCircle,
  Send,
  Archive,
  RotateCw,
  AlertTriangle,
  Activity
} from 'lucide-react';
import { useDocument, useUpdateDocument, useDeleteDocument, useRestoreDocument } from '../hooks/useDocuments';
import { useDocumentVersions } from '../../versions/hooks/useDocumentVersions';
import { useAttachments, useUploadAttachment, useDownloadAttachment, useDeleteAttachment } from '../../attachments/hooks/useAttachments';
import { DocumentEditorModal } from '../components/DocumentEditorModal';
import { DocumentVersionList } from '../../versions/components/DocumentVersionList';
import { VersionCompareModal } from '../../versions/components/VersionCompareModal';
import { VersionDetailModal } from '../../versions/components/VersionDetailModal';
import { DocumentActivityTimeline } from '../components/DocumentActivityTimeline';
import { AttachmentDropzone } from '../../attachments/components/AttachmentDropzone';
import { AttachmentList } from '../../attachments/components/AttachmentList';
import { Button } from '../../../components/common/Button';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { Skeleton } from '../../../components/common/LoadingSkeleton';
import { formatTimestamp } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';
import { useAuth } from '../../../context/AuthContext';

export function DocumentDetailPage() {
  const { id } = useParams();
  const navigate = useAppNavigate();
  const { user, role } = useAuth();

  const [activeTab, setActiveTab] = useState('content'); // 'content' | 'versions' | 'attachments' | 'activity'
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [permanentDelete, setPermanentDelete] = useState(false);
  const [selectedVersionForInspection, setSelectedVersionForInspection] = useState(null);

  // Compare versions modal state
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [compareV1, setCompareV1] = useState(null);
  const [compareV2, setCompareV2] = useState(null);

  // Queries
  const { data: document, isLoading: isDocLoading, isError, error } = useDocument(id);
  const { data: versions = [], isLoading: isVersionsLoading } = useDocumentVersions(id);
  const { data: attachments = [], isLoading: isAttachmentsLoading } = useAttachments(id);

  // Mutations
  const updateMutation = useUpdateDocument(id);
  const deleteMutation = useDeleteDocument();
  const restoreMutation = useRestoreDocument(id);
  const uploadAttachmentMutation = useUploadAttachment(id);
  const downloadAttachmentMutation = useDownloadAttachment(id);
  const deleteAttachmentMutation = useDeleteAttachment(id);

  if (isDocLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  if (isError || !document) {
    return (
      <div className="p-8 text-center space-y-4">
        <h2 className="text-lg font-bold text-light-text-primary dark:text-dark-text-primary">
          Document Not Found
        </h2>
        <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary">
          {error?.message || 'The requested document could not be retrieved or you do not have permission.'}
        </p>
        <Link to="/documents">
          <Button variant="outline" size="sm">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Documents</span>
          </Button>
        </Link>
      </div>
    );
  }

  const isAuthor = user?.id && document.created_by === user.id;
  const canEdit = isAuthor || role === 'ADMIN';
  const canDelete = isAuthor || role === 'ADMIN';
  const isWorkingPaper = document.metadata?.type === 'WORKING_PAPER' || (isAuthor && role === 'AUDITOR');

  const handleStatusTransition = async (newStatus, summary) => {
    try {
      await updateMutation.mutateAsync({
        status: newStatus,
        change_summary: summary || `Status transitioned to ${newStatus}`,
      });
    } catch {
      // Error handled by mutation toast
    }
  };

  const handleRestore = async () => {
    try {
      await restoreMutation.mutateAsync();
    } catch {
      // Error handled by mutation toast
    }
  };

  const handleEditSubmit = async (payload) => {
    try {
      await updateMutation.mutateAsync(payload);
    } finally {
      setIsEditModalOpen(false);
    }
  };

  const handleDeleteConfirm = async () => {
    try {
      await deleteMutation.mutateAsync({ id, permanent: permanentDelete });
      navigate('/documents');
    } finally {
      setIsDeleteModalOpen(false);
      setPermanentDelete(false);
    }
  };

  const handleOpenCompare = (v1, v2) => {
    setCompareV1(v1);
    setCompareV2(v2);
    setIsCompareModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top back navigation and actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/documents">
            <Button variant="outline" size="sm" className="h-9 w-9 p-0" title="Back to documents">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
                {document.title}
              </h1>
              <StatusBadge status={document.status} />
              {isWorkingPaper && <Badge variant="working-paper">AUDIT WORKING PAPER</Badge>}
            </div>
            <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
              UUID: {document.id}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Status Progression Workflow Actions */}
          {!document.deleted_at && canEdit && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {document.status === 'DRAFT' && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => handleStatusTransition('IN_REVIEW', 'Submitted document for compliance review')}
                  isLoading={updateMutation.isPending}
                  title="Submit this draft for review"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit for Review</span>
                </Button>
              )}

              {document.status === 'IN_REVIEW' && (
                <>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleStatusTransition('PUBLISHED', 'Approved and published document')}
                    isLoading={updateMutation.isPending}
                    title="Approve and publish document"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Approve & Publish</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleStatusTransition('DRAFT', 'Returned document to draft status')}
                    isLoading={updateMutation.isPending}
                    title="Return to draft for further changes"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Return to Draft</span>
                  </Button>
                </>
              )}

              {document.status === 'PUBLISHED' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStatusTransition('ARCHIVED', 'Archived document')}
                  isLoading={updateMutation.isPending}
                  title="Archive this document"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive</span>
                </Button>
              )}

              {document.status === 'ARCHIVED' && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleStatusTransition('DRAFT', 'Reopened archived document as draft')}
                  isLoading={updateMutation.isPending}
                  title="Reopen as draft"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Reopen as Draft</span>
                </Button>
              )}
            </div>
          )}

          {canEdit && !document.deleted_at && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditModalOpen(true)}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Document</span>
            </Button>
          )}

          {canDelete && !document.deleted_at && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsDeleteModalOpen(true)}
              className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </Button>
          )}
        </div>
      </div>

      {/* Soft-Deletion Alert Banner */}
      {document.deleted_at && (
        <div className="p-4 rounded-card bg-rose-500/10 border border-rose-500/30 text-rose-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">This document is soft-deleted.</span>
              <p className="text-[11px] text-rose-400 mt-0.5">
                Deleted on {formatTimestamp(document.deleted_at)}. It is excluded from standard views but preserved in the audit log.
              </p>
            </div>
          </div>
          {canDelete && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleRestore}
              isLoading={restoreMutation.isPending}
              className="border-rose-500/40 text-rose-500 hover:bg-rose-500/20 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore Document</span>
            </Button>
          )}
        </div>
      )}

      {/* Meta Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 text-xs">
        <div>
          <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
            Author
          </span>
          <span className="font-medium text-light-text-primary dark:text-dark-text-primary mt-0.5 block truncate">
            {isAuthor ? 'You (Current User)' : truncateId(document.created_by)}
          </span>
        </div>

        <div>
          <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
            Created At
          </span>
          <span className="font-mono text-light-text-secondary dark:text-dark-text-secondary mt-0.5 block truncate">
            {formatTimestamp(document.created_at)}
          </span>
        </div>

        <div>
          <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
            Last Updated
          </span>
          <span className="font-mono text-light-text-secondary dark:text-dark-text-secondary mt-0.5 block truncate">
            {formatTimestamp(document.updated_at)}
          </span>
        </div>

        <div>
          <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
            Revisions & Evidence
          </span>
          <span className="font-mono text-light-text-secondary dark:text-dark-text-secondary mt-0.5 block">
            {versions.length} revisions &bull; {attachments.length} files
          </span>
        </div>
      </div>

      {/* DEC-05 Notice if working paper */}
      {isWorkingPaper && (
        <div className="p-3.5 rounded-card bg-brand-midnight text-brand-neutral border border-brand-accent/40 flex items-start gap-2.5 text-xs">
          <ShieldAlert className="w-4 h-4 text-brand-accent shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-white">Compliance Working Paper</span>
            <p className="text-[11px] text-brand-neutral/80 mt-0.5">
              Under DEC-05, this document represents an auditor working paper. All revision updates and attached evidence files are retained with cryptographic audit attribution.
            </p>
          </div>
        </div>
      )}

      {/* Tabs navigation */}
      <div className="border-b border-light-border dark:border-dark-border flex items-center gap-6 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('content')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'content'
              ? 'border-brand-accent text-brand-accent'
              : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary dark:hover:text-dark-text-primary'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Document Body</span>
        </button>

        <button
          onClick={() => setActiveTab('versions')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'versions'
              ? 'border-brand-accent text-brand-accent'
              : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary dark:hover:text-dark-text-primary'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Revisions ({versions.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('attachments')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'attachments'
              ? 'border-brand-accent text-brand-accent'
              : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary dark:hover:text-dark-text-primary'
          }`}
        >
          <Paperclip className="w-4 h-4" />
          <span>Evidence Files ({attachments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('activity')}
          className={`pb-3 flex items-center gap-2 border-b-2 transition-colors ${
            activeTab === 'activity'
              ? 'border-brand-accent text-brand-accent'
              : 'border-transparent text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary dark:hover:text-dark-text-primary'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Audit Activity</span>
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === 'content' && (
        <Card>
          <CardContent className="pt-6">
            {document.content ? (
              <div className="prose dark:prose-invert max-w-none text-xs sm:text-sm text-light-text-primary dark:text-dark-text-primary whitespace-pre-wrap font-sans leading-relaxed">
                {document.content}
              </div>
            ) : (
              <p className="text-xs italic text-light-text-muted dark:text-dark-text-muted">
                No body content has been written for this document yet. Click &quot;Edit Document&quot; above to add content.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'versions' && (
        <Card>
          <CardContent className="pt-6">
            <DocumentVersionList
              versions={versions}
              isLoading={isVersionsLoading}
              onCompare={handleOpenCompare}
              onInspect={(ver) => setSelectedVersionForInspection(ver)}
            />
          </CardContent>
        </Card>
      )}

      {activeTab === 'activity' && (
        <Card>
          <CardContent className="pt-6">
            <DocumentActivityTimeline documentId={id} />
          </CardContent>
        </Card>
      )}

      {activeTab === 'attachments' && (
        <div className="space-y-6">
          {/* Upload Dropzone (enabled for author or ADMIN) */}
          {(canEdit || isAuthor) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Upload Evidence Attachment</CardTitle>
              </CardHeader>
              <CardContent>
                <AttachmentDropzone
                  onUpload={(filePayload) => uploadAttachmentMutation.mutate(filePayload)}
                  isUploading={uploadAttachmentMutation.isPending}
                />
              </CardContent>
            </Card>
          )}

          {/* Attachments List */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Associated Evidence Files</CardTitle>
            </CardHeader>
            <CardContent>
              <AttachmentList
                attachments={attachments}
                isLoading={isAttachmentsLoading}
                onDownload={(att) => downloadAttachmentMutation.mutate({ attachmentId: att.id, filename: att.filename })}
                onDelete={(attId) => deleteAttachmentMutation.mutate(attId)}
                canDelete={canDelete}
                isDownloading={downloadAttachmentMutation.isPending}
                isDeleting={deleteAttachmentMutation.isPending}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Edit Document Modal */}
      <DocumentEditorModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        initialData={document}
        onSubmit={handleEditSubmit}
        isLoading={updateMutation.isPending}
      />

      {/* Version Compare Modal */}
      <VersionCompareModal
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        documentId={id}
        versions={versions}
        initialV1={compareV1}
        initialV2={compareV2}
      />

      {/* Delete Confirmation Modal */}
      <Dialog
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setPermanentDelete(false);
        }}
        title="Confirm Document Deletion"
        description="Are you sure you want to delete this document? The action will be permanently recorded in the audit logs."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border">
            <p className="font-semibold text-light-text-primary dark:text-dark-text-primary">
              {document.title}
            </p>
            <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
              UUID: {document.id}
            </p>
          </div>

          {role === 'ADMIN' && (
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={permanentDelete}
                onChange={(e) => setPermanentDelete(e.target.checked)}
                className="rounded border-light-border dark:border-dark-border text-brand-accent focus:ring-brand-accent mt-0.5"
              />
              <div>
                <span className="font-semibold text-light-text-primary dark:text-dark-text-primary block">
                  Hard Delete (Permanent Removal)
                </span>
                <span className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  Permanently purge this document and all attached storage objects from the database. Default is reversible soft-deletion.
                </span>
              </div>
            </label>
          )}

          <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
            <Button
              variant="ghost"
              onClick={() => {
                setIsDeleteModalOpen(false);
                setPermanentDelete(false);
              }}
              disabled={deleteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleDeleteConfirm}
              isLoading={deleteMutation.isPending}
            >
              {permanentDelete ? 'Permanently Delete' : 'Soft Delete Document'}
            </Button>
          </DialogFooter>
        </div>
      </Dialog>
      {/* Version Detail / Snapshot Modal */}
      <VersionDetailModal
        isOpen={!!selectedVersionForInspection}
        onClose={() => setSelectedVersionForInspection(null)}
        version={selectedVersionForInspection}
      />
    </div>
  );
}
