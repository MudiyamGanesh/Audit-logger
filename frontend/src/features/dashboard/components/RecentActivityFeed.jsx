import React from 'react';
import { Link } from 'react-router-dom';
import { History, Eye, ArrowRight, ExternalLink, FileEdit, FilePlus } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { formatTimestamp, generateHumanSummary } from '../../../utils/diffHelper';
import { formatRelativeTime, truncateId } from '../../../utils/formatters';

/**
 * Recent Activity Feed
 * Role-aware:
 * - AUDITOR / ADMIN: Displays real immutable audit log stream with deep-inspect modal/drawer trigger.
 * - USER: Displays recent document activity permitted under user authorization without calling audit API.
 */
export function RecentActivityFeed({
  logs = [],
  documents = [],
  isLoading = false,
  onSelectLog,
  role = 'USER',
}) {
  const isAuditorOrAdmin = role === 'ADMIN' || role === 'AUDITOR';

  // For AUDITOR and ADMIN, show recent 5 audit logs
  const displayLogs = (logs || []).slice(0, 5);

  // For USER, derive recent document activity (last modified/created 5 documents)
  const userDocActivity = (documents || []).slice(0, 5);

  return (
    <Card className="shadow-sm bg-light-surface-1 dark:bg-dark-surface-1 border-light-border dark:border-dark-border h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-light-border dark:border-dark-border shrink-0">
        <div>
          <CardTitle className="text-xs sm:text-sm font-semibold flex items-center gap-2 text-light-text-primary dark:text-dark-text-primary">
            <History className="w-3.5 h-3.5 text-brand-accent" />
            <span>{isAuditorOrAdmin ? 'Audit Activity Stream' : 'Recent Document Activity'}</span>
          </CardTitle>
          <p className="text-[10px] text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
            {isAuditorOrAdmin
              ? 'Immutable compliance events recorded across workspace'
              : 'Chronological activity on accessible documents'}
          </p>
        </div>

        {isAuditorOrAdmin ? (
          <Link to="/audit-logs">
            <Button variant="ghost" size="sm" className="h-6 text-[11px] px-2 text-brand-accent hover:text-brand-accent">
              <span>Explorer</span>
              <ArrowRight className="w-3 h-3 ml-1" />
            </Button>
          </Link>
        ) : (
          <Link to="/documents">
            <Button variant="ghost" size="sm" className="h-6 text-[11px] px-2 text-brand-accent hover:text-brand-accent">
              <span>All Docs</span>
              <ArrowRight className="w-3 h-3 ml-1" />
            </Button>
          </Link>
        )}
      </CardHeader>

      <CardContent className="pt-2 text-xs flex-1 overflow-hidden">
        {isLoading ? (
          <div className="space-y-1.5 py-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 w-full rounded-card bg-light-surface-2 dark:bg-dark-surface-2 animate-pulse" />
            ))}
          </div>
        ) : isAuditorOrAdmin ? (
          /* AUDITOR / ADMIN VIEW: Audit Log Stream */
          displayLogs.length === 0 ? (
            <div className="py-6 text-center text-light-text-muted dark:text-dark-text-muted italic border border-dashed border-light-border dark:border-dark-border rounded-card my-1">
              <History className="w-5 h-5 mx-auto mb-1 opacity-40" />
              <span className="text-[11px]">No audit activity recorded yet.</span>
            </div>
          ) : (
            <div className="divide-y divide-light-border/60 dark:divide-dark-border/60 max-h-[220px] xl:max-h-[240px] overflow-y-auto pr-1">
              {displayLogs.map((log) => {
                const summary = generateHumanSummary(log.action, log.entity_type, log.old_data, log.new_data);

                return (
                  <div
                    key={log.id}
                    className="py-1.5 px-2 hover:bg-light-surface-2/40 dark:hover:bg-dark-surface-2/40 rounded-card transition-colors flex items-center justify-between gap-2.5 group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge status={log.action} />
                        <span className="font-mono font-bold text-light-text-primary dark:text-dark-text-primary text-[10px]">
                          {log.entity_type}
                        </span>
                        <span className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary truncate max-w-[200px] sm:max-w-xs xl:max-w-sm">
                          {summary}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted">
                        <span>{formatRelativeTime(log.timestamp) || formatTimestamp(log.timestamp)}</span>
                        <span>&bull;</span>
                        <span className="truncate max-w-[150px]">{log.actor_email_snapshot || truncateId(log.actor_id)}</span>
                        {log.correlation_id && (
                          <>
                            <span>&bull;</span>
                            <span>trace: {truncateId(log.correlation_id, 4, 4)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onSelectLog && onSelectLog(log)}
                      className="h-6 w-6 p-0 shrink-0 text-light-text-muted hover:text-light-text-primary"
                      title="Inspect full audit record"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* USER VIEW: User Document Timeline */
          userDocActivity.length === 0 ? (
            <div className="py-6 text-center text-light-text-muted dark:text-dark-text-muted italic border border-dashed border-light-border dark:border-dark-border rounded-card my-1">
              <FileEdit className="w-5 h-5 mx-auto mb-1 opacity-40" />
              <span className="text-[11px]">No document mutations recorded.</span>
            </div>
          ) : (
            <div className="divide-y divide-light-border/60 dark:divide-dark-border/60 max-h-[220px] xl:max-h-[240px] overflow-y-auto pr-1">
              {userDocActivity.map((doc) => (
                <div
                  key={doc.id}
                  className="py-1.5 px-2 hover:bg-light-surface-2/40 dark:hover:bg-dark-surface-2/40 rounded-card transition-colors flex items-center justify-between gap-2.5 group"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-dark-accent-subtle text-brand-accent border border-brand-accent/30 uppercase">
                        <FileEdit className="w-2.5 h-2.5" />
                        <span>REVISED</span>
                      </span>
                      <Link
                        to={`/documents/${doc.id}`}
                        className="font-medium text-[11px] sm:text-xs text-light-text-primary dark:text-dark-text-primary hover:text-brand-accent truncate"
                      >
                        {doc.title}
                      </Link>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted">
                      <span>Status: {doc.status}</span>
                      <span>&bull;</span>
                      <span>{formatRelativeTime(doc.updated_at || doc.created_at)}</span>
                    </div>
                  </div>

                  <Link to={`/documents/${doc.id}`} className="shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0 text-light-text-muted hover:text-light-text-primary"
                      title="Open document"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          )
        )}
      </CardContent>
    </Card>
  );
}
