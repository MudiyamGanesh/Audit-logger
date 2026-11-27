import React, { useState } from 'react';
import { Plus, ShieldAlert } from 'lucide-react';
import { useDocuments, useCreateDocument, useUpdateDocument, useDeleteDocument, useRestoreDocument } from '../hooks/useDocuments';
import { DocumentFilters } from '../components/DocumentFilters';
import { DocumentTable } from '../components/DocumentTable';
import { DocumentEditorModal } from '../components/DocumentEditorModal';
import { Button } from '../../../components/common/Button';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { Badge } from '../../../components/common/Badge';
import { useAuth } from '../../../context/AuthContext';

export function DocumentListPage() {
  const { role, user } = useAuth();

  // Filter and pagination state
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [includeDeleted, setIncludeDeleted] = useState(false);

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);
  const [deletingDoc, setDeletingDoc] = useState(null);
  const [permanentDelete, setPermanentDelete] = useState(false);

  // Queries and mutations
  const { data, isLoading } = useDocuments({
    page,
    limit: 15,
    status,
    search,
    includeDeleted,
  });

  const createMutation = useCreateDocument();
  const updateMutation = useUpdateDocument(editingDoc?.id);
  const deleteMutation = useDeleteDocument();
  const restoreMutation = useRestoreDocument();

  const handleCreate = async (docData) => {
    // If auditor, tag metadata with type WORKING_PAPER per DEC-05
    const payload = {
      ...docData,
      metadata: role === 'AUDITOR' ? { type: 'WORKING_PAPER' } : {},
    };
    try {
      await createMutation.mutateAsync(payload);
    } finally {
      setIsCreateModalOpen(false);
    }
  };

  const handleUpdate = async (docData) => {
    try {
      await updateMutation.mutateAsync(docData);
    } finally {
      setEditingDoc(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingDoc) return;
    try {
      await deleteMutation.mutateAsync({
        id: deletingDoc.id,
        permanent: permanentDelete,
      });
    } finally {
      setDeletingDoc(null);
      setPermanentDelete(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Documents
          </h1>
          <p className="text-xs sm:text-sm text-light-text-secondary dark:text-dark-text-secondary mt-1">
            Create, manage, and inspect verified documents and working papers under row-level security.
          </p>
        </div>

        <div>
          <Button
            variant="primary"
            onClick={() => setIsCreateModalOpen(true)}
            className="w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{role === 'AUDITOR' ? 'New Working Paper' : 'Create'}</span>
          </Button>
        </div>
      </div>

      {/* DEC-05 Working Paper Callout for Auditors */}
      {role === 'AUDITOR' && (
        <div className="p-4 rounded-card bg-brand-midnight text-brand-neutral border border-brand-accent/40 shadow-dark-elevation-1 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-brand-accent shrink-0 mt-0.5" />
          <div className="text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">Auditor Working Paper Policy (DEC-05 Option B)</span>
              <Badge variant="working-paper">ACTIVE GOVERNANCE</Badge>
            </div>
            <p className="text-brand-neutral/80 mt-1 leading-relaxed">
              As an Auditor, you possess author-scoped CRUD permissions. Documents you author are automatically designated as compliance Audit Working Papers. You can create, revise, attach evidence to, and soft-delete your own working papers.
            </p>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm">
        <DocumentFilters
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          status={status}
          onStatusChange={(val) => {
            setStatus(val);
            setPage(1);
          }}
          includeDeleted={includeDeleted}
          onIncludeDeletedChange={(val) => {
            setIncludeDeleted(val);
            setPage(1);
          }}
          canIncludeDeleted={role === 'ADMIN'}
        />
      </div>

      {/* Documents Data Table */}
      <DocumentTable
        documents={data?.documents || []}
        pagination={data?.pagination || {}}
        isLoading={isLoading}
        onPageChange={(newPage) => setPage(newPage)}
        onEdit={(doc) => setEditingDoc(doc)}
        onDelete={(doc) => setDeletingDoc(doc)}
        onRestore={(doc) => restoreMutation.mutate(doc.id)}
      />

      {/* Create Modal */}
      <DocumentEditorModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreate}
        isLoading={createMutation.isPending}
      />

      {/* Edit Modal */}
      {editingDoc && (
        <DocumentEditorModal
          isOpen={Boolean(editingDoc)}
          onClose={() => setEditingDoc(null)}
          initialData={editingDoc}
          onSubmit={handleUpdate}
          isLoading={updateMutation.isPending}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(deletingDoc)}
        onClose={() => {
          setDeletingDoc(null);
          setPermanentDelete(false);
        }}
        title="Confirm Document Deletion"
        description="Are you sure you want to delete this document? All actions are permanently recorded in the audit trail."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border">
            <p className="font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
              {deletingDoc?.title}
            </p>
            <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
              UUID: {deletingDoc?.id}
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
                setDeletingDoc(null);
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
    </div>
  );
}
