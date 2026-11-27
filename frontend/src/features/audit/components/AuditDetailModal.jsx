import React, { useState } from 'react';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { Button } from '../../../components/common/Button';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Copy, Check, Terminal, User, Clock, Network, Monitor } from 'lucide-react';
import { computeJsonDiff, formatTimestamp, generateHumanSummary } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

export function AuditDetailModal({
  isOpen,
  onClose,
  log = null,
}) {
  const [copied, setCopied] = useState(false);
  const [activeView, setActiveView] = useState('diff'); // 'diff' | 'raw'

  if (!log) return null;

  const humanSummary = generateHumanSummary(log.action, log.entity_type, log.old_data, log.new_data);
  const fieldDiffs = computeJsonDiff(log.old_data, log.new_data);

  const handleCopyCorrelationId = () => {
    if (log.correlation_id) {
      navigator.clipboard.writeText(log.correlation_id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Audit Event Deep Inspection"
      description="Cryptographic event record of state transition, operator context, and payload delta."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-5 text-xs">
        {/* Human Summary Callout */}
        <div className="p-3.5 rounded-card bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border">
          <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
            Plain Language Event Summary
          </span>
          <p className="font-semibold text-light-text-primary dark:text-dark-text-primary mt-1 text-sm">
            {humanSummary}
          </p>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {/* Action & Entity */}
          <div className="p-3 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Action & Entity
            </span>
            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
              <StatusBadge status={log.action} />
              <span className="font-mono font-medium text-light-text-primary dark:text-dark-text-primary">
                {log.entity_type}
              </span>
            </div>
            <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted block mt-1 truncate">
              ID: {log.entity_id || '—'}
            </span>
          </div>

          {/* Actor Profile */}
          <div className="p-3 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Actor Context
            </span>
            <div className="mt-1 flex items-center gap-1.5 truncate">
              <User className="w-3.5 h-3.5 text-brand-accent shrink-0" />
              <span className="font-medium text-light-text-primary dark:text-dark-text-primary truncate">
                {log.actor_email_snapshot || log.actor_name_snapshot || truncateId(log.actor_id)}
              </span>
            </div>
            <div className="mt-1">
              {log.actor_role_snapshot && <StatusBadge status={log.actor_role_snapshot} />}
            </div>
          </div>

          {/* Timestamp */}
          <div className="p-3 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Timestamp
            </span>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-light-text-secondary dark:text-dark-text-secondary">
              <Clock className="w-3.5 h-3.5 text-light-text-muted shrink-0" />
              <span>{formatTimestamp(log.timestamp)}</span>
            </div>
          </div>

          {/* Network & Correlation ID */}
          <div className="p-3 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Trace / Correlation
            </span>
            <div className="mt-1 flex items-center justify-between gap-1">
              <span className="font-mono text-[11px] text-light-text-primary dark:text-dark-text-primary truncate">
                {truncateId(log.correlation_id || 'N/A', 6, 6)}
              </span>
              {log.correlation_id && (
                <button
                  onClick={handleCopyCorrelationId}
                  className="p-1 rounded hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 text-light-text-muted hover:text-light-text-primary"
                  title="Copy full correlation ID"
                >
                  {copied ? <Check className="w-3 h-3 text-brand-accent" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
            </div>
            <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted block mt-0.5 truncate">
              IP: {log.ip_address || '127.0.0.1'}
            </span>
          </div>
        </div>

        {/* View Switcher: Diff vs Raw JSON */}
        <div className="flex items-center justify-between border-b border-light-border dark:border-dark-border pb-2">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setActiveView('diff')}
              className={`font-semibold pb-1 border-b-2 transition-colors ${
                activeView === 'diff'
                  ? 'border-brand-accent text-brand-accent'
                  : 'border-transparent text-light-text-muted hover:text-light-text-primary'
              }`}
            >
              Field-Level State Diff
            </button>
            <button
              onClick={() => setActiveView('raw')}
              className={`font-semibold pb-1 border-b-2 transition-colors ${
                activeView === 'raw'
                  ? 'border-brand-accent text-brand-accent'
                  : 'border-transparent text-light-text-muted hover:text-light-text-primary'
              }`}
            >
              Raw JSON Payloads
            </button>
          </div>
        </div>

        {/* Diff View */}
        {activeView === 'diff' && (
          <div className="space-y-3">
            {fieldDiffs.length === 0 ? (
              <p className="p-4 text-center text-light-text-muted dark:text-dark-text-muted italic">
                No property diffs recorded for this action.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
                <table className="w-full text-left border-collapse font-mono text-[11px]">
                  <thead>
                    <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 text-[10px] text-light-text-muted uppercase">
                      <th className="py-2 px-3">Field</th>
                      <th className="py-2 px-3">Change Type</th>
                      <th className="py-2 px-3">Pre-Mutation Value</th>
                      <th className="py-2 px-3">Post-Mutation Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-border dark:divide-dark-border">
                    {fieldDiffs.map((diff) => (
                      <tr
                        key={diff.key}
                        className={
                          diff.type === 'MODIFIED'
                            ? 'bg-brand-accent/5'
                            : diff.type === 'ADDED'
                            ? 'bg-light-surface-2/40 dark:bg-dark-surface-2/30'
                            : ''
                        }
                      >
                        <td className="py-2 px-3 font-semibold text-light-text-primary dark:text-dark-text-primary">
                          {diff.key}
                        </td>
                        <td className="py-2 px-3">
                          <Badge
                            variant={diff.type === 'MODIFIED' ? 'accent' : 'neutral'}
                            size="sm"
                          >
                            {diff.type}
                          </Badge>
                        </td>
                        <td className="py-2 px-3 text-light-text-muted dark:text-dark-text-muted max-w-xs truncate">
                          {diff.oldValue !== undefined ? JSON.stringify(diff.oldValue) : '—'}
                        </td>
                        <td className="py-2 px-3 text-light-text-primary dark:text-dark-text-primary max-w-xs truncate">
                          {diff.newValue !== undefined ? JSON.stringify(diff.newValue) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Raw JSON View */}
        {activeView === 'raw' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block pb-1">
                Pre-Mutation State (old_data)
              </span>
              <pre className="p-3 rounded-card bg-light-surface-2/80 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border font-mono text-[11px] overflow-auto max-h-64 text-light-text-secondary dark:text-dark-text-secondary">
                {JSON.stringify(log.old_data, null, 2) || '// null (initial creation)'}
              </pre>
            </div>

            <div>
              <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block pb-1">
                Post-Mutation State (new_data)
              </span>
              <pre className="p-3 rounded-card bg-light-surface-2/80 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border font-mono text-[11px] overflow-auto max-h-64 text-light-text-primary dark:text-dark-text-primary">
                {JSON.stringify(log.new_data, null, 2) || '// null (purged)'}
              </pre>
            </div>
          </div>
        )}

        <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
          <Button variant="secondary" onClick={onClose}>
            Close Inspection
          </Button>
        </DialogFooter>
      </div>
    </Dialog>
  );
}
