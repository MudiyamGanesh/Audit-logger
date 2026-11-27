import React from 'react';
import { Link } from 'react-router-dom';
import { History, Eye, ArrowRight, Shield } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { StatusBadge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { formatTimestamp, generateHumanSummary } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

export function RecentAuditFeed({
  logs = [],
  isLoading = false,
  onSelectLog,
  canViewExplorer = false,
}) {
  const displayLogs = logs.slice(0, 8);

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <History className="w-4 h-4 text-brand-accent" />
          <span>Real-Time Audit Activity Feed</span>
        </CardTitle>
        {canViewExplorer && (
          <Link to="/audit-logs">
            <Button variant="ghost" size="sm" className="h-7 text-xs px-2 text-brand-accent">
              <span>Audit Explorer</span>
              <ArrowRight className="w-3 h-3 ml-1" />
            </Button>
          </Link>
        )}
      </CardHeader>

      <CardContent className="pt-2 text-xs">
        {displayLogs.length === 0 ? (
          <div className="py-8 text-center text-light-text-muted dark:text-dark-text-muted italic">
            No audit ledger activity recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary font-mono text-[10px] uppercase">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Entity</th>
                  <th className="py-2.5 px-3">Operator</th>
                  <th className="py-2.5 px-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-border dark:divide-dark-border">
                {displayLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-light-surface-2/50 dark:hover:bg-dark-surface-2/50 transition-colors"
                  >
                    <td className="py-2 px-3 font-mono text-[11px] text-light-text-secondary dark:text-dark-text-secondary whitespace-nowrap">
                      {formatTimestamp(log.timestamp)}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <StatusBadge status={log.action} />
                    </td>
                    <td className="py-2 px-3 font-mono font-medium text-light-text-primary dark:text-dark-text-primary">
                      {log.entity_type}
                    </td>
                    <td className="py-2 px-3 text-light-text-secondary dark:text-dark-text-secondary max-w-[120px] truncate">
                      {log.actor_email_snapshot || truncateId(log.actor_id)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSelectLog(log)}
                        className="p-1 h-7 w-7 text-light-text-muted hover:text-light-text-primary"
                        title="Deep inspect audit record"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
