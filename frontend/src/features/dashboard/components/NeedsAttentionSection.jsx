import React from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useAppNavigate } from '../../demo/DemoContext';
import { Skeleton } from '../../../components/common/LoadingSkeleton';
import { formatRelativeTime } from '../../../utils/formatters';
import { getStatusTextColor, formatContextTitle, cleanDescription } from './dashboardStyles';

export function NeedsAttentionSection({ items = [], isLoading = false, role }) {
  const navigate = useAppNavigate();

  // If role is explicitly provided, respect it; otherwise inspect if items contain incident/alert markers
  const isAuditorOrAdmin = role
    ? role === 'ADMIN' || role === 'AUDITOR'
    : Array.isArray(items) && items.some((item) => item.referenceId || item.priorityWeight || item.sourceType === 'INCIDENT' || item.sourceType === 'ANOMALY');

  // Client-side deduplication to ensure zero duplicate items or titles ever appear in the UI
  const uniqueItems = React.useMemo(() => {
    if (!Array.isArray(items)) return [];
    const seenTitles = new Set();
    const seenIncidentIds = new Set();
    const result = [];

    for (const item of items) {
      const normTitle = (item.title || '').trim().toLowerCase();
      const targetId = item.incidentId || (item.sourceType === 'INCIDENT' ? item.sourceId : null);

      if (seenTitles.has(normTitle)) continue;
      if (targetId && seenIncidentIds.has(targetId)) continue;

      seenTitles.add(normTitle);
      if (targetId) seenIncidentIds.add(targetId);
      result.push(item);
    }
    return result;
  }, [items]);

  return (
    <section className="bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-card p-4 sm:p-5 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between pb-3 border-b border-light-border dark:border-dark-border">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
              {isAuditorOrAdmin ? 'Incident details' : 'Needs attention'}
            </h2>
            {uniqueItems.length > 0 && (
              <span className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
                ({uniqueItems.length})
              </span>
            )}
          </div>
          <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
            {isAuditorOrAdmin
              ? 'High-priority unresolved security items'
              : 'Actionable items requiring your completion or review'}
          </p>
        </div>
        <button
          onClick={() => navigate(isAuditorOrAdmin ? '/incidents' : '/documents')}
          className="text-xs text-brand-accent hover:text-brand-accent-hover font-medium flex items-center gap-1 transition-colors"
        >
          <span>{isAuditorOrAdmin ? 'Incidents' : 'Documents'}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Content — strictly overflow-y-auto overflow-x-hidden without negative margins */}
      <div className="mt-3 flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 divide-y divide-light-border dark:divide-dark-border">
        {isLoading ? (
          <div className="space-y-3 py-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="py-2 space-y-1.5">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3 w-60" />
              </div>
            ))}
          </div>
        ) : uniqueItems.length === 0 ? (
          <div className="py-8 flex flex-col items-center justify-center text-center space-y-1.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" strokeWidth={1.5} />
            <div className="text-xs font-medium text-light-text-primary dark:text-dark-text-primary">
              No items need attention
            </div>
            <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted">
              {isAuditorOrAdmin
                ? 'All active security incidents and alerts are triaged.'
                : 'All accessible documents are published or up to date.'}
            </p>
          </div>
        ) : (
          uniqueItems.map((item) => (
            <div
              key={item.id}
              onClick={() => item.link && navigate(item.link)}
              className="py-2.5 px-2 flex items-start justify-between gap-3 group cursor-pointer hover:bg-light-surface-2/50 dark:hover:bg-dark-surface-2/40 rounded transition-colors min-w-0"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`text-xs shrink-0 ${getStatusTextColor(item.severity)}`}>
                    {item.severity}
                  </span>
                  <span className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary group-hover:text-brand-accent transition-colors truncate">
                    {formatContextTitle(item.title)}
                  </span>
                </div>

                <div className="text-xs text-light-text-secondary dark:text-dark-text-secondary truncate">
                  {cleanDescription(item.reason, item.status)}
                </div>

                <div className="flex items-center gap-2 text-[11px] text-light-text-muted dark:text-dark-text-muted min-w-0">
                  {item.referenceId && (
                    <span className="font-mono shrink-0">#{item.referenceId}</span>
                  )}
                  {item.status && (
                    <span className={`truncate font-medium ${getStatusTextColor(item.status)}`}>
                      {item.referenceId ? '· ' : ''}{item.status.replace('_', ' ')}
                    </span>
                  )}
                </div>
              </div>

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
