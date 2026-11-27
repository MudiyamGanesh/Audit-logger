import React from 'react';
import { ShieldAlert, AlertTriangle, UserCheck, UserX, Mail, RotateCcw, Trash2, Key } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { formatTimestamp, generateHumanSummary } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

const SECURITY_ACTIONS = new Set([
  'INVITE',
  'ACTIVATE',
  'SUSPEND',
  'REACTIVATE',
  'DELETE',
  'RESTORE',
  'ROLE_CHANGE',
  'UPDATE_ROLE',
]);

export function SecurityEventsCard({ logs = [], onSelectLog }) {
  const securityLogs = logs.filter((l) => SECURITY_ACTIONS.has(l.action)).slice(0, 6);

  return (
    <Card className="shadow-sm border-brand-accent/20">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-brand-accent" />
          <span>Security & Governance Operations</span>
        </CardTitle>
        <span className="font-mono text-[10px] text-brand-accent font-medium px-2 py-0.5 rounded bg-dark-accent-subtle border border-brand-accent/30">
          Surveillance
        </span>
      </CardHeader>

      <CardContent className="pt-3 text-xs space-y-2.5">
        {securityLogs.length === 0 ? (
          <div className="py-6 text-center text-light-text-muted dark:text-dark-text-muted italic">
            No sensitive security or administrative state transitions recorded recently.
          </div>
        ) : (
          securityLogs.map((log) => {
            const isSuspended = log.action === 'SUSPEND';
            const isDelete = log.action === 'DELETE';
            const isInvite = log.action === 'INVITE';

            return (
              <div
                key={log.id}
                onClick={() => onSelectLog && onSelectLog(log)}
                className={`p-2.5 rounded-card border transition-colors cursor-pointer ${
                  isSuspended || isDelete
                    ? 'border-light-border/80 dark:border-dark-border/80 bg-light-surface-2/40 dark:bg-dark-surface-2/40 hover:border-brand-accent/40'
                    : isInvite
                    ? 'border-brand-accent/30 bg-dark-accent-subtle/30 hover:border-brand-accent/50'
                    : 'border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={log.action} />
                    <span className="font-mono font-semibold text-light-text-primary dark:text-dark-text-primary">
                      {log.entity_type}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                    {formatTimestamp(log.timestamp)}
                  </span>
                </div>

                <p className="mt-1.5 text-[11px] text-light-text-secondary dark:text-dark-text-secondary truncate">
                  {generateHumanSummary(log.action, log.entity_type, log.old_data, log.new_data)}
                </p>

                <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted">
                  <span>Actor: {log.actor_email_snapshot || truncateId(log.actor_id)}</span>
                  <span>Trace: {truncateId(log.correlation_id || 'N/A')}</span>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
