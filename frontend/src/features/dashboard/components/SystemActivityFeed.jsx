import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useAppNavigate } from '../../demo/DemoContext';
import { Skeleton } from '../../../components/common/LoadingSkeleton';
import { formatRelativeTime } from '../../../utils/formatters';
import { formatActor } from './dashboardStyles';

export function SystemActivityFeed({ activity = [], isLoading = false, role, onSelectAuditLog }) {
  const navigate = useAppNavigate();

  // If role is explicitly provided, respect it; otherwise inspect activity source type
  const isAuditorOrAdmin = role
    ? role === 'ADMIN' || role === 'AUDITOR'
    : Array.isArray(activity) && activity.some((item) => item.sourceType === 'AUDIT_LOG' || (!item.sourceType && item.action));

  // For AUDITOR/ADMIN: Strictly filter to pure audit log details only
  // For USER: activity is the list of accessible document mutations/revisions
  const displayItems = isAuditorOrAdmin
    ? (Array.isArray(activity)
        ? activity.filter(
            (item) => item.sourceType === 'AUDIT_LOG' || (!item.sourceType && item.action)
          )
        : [])
    : (Array.isArray(activity) ? activity : []);

  return (
    <section className="bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-card p-4 sm:p-5 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between pb-3 border-b border-light-border dark:border-dark-border">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            {isAuditorOrAdmin ? 'Audit stream' : 'Document activity'}
          </h2>
          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
            {isAuditorOrAdmin
              ? 'Chronological audit log events'
              : 'Chronological updates on accessible documents'}
          </p>
        </div>
        <button
          onClick={() => navigate(isAuditorOrAdmin ? '/audit-logs' : '/documents')}
          className="text-xs text-brand-accent hover:text-brand-accent-hover font-medium flex items-center gap-1 transition-colors"
        >
          <span>{isAuditorOrAdmin ? 'Audit explorer' : 'All documents'}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Content — strictly overflow-y-auto overflow-x-hidden without negative margins */}
      <div className="mt-3 flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 divide-y divide-light-border dark:divide-dark-border">
        {isLoading ? (
          <div className="space-y-4 py-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center justify-between py-2">
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-56" />
                </div>
                <Skeleton className="h-3 w-16" />
              </div>
            ))}
          </div>
        ) : displayItems.length === 0 ? (
          <div className="py-12 text-center text-xs text-light-text-muted dark:text-dark-text-muted">
            {isAuditorOrAdmin
              ? 'No audit log activity recorded.'
              : 'No document activity recorded.'}
          </div>
        ) : (
          displayItems.map((item) => (
            <div
              key={item.id}
              onClick={() => {
                if (onSelectAuditLog) {
                  onSelectAuditLog(item.rawLog || item);
                } else {
                  navigate(item.link || (isAuditorOrAdmin ? '/audit-logs' : `/documents/${item.id}`));
                }
              }}
              className="py-2.5 px-2 flex items-start justify-between gap-3 group cursor-pointer hover:bg-light-surface-2/50 dark:hover:bg-dark-surface-2/40 rounded transition-colors min-w-0"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                {/* Line 1: Action/Status badge + Title/Entity description */}
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-xs font-mono font-medium shrink-0 ${
                      item.severity === 'HIGH' || item.status === 'ARCHIVED'
                        ? 'text-red-600 dark:text-red-400'
                        : item.severity === 'MEDIUM' || item.status === 'DRAFT'
                          ? 'text-amber-600 dark:text-amber-400'
                          : item.status === 'PUBLISHED'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-brand-accent dark:text-brand-accent'
                    }`}
                  >
                    {item.action || item.status || 'EVENT'}
                  </span>
                  <span className="text-xs text-light-text-primary dark:text-dark-text-primary group-hover:text-brand-accent transition-colors truncate">
                    {item.title && item.title !== item.action
                      ? item.title
                      : (item.description && item.description !== item.action
                          ? item.description
                          : (item.entityType ? `${item.entityType}${item.entityId ? ` #${String(item.entityId).substring(0, 8)}` : ''}` : 'Document'))}
                  </span>
                </div>

                {/* Line 2: Actor info & optional entity/role tag */}
                <div className="flex items-center gap-2 text-[11px] text-light-text-muted dark:text-dark-text-muted min-w-0">
                  {item.actor && (
                    <span className="truncate shrink-0">by {formatActor(item.actor)}</span>
                  )}
                  {item.entityType && (
                    <span className="truncate font-mono text-[10px] uppercase text-light-text-muted/80">
                      [{item.entityType}]
                    </span>
                  )}
                  {item.actorRole && (
                    <span className="truncate font-mono text-[10px] uppercase text-light-text-muted/80">
                      [{item.actorRole}]
                    </span>
                  )}
                </div>
              </div>

              {/* Timestamp */}
              <div className="text-right shrink-0 pt-0.5">
                <time className="text-[11px] font-mono tabular-nums text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                  {formatRelativeTime(item.timestamp)}
                </time>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
