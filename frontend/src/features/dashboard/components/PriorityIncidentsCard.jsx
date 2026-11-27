import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowRight, Clock, Link2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { Skeleton } from '../../../components/common/LoadingSkeleton';
import { formatRelativeTime } from '../../../utils/formatters';
import { truncateId } from '../../../utils/formatters';

const SEVERITY_BADGE = {
  CRITICAL: 'bg-dark-surface-3 text-light-text-primary dark:text-dark-text-primary border-brand-accent/60 font-semibold',
  HIGH: 'bg-dark-accent-subtle/50 text-brand-accent border-brand-accent/30 font-semibold',
  MEDIUM: 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary border-light-border dark:border-dark-border',
  LOW: 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border'
};

const STATUS_BADGE = {
  OPEN: 'text-brand-accent border-brand-accent/30 bg-brand-accent/10',
  IN_INVESTIGATION: 'text-brand-accent border-brand-accent/40 bg-dark-accent-subtle/60',
  CONTAINED: 'text-light-text-secondary dark:text-dark-text-secondary border-light-border dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-2',
  RESOLVED: 'text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-2',
  CLOSED: 'text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-2'
};

export function PriorityIncidentsCard({ incidents = [], isLoading = false }) {
  const navigate = useNavigate();

  // Sort incidents by:
  // 1. Severity: CRITICAL (4) > HIGH (3) > MEDIUM (2) > LOW (1)
  // 2. Active status: OPEN / IN_INVESTIGATION / CONTAINED before RESOLVED / CLOSED
  // 3. Recency: created_at descending
  const priorityIncidents = React.useMemo(() => {
    const severityRank = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
    const statusRank = { OPEN: 3, IN_INVESTIGATION: 3, CONTAINED: 2, RESOLVED: 1, CLOSED: 0 };

    return [...incidents]
      .sort((a, b) => {
        const sDiff = (statusRank[b.status] || 0) - (statusRank[a.status] || 0);
        if (sDiff !== 0) return sDiff;
        const sevDiff = (severityRank[b.severity] || 0) - (severityRank[a.severity] || 0);
        if (sevDiff !== 0) return sevDiff;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      })
      .slice(0, 3);
  }, [incidents]);

  return (
    <Card className="border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 rounded-card shadow-sm h-full flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-brand-accent" strokeWidth={1.5} />
          <CardTitle className="text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Priority incidents
          </CardTitle>
          <span className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
            (Top 3)
          </span>
        </div>
        <button
          onClick={() => navigate('/incidents')}
          className="text-xs text-brand-accent hover:text-brand-accent-hover flex items-center gap-1 font-medium transition-colors"
        >
          <span>Triage console</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </CardHeader>

      <CardContent className="pt-3.5 pb-3.5 px-4 flex-1 flex flex-col justify-between gap-2.5">
        {isLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[72px] w-full rounded-btn" />
            ))}
          </div>
        ) : priorityIncidents.length === 0 ? (
          <div className="py-12 text-center text-xs text-light-text-muted dark:text-dark-text-muted border border-dashed border-light-border dark:border-dark-border rounded-btn flex flex-col items-center justify-center gap-1">
            <span className="font-medium text-light-text-secondary dark:text-dark-text-secondary">
              Zero open incidents recorded
            </span>
            <span>Security perimeter operational. All systems nominal.</span>
          </div>
        ) : (
          priorityIncidents.map((inc) => {
            const hasAnomaly = Boolean(inc.source_anomaly_id || inc.metadata?.source_anomaly_id);

            return (
              <div
                key={inc.id}
                onClick={() => navigate('/incidents')}
                className="h-[72px] px-3.5 py-2.5 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-2/40 hover:border-brand-accent/40 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors cursor-pointer flex flex-col justify-between"
              >
                {/* Top row: Badges, ID, linked anomaly, relative time */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] uppercase border rounded-badge leading-none ${
                        SEVERITY_BADGE[inc.severity] || SEVERITY_BADGE.LOW
                      }`}
                    >
                      {inc.severity}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] uppercase border rounded-badge leading-none font-medium ${
                        STATUS_BADGE[inc.status] || STATUS_BADGE.OPEN
                      }`}
                    >
                      {inc.status?.replace('_', ' ')}
                    </span>
                    <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                      {truncateId(inc.id)}
                    </span>
                    {hasAnomaly && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-brand-accent bg-dark-accent-subtle/40 px-1 py-0.2 rounded border border-brand-accent/20">
                        <Link2 className="w-2.5 h-2.5" />
                        <span>Anomaly linked</span>
                      </span>
                    )}
                  </div>

                  <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted tabular-nums whitespace-nowrap flex items-center gap-1">
                    <Clock className="w-3 h-3 text-light-text-muted dark:text-dark-text-muted" strokeWidth={1.5} />
                    {formatRelativeTime(inc.created_at)}
                  </span>
                </div>

                {/* Bottom row: Title and Category */}
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[13px] font-medium text-light-text-primary dark:text-dark-text-primary truncate">
                    {inc.title}
                  </h4>
                  <span className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary shrink-0 font-mono">
                    {inc.category || 'Security'}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
