import React from 'react';
import { Link } from 'react-router-dom';
import { Eye, Edit3, Trash2, ChevronLeft, ChevronRight, FileText, RotateCcw } from 'lucide-react';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { TableSkeleton } from '../../../components/common/LoadingSkeleton';
import { EmptyState } from '../../../components/common/EmptyState';
import { truncateId, formatRelativeTime } from '../../../utils/formatters';
import { useAuth } from '../../../context/AuthContext';
import { useDemo } from '../../demo/DemoContext';

export function DocumentTable({
  documents = [],
  pagination = {},
  isLoading = false,
  onPageChange,
  onEdit,
  onDelete,
  onRestore,
}) {
  const { user, role } = useAuth();
  const { basePath } = useDemo();

  if (isLoading) {
    return <TableSkeleton rows={5} columns={5} />;
  }

  if (!documents || documents.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No documents found"
        description="No documents match your query or filters. Create a new document to get started."
      />
    );
  }

  const { page = 1, totalPages = 1, total = 0 } = pagination;

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 text-light-text-secondary dark:text-dark-text-secondary uppercase tracking-wider font-mono text-[10px]">
              <th className="py-3 px-4 font-semibold">Title</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold">Classification</th>
              <th className="py-3 px-4 font-semibold">Author</th>
              <th className="py-3 px-4 font-semibold">Last Modified</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-light-border dark:divide-dark-border">
            {documents.map((doc) => {
              const isAuthor = user?.id && doc.created_by === user.id;
              const canEdit = isAuthor || role === 'ADMIN';
              const canDelete = isAuthor || role === 'ADMIN';
              // Check if document is an auditor working paper
              const isWorkingPaper = doc.metadata?.type === 'WORKING_PAPER' || (isAuthor && role === 'AUDITOR');

              return (
                <tr
                  key={doc.id}
                  className="hover:bg-light-surface-2/50 dark:hover:bg-dark-surface-2/50 transition-colors"
                >
                  {/* Title & Preview */}
                  <td className="py-3 px-4">
                    <Link
                      to={`${basePath}/documents/${doc.id}`}
                      className="font-medium text-light-text-primary dark:text-dark-text-primary hover:text-brand-accent dark:hover:text-brand-accent transition-colors block max-w-xs sm:max-w-sm truncate"
                    >
                      {doc.title}
                    </Link>
                    <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted block">
                      ID: {truncateId(doc.id)}
                    </span>
                  </td>

                  {/* Status Badge */}
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <StatusBadge status={doc.status} />
                      {doc.deleted_at && (
                        <Badge variant="muted" size="sm">
                          DELETED
                        </Badge>
                      )}
                    </div>
                  </td>

                  {/* Classification / Working Paper */}
                  <td className="py-3 px-4">
                    {isWorkingPaper ? (
                      <Badge variant="working-paper">WORKING PAPER</Badge>
                    ) : (
                      <span className="text-[11px] text-light-text-muted dark:text-dark-text-muted font-mono">
                        Standard Doc
                      </span>
                    )}
                  </td>

                  {/* Author */}
                  <td className="py-3 px-4 font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary">
                    {isAuthor ? (
                      <span className="text-brand-accent font-semibold">You</span>
                    ) : (
                      truncateId(doc.created_by || 'Unknown')
                    )}
                  </td>

                  {/* Last Modified */}
                  <td className="py-3 px-4 text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                    {formatRelativeTime(doc.updated_at || doc.created_at)}
                  </td>

                  {/* Actions */}
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Link to={`/documents/${doc.id}`}>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`View ${doc.title}`}
                          title="View Document"
                          className="p-1.5 h-8 w-8"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                      </Link>

                      {doc.deleted_at ? (
                        canDelete && onRestore && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onRestore(doc)}
                            aria-label={`Restore ${doc.title}`}
                            title="Restore Document"
                            className="p-1.5 h-8 w-8 text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </Button>
                        )
                      ) : (
                        <>
                          {canEdit && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onEdit(doc)}
                              aria-label={`Edit ${doc.title}`}
                              title="Edit Document"
                              className="p-1.5 h-8 w-8"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </Button>
                          )}

                          {canDelete && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onDelete(doc)}
                              aria-label={`Delete ${doc.title}`}
                              title="Delete Document"
                              className="p-1.5 h-8 w-8 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 text-xs text-light-text-secondary dark:text-dark-text-secondary">
          <div>
            Showing page <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">{page}</span> of{' '}
            <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">{totalPages}</span> ({total} total)
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
