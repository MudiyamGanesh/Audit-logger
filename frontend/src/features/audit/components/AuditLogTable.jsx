import React, { useState } from 'react';
import { History, Eye, Copy, Check } from 'lucide-react';
import { StatusBadge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { TableSkeleton } from '../../../components/common/LoadingSkeleton';
import { EmptyState } from '../../../components/common/EmptyState';
import { formatTimestamp, generateHumanSummary } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

export function AuditLogTable({
  logs = [],
  pagination = {},
  isLoading = false,
  onPageChange,
  onSelectLog,
  onFilterTrace,
}) {
  const [copiedId, setCopiedId] = useState(null);

  if (isLoading) {
    return <TableSkeleton rows={8} columns={6} />;
  }

  if (!logs || logs.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No audit events recorded"
        description="No audit trail events match your active filter criteria."
      />
    );
  }

  const { page = 1, totalPages = 1, total = 0 } = pagination;

  const handleCopyTrace = (id) => {
    if (id) {
      navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs table-fixed">
            <colgroup>
              <col className="w-[120px]" />
              <col className="w-[160px]" />
              <col className="w-[160px]" />
              <col className="w-[160px]" />
              <col className="w-auto" />
              <col className="w-[115px]" />
              <col className="w-[70px]" />
            </colgroup>
            <thead>
              <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 text-light-text-secondary dark:text-dark-text-secondary uppercase tracking-wider font-mono text-[10px]">
                <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                <th className="py-2.5 px-3 font-semibold">Actor</th>
                <th className="py-2.5 px-3 font-semibold">Action</th>
                <th className="py-2.5 px-3 font-semibold">Target Entity</th>
                <th className="py-2.5 px-3 font-semibold">Event Summary</th>
                <th className="py-2.5 px-3 font-semibold">Trace ID</th>
                <th className="py-2.5 px-3 font-semibold text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-border dark:divide-dark-border">
              {logs.map((log) => {
                const summary = generateHumanSummary(log.action, log.entity_type, log.old_data, log.new_data);
                const logDate = log.timestamp ? new Date(log.timestamp) : null;

                return (
                  <tr
                    key={log.id}
                    className="hover:bg-light-surface-2/50 dark:hover:bg-dark-surface-2/50 transition-colors"
                  >
                    {/* Timestamp */}
                    <td className="py-2.5 px-3 font-mono text-[11px] leading-tight">
                      <span className="text-light-text-primary dark:text-dark-text-primary block truncate">
                        {logDate ? logDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A'}
                      </span>
                      <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted tabular-nums block">
                        {logDate ? logDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}
                      </span>
                    </td>

                    {/* Actor */}
                    <td className="py-2.5 px-3">
                      <span
                        className="font-medium text-light-text-primary dark:text-dark-text-primary block truncate"
                        title={log.actor_email_snapshot || log.actor_name_snapshot || log.actor_id}
                      >
                        {log.actor_email_snapshot || log.actor_name_snapshot || truncateId(log.actor_id)}
                      </span>
                      {log.actor_role_snapshot && (
                        <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted block truncate">
                          {log.actor_role_snapshot}
                        </span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-2.5 px-3 overflow-hidden">
                      <div className="flex items-center">
                        <StatusBadge status={log.action} />
                      </div>
                    </td>

                    {/* Entity */}
                    <td className="py-2.5 px-3">
                      <span className="font-mono font-medium text-light-text-primary dark:text-dark-text-primary block truncate" title={log.entity_type}>
                        {log.entity_type}
                      </span>
                      <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted block truncate" title={log.entity_id}>
                        {truncateId(log.entity_id || '', 6, 4)}
                      </span>
                    </td>

                    {/* Summary */}
                    <td className="py-2.5 px-3 text-light-text-secondary dark:text-dark-text-secondary" title={summary}>
                      <span className="truncate block">
                        {summary}
                      </span>
                    </td>

                    {/* Trace / Correlation ID */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                        {log.correlation_id && onFilterTrace ? (
                          <button
                            type="button"
                            onClick={() => onFilterTrace(log.correlation_id)}
                            className="hover:text-brand-accent underline underline-offset-2 transition-colors cursor-pointer truncate"
                            title={`Filter logs matching trace ${log.correlation_id}`}
                          >
                            {truncateId(log.correlation_id, 4, 3)}
                          </button>
                        ) : (
                          <span className="truncate">{truncateId(log.correlation_id || 'N/A', 4, 3)}</span>
                        )}
                        {log.correlation_id && (
                          <button
                            type="button"
                            onClick={() => handleCopyTrace(log.correlation_id)}
                            className="p-0.5 rounded hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 text-light-text-muted hover:text-light-text-primary transition-colors shrink-0"
                            title="Copy Trace ID"
                          >
                            {copiedId === log.correlation_id ? (
                              <Check className="w-3 h-3 text-brand-accent" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-2.5 px-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSelectLog(log)}
                        aria-label="Inspect event details"
                        title="Inspect event details"
                        className="p-1 h-7 w-7 inline-flex items-center justify-center rounded-btn"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 text-xs text-light-text-secondary dark:text-dark-text-secondary">
          <div>
            Showing page <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">{page}</span> of{' '}
            <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">{totalPages}</span> ({total} events)
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
