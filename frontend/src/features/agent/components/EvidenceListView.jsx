import React from 'react';
import { History, ArrowRight } from 'lucide-react';
import { formatRelativeTime } from '../../../utils/formatters';

const ACTION_COLORS = {
  CREATE: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  UPDATE: 'text-brand-accent font-semibold',
  DELETE: 'text-red-600 dark:text-red-400 font-semibold',
  SOFT_DELETE: 'text-red-600 dark:text-red-400 font-semibold',
  SUSPEND: 'text-amber-600 dark:text-amber-400 font-semibold',
  ACTIVATE: 'text-emerald-600 dark:text-emerald-400 font-semibold',
  INVITE: 'text-brand-accent font-semibold'
};

/**
 * EvidenceListView: Tabular view of immutable audit records and forensic evidence
 */
export function EvidenceListView({ data = {}, onNavigate }) {
  const { title = 'Audit Evidence Trail', summary, items = [] } = data;

  return (
    <div className="space-y-3 font-sans text-xs">
      <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-brand-accent shrink-0" />
          <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
            {title}
          </h3>
          <span className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
            ({items.length} records)
          </span>
        </div>
        <button
          onClick={() => onNavigate && onNavigate('/audit-logs')}
          className="text-xs text-brand-accent hover:text-brand-accent-hover font-medium flex items-center gap-1 transition-colors"
        >
          <span>Audit explorer</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {summary && (
        <p className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
          {summary}
        </p>
      )}

      {items.length === 0 ? (
        <div className="py-6 text-center text-light-text-muted dark:text-dark-text-muted">
          No audit evidence records returned for this query.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/50 dark:bg-dark-surface-2/50 text-[10px] font-mono uppercase text-light-text-muted dark:text-dark-text-muted">
                <th className="px-3 py-2 font-semibold">Timestamp</th>
                <th className="px-3 py-2 font-semibold">Action</th>
                <th className="px-3 py-2 font-semibold">Entity</th>
                <th className="px-3 py-2 font-semibold">Actor</th>
                <th className="px-3 py-2 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border">
              {items.map((item, idx) => {
                const actionClass = ACTION_COLORS[item.action] || 'text-light-text-primary dark:text-dark-text-primary font-medium';
                return (
                  <tr key={item.id || idx} className="hover:bg-light-surface-2/40 dark:hover:bg-dark-surface-2/40 transition-colors">
                    <td className="px-3 py-2 font-mono text-[11px] tabular-nums text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                      {item.timestamp ? formatRelativeTime(item.timestamp) : 'Recent'}
                    </td>
                    <td className="px-3 py-2">
                      <span className={actionClass}>
                        {item.action || 'LOGGED'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[11px]">
                      <div className="font-medium text-light-text-primary dark:text-dark-text-primary truncate max-w-[180px]">
                        {item.document_title || item.entity_name || item.entity_title || item.title || item.entity_type}
                      </div>
                      {item.entity_id && (
                        <div className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                          #{String(item.entity_id).substring(0, 8)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-light-text-secondary dark:text-dark-text-secondary truncate max-w-[140px]">
                      {item.actor || 'system'}
                    </td>
                    <td className="px-3 py-2 text-light-text-primary dark:text-dark-text-primary max-w-[200px] truncate">
                      {item.details || item.summary || 'Verified state entry'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
