import React from 'react';
import {
  History,
  FilePlus,
  FileEdit,
  Trash2,
  RotateCcw,
  Paperclip,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  User,
  ArrowRight
} from 'lucide-react';
import { useAuditLogs } from '../../audit/hooks/useAuditLogs';
import { TableSkeleton } from '../../../components/common/LoadingSkeleton';
import { EmptyState } from '../../../components/common/EmptyState';
import { Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { formatTimestamp } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

const ACTION_CONFIGS = {
  CREATE: {
    icon: FilePlus,
    color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30',
    label: 'Created Document',
  },
  UPDATE: {
    icon: FileEdit,
    color: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
    label: 'Modified Document',
  },
  DELETE: {
    icon: Trash2,
    color: 'text-rose-500 bg-rose-500/10 border-rose-500/30',
    label: 'Soft-Deleted',
  },
  RESTORE: {
    icon: RotateCcw,
    color: 'text-teal-500 bg-teal-500/10 border-teal-500/30',
    label: 'Restored Document',
  },
  ATTACHMENT_CREATE: {
    icon: Paperclip,
    color: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/30',
    label: 'Added Attachment',
  },
  ATTACHMENT_DELETE: {
    icon: Paperclip,
    color: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
    label: 'Removed Attachment',
  },
  STATUS_CHANGE: {
    icon: CheckCircle2,
    color: 'text-amber-500 bg-amber-500/10 border-amber-500/30',
    label: 'Status Changed',
  },
};

export function DocumentActivityTimeline({ documentId, onInspectAudit }) {
  const { data, isLoading, isError } = useAuditLogs({
    entityType: 'documents',
    entityId: documentId,
    limit: 50,
  });

  const [copiedId, setCopiedId] = React.useState(null);

  const logs = data?.auditLogs || [];

  const handleCopy = (id) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (isLoading) {
    return <TableSkeleton rows={4} columns={3} />;
  }

  if (isError) {
    return (
      <div className="p-4 rounded-card border border-rose-500/20 bg-rose-500/5 text-rose-400 text-xs flex items-center gap-2">
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>Failed to load audit activity timeline for this document.</span>
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No audit activity recorded"
        description="Audit operations performed on this document will automatically appear here with immutable cryptographic attribution."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <h3 className="text-sm font-semibold text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
          <History className="w-4 h-4 text-brand-accent" />
          <span>Audit Activity Timeline ({logs.length} events)</span>
        </h3>
        <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
          Immutable Append-Only Ledger
        </span>
      </div>

      <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-light-border dark:before:bg-dark-border">
        {logs.map((log, idx) => {
          const config = ACTION_CONFIGS[log.action] || {
            icon: History,
            color: 'text-slate-400 bg-slate-500/10 border-slate-500/30',
            label: log.action,
          };
          const Icon = config.icon;
          const isLatest = idx === 0;

          return (
            <div key={log.id} className="relative group">
              {/* Dot */}
              <div
                className={`absolute -left-6 top-2 w-4 h-4 rounded-full border-2 bg-light-surface-1 dark:bg-dark-surface-1 flex items-center justify-center ${
                  isLatest
                    ? 'border-brand-accent shadow-[0_0_8px_rgba(79,124,254,0.4)]'
                    : 'border-light-border dark:border-dark-border'
                }`}
              >
                <div className={`w-1.5 h-1.5 rounded-full ${isLatest ? 'bg-brand-accent' : 'bg-light-text-muted dark:bg-dark-text-muted'}`} />
              </div>

              {/* Card */}
              <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/40 dark:hover:border-brand-accent/40 transition-colors shadow-sm text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-light-border dark:border-dark-border">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-badge text-[10px] font-mono font-bold uppercase border ${config.color}`}>
                      <Icon className="w-3 h-3" />
                      <span>{log.action}</span>
                    </span>
                    <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">
                      {config.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                      {formatTimestamp(log.timestamp || log.created_at)}
                    </span>
                    {onInspectAudit && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onInspectAudit(log)}
                        className="h-6 text-[11px] px-2"
                      >
                        Inspect
                      </Button>
                    )}
                  </div>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-light-text-secondary dark:text-dark-text-secondary">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                      <User className="w-3 h-3 text-light-text-muted dark:text-dark-text-muted" />
                      <span>Operator:</span>
                      <strong className="text-light-text-primary dark:text-dark-text-primary">
                        {log.actor_email || truncateId(log.actor_id || 'System')}
                      </strong>
                    </span>

                    {log.actor_role && (
                      <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary font-semibold">
                        {log.actor_role}
                      </span>
                    )}
                  </div>

                  {/* Correlation ID */}
                  {log.correlation_id && (
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                      <span>trace:</span>
                      <span className="text-light-text-secondary dark:text-dark-text-secondary">
                        {truncateId(log.correlation_id)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(log.correlation_id)}
                        className="hover:text-light-text-primary dark:hover:text-dark-text-primary transition-colors"
                        title="Copy correlation trace ID"
                      >
                        {copiedId === log.correlation_id ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Changes / Details preview if present */}
                {log.details && Object.keys(log.details).length > 0 && (
                  <div className="mt-2.5 p-2 rounded bg-light-surface-2/60 dark:bg-dark-surface-2/40 border border-light-border/60 dark:border-dark-border/60 font-mono text-[10px] overflow-x-auto text-light-text-secondary dark:text-dark-text-secondary">
                    {log.details.summary ? (
                      <p className="italic font-sans text-light-text-primary dark:text-dark-text-primary">
                        &ldquo;{log.details.summary}&rdquo;
                      </p>
                    ) : (
                      <pre className="whitespace-pre-wrap">{JSON.stringify(log.details, null, 2)}</pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
