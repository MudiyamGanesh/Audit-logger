import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Clock, AlertCircle } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { Skeleton } from '../../../components/common/LoadingSkeleton';
import { formatTimestamp } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

const SEVERITY_BADGE = {
  CRITICAL: 'bg-light-surface-3 text-light-text-primary dark:bg-dark-surface-2 dark:text-dark-text-primary border-brand-accent/50',
  HIGH: 'bg-dark-accent-subtle/50 text-brand-accent border-brand-accent/30',
  MEDIUM: 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary border-light-border dark:border-dark-border',
  LOW: 'bg-light-surface-1 dark:bg-dark-surface-1 text-light-text-muted dark:text-dark-text-muted border-light-border dark:border-dark-border'
};

export function RecentSecurityActivityList({ activity = [], isLoading = false, onSelectActivity }) {
  const navigate = useNavigate();

  return (
    <Card className="shadow-sm border-light-border dark:border-dark-border">
      <CardHeader className="flex flex-row items-center justify-between pb-2.5 border-b border-light-border dark:border-dark-border">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
          <Activity className="w-4 h-4 text-brand-accent" />
          <span>Recent Security Activity</span>
        </CardTitle>
        <button
          onClick={() => navigate('/audit-logs')}
          className="text-[11px] text-brand-accent hover:underline flex items-center gap-1 font-medium"
        >
          <span>Audit logs</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </CardHeader>

      <CardContent className="pt-3 text-xs space-y-2">
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-card" />
            ))}
          </div>
        ) : activity.length === 0 ? (
          <div className="py-8 text-center text-xs text-light-text-muted dark:text-dark-text-muted border border-dashed rounded-card">
            No recent security alerts or high-impact audit events recorded.
          </div>
        ) : (
          activity.map((item) => (
            <div
              key={item.id}
              onClick={() => {
                if (onSelectActivity) onSelectActivity(item);
                else if (item.link) navigate(item.link);
              }}
              className="p-2.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/40 transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase border rounded-badge ${
                      SEVERITY_BADGE[item.severity] || SEVERITY_BADGE.LOW
                    }`}
                  >
                    {item.severity}
                  </span>
                  <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">
                    {item.eventType}
                  </span>
                  {item.sourceType === 'ANOMALY_DETECTION' && (
                    <span className="text-[10px] text-brand-accent bg-dark-accent-subtle/40 px-1 rounded font-mono">
                      Score: {item.score ? Number(item.score).toFixed(2) : 'N/A'}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted tabular-nums whitespace-nowrap flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatTimestamp(item.timestamp)}
                </span>
              </div>

              <div className="flex items-center justify-between text-[11px] text-light-text-secondary dark:text-dark-text-secondary font-mono">
                <span className="truncate">
                  Actor: <strong className="text-light-text-primary dark:text-dark-text-primary">{item.actor}</strong>
                </span>
                <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted">
                  Status: {item.status}
                </span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
