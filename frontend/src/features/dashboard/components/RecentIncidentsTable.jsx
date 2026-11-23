import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowRight, Clock } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { Skeleton } from '../../../components/common/LoadingSkeleton';
import { formatTimestamp } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

const SEVERITY_STYLES = {
  CRITICAL: 'bg-light-surface-3 text-light-text-primary dark:bg-dark-surface-2 dark:text-dark-text-primary border-brand-accent/50',
  HIGH: 'bg-dark-accent-subtle/50 text-brand-accent border-brand-accent/30',
  MEDIUM: 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary border-light-border dark:border-dark-border',
  LOW: 'bg-light-surface-1 dark:bg-dark-surface-1 text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border'
};

const STATUS_STYLES = {
  OPEN: 'bg-brand-accent/10 text-brand-accent border-brand-accent/30',
  IN_INVESTIGATION: 'bg-brand-midnight text-brand-accent border-dark-border shadow-sm',
  CONTAINED: 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary border-light-border dark:border-dark-border',
  RESOLVED: 'bg-light-surface-1 dark:bg-dark-surface-1 text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border',
  CLOSED: 'bg-light-surface-1 dark:bg-dark-surface-1 text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border'
};

export function RecentIncidentsTable({ incidents = [], isLoading = false, onInvestigate }) {
  const navigate = useNavigate();

  return (
    <Card className="shadow-sm border-light-border dark:border-dark-border">
      <CardHeader className="flex flex-row items-center justify-between pb-2.5 border-b border-light-border dark:border-dark-border">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-brand-accent" />
          <span>Recent Incidents</span>
        </CardTitle>
        <button
          onClick={() => navigate('/incidents')}
          className="text-[11px] text-brand-accent hover:underline flex items-center gap-1 font-medium"
        >
          <span>View all</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </CardHeader>

      <CardContent className="pt-3 text-xs space-y-2">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 w-full rounded-card" />
            ))}
          </div>
        ) : incidents.length === 0 ? (
          <div className="py-8 text-center text-xs text-light-text-muted dark:text-dark-text-muted border border-dashed rounded-card">
            No incidents recorded. System operational.
          </div>
        ) : (
          incidents.map((inc) => (
            <div
              key={inc.id}
              onClick={() => navigate('/incidents')}
              className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/40 transition-colors cursor-pointer space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase border rounded-badge ${
                      SEVERITY_STYLES[inc.severity] || SEVERITY_STYLES.LOW
                    }`}
                  >
                    {inc.severity}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-medium border rounded-badge ${
                      STATUS_STYLES[inc.status] || STATUS_STYLES.OPEN
                    }`}
                  >
                    {inc.status}
                  </span>
                  <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted ml-1">
                    {truncateId(inc.id)}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted whitespace-nowrap tabular-nums flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatTimestamp(inc.created_at)}
                </span>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary line-clamp-1">
                  {inc.title}
                </h4>
                {inc.description && (
                  <p className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary line-clamp-1 mt-0.5">
                    {inc.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-[10px] text-light-text-muted dark:text-dark-text-muted pt-1 border-t border-light-border/60 dark:border-dark-border/40">
                <span>Category: {inc.category || 'General'}</span>
                {onInvestigate && inc.status === 'OPEN' && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onInvestigate(inc.id);
                    }}
                    className="text-brand-accent hover:underline font-semibold"
                  >
                    Run investigation →
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
