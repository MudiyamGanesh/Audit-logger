import React from 'react';
import { FileText, ArrowRight, Clock, Shield } from 'lucide-react';
import { formatRelativeTime } from '../../../utils/formatters';

const STATUS_TEXT = {
  PUBLISHED: 'text-emerald-600 dark:text-emerald-400 font-medium',
  IN_REVIEW: 'text-amber-600 dark:text-amber-400 font-medium',
  DRAFT: 'text-brand-accent font-medium',
  ARCHIVED: 'text-light-text-muted dark:text-dark-text-muted'
};

/**
 * DocumentListView: Interactive document records presentation for document searches and lifecycle questions
 */
export function DocumentListView({ data = {}, onNavigate }) {
  const { title = 'Document Records', summary, documents = [] } = data;

  return (
    <div className="space-y-3 font-sans text-xs">
      <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-brand-accent shrink-0" />
          <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
            {title}
          </h3>
          <span className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
            ({documents.length})
          </span>
        </div>
        <button
          onClick={() => onNavigate && onNavigate('/documents')}
          className="text-xs text-brand-accent hover:text-brand-accent-hover font-medium flex items-center gap-1 transition-colors"
        >
          <span>All documents</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {summary && (
        <p className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
          {summary}
        </p>
      )}

      {documents.length === 0 ? (
        <div className="py-6 text-center text-light-text-muted dark:text-dark-text-muted">
          No matching documents found.
        </div>
      ) : (
        <div className="divide-y divide-light-border dark:divide-dark-border rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 overflow-hidden">
          {documents.map((doc) => {
            const statusClass = STATUS_TEXT[doc.status] || 'text-light-text-secondary dark:text-dark-text-secondary';
            return (
              <div
                key={doc.id}
                onClick={() => onNavigate && onNavigate(`/documents/${doc.id}`)}
                className="p-3 flex items-center justify-between gap-3 hover:bg-light-surface-2/60 dark:hover:bg-dark-surface-2/60 cursor-pointer transition-colors group"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-light-text-primary dark:text-dark-text-primary group-hover:text-brand-accent transition-colors truncate">
                      {doc.title || doc.name || `Document #${String(doc.id || '').substring(0, 8)}`}
                    </span>
                    {doc.version != null && (
                      <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-badge bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary border border-light-border dark:border-dark-border">
                        v{doc.version}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px]">
                    <span className={statusClass}>
                      {doc.status}
                    </span>
                    {doc.classification && doc.classification !== 'UNKNOWN' && (
                      <span className="text-light-text-muted dark:text-dark-text-muted">
                        · {doc.classification}
                      </span>
                    )}
                    {doc.id && (
                      <span className="font-mono text-light-text-muted dark:text-dark-text-muted">
                        · #{String(doc.id).substring(0, 8)}
                      </span>
                    )}
                  </div>
                </div>

                {doc.updated_at && (
                  <div className="text-right shrink-0">
                    <span className="text-[11px] font-mono tabular-nums text-light-text-muted dark:text-dark-text-muted">
                      {formatRelativeTime(doc.updated_at)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
