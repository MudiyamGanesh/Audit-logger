import React from 'react';
import { BarChart2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { Skeleton } from '../../../components/common/LoadingSkeleton';

export function AlertDistributionCard({ anomalies = [], isLoading = false }) {
  const distribution = React.useMemo(() => {
    const counts = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const a of anomalies) {
      const sev = a.severity?.toUpperCase();
      if (counts[sev] !== undefined) {
        counts[sev]++;
      } else {
        counts.HIGH++;
      }
    }
    const total = anomalies.length || 1; // avoid divide by zero
    return {
      counts,
      total: anomalies.length,
      percentages: {
        CRITICAL: Math.round((counts.CRITICAL / total) * 100),
        HIGH: Math.round((counts.HIGH / total) * 100),
        MEDIUM: Math.round((counts.MEDIUM / total) * 100),
        LOW: Math.round((counts.LOW / total) * 100),
      }
    };
  }, [anomalies]);

  return (
    <Card className="border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 rounded-card shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-brand-accent" strokeWidth={1.5} />
          <CardTitle className="text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Alert severity distribution
          </CardTitle>
        </div>
        <span className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted tabular-nums">
          {distribution.total} total alerts
        </span>
      </CardHeader>

      <CardContent className="pt-3 pb-3 px-4 space-y-2.5">
        {isLoading ? (
          <Skeleton className="h-14 w-full rounded-btn" />
        ) : distribution.total === 0 ? (
          <div className="py-3 text-center text-xs text-light-text-muted dark:text-dark-text-muted">
            No detection alerts recorded.
          </div>
        ) : (
          <>
            {/* Proportional Segmented Track */}
            <div className="h-2 w-full rounded-full bg-light-surface-3 dark:bg-dark-surface-3 overflow-hidden flex">
              {distribution.counts.CRITICAL > 0 && (
                <div
                  style={{ width: `${Math.max(distribution.percentages.CRITICAL, 6)}%` }}
                  className="bg-light-text-primary dark:bg-dark-text-primary"
                  title={`Critical: ${distribution.counts.CRITICAL}`}
                />
              )}
              {distribution.counts.HIGH > 0 && (
                <div
                  style={{ width: `${Math.max(distribution.percentages.HIGH, 6)}%` }}
                  className="bg-brand-accent"
                  title={`High: ${distribution.counts.HIGH}`}
                />
              )}
              {distribution.counts.MEDIUM > 0 && (
                <div
                  style={{ width: `${Math.max(distribution.percentages.MEDIUM, 6)}%` }}
                  className="bg-brand-accent/50"
                  title={`Medium: ${distribution.counts.MEDIUM}`}
                />
              )}
              {distribution.counts.LOW > 0 && (
                <div
                  style={{ width: `${Math.max(distribution.percentages.LOW, 6)}%` }}
                  className="bg-light-border dark:bg-dark-border"
                  title={`Low: ${distribution.counts.LOW}`}
                />
              )}
            </div>

            {/* Severity Breakdown Grid */}
            <div className="grid grid-cols-4 gap-2 pt-0.5 text-center">
              <div>
                <p className="text-[10px] uppercase font-medium text-light-text-muted dark:text-dark-text-muted">
                  Critical
                </p>
                <p className="text-xs font-mono font-bold tabular-nums text-light-text-primary dark:text-dark-text-primary mt-0.5">
                  {distribution.counts.CRITICAL}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-medium text-brand-accent">
                  High
                </p>
                <p className="text-xs font-mono font-bold tabular-nums text-brand-accent mt-0.5">
                  {distribution.counts.HIGH}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-medium text-light-text-secondary dark:text-dark-text-secondary">
                  Medium
                </p>
                <p className="text-xs font-mono font-bold tabular-nums text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
                  {distribution.counts.MEDIUM}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase font-medium text-light-text-muted dark:text-dark-text-muted">
                  Low
                </p>
                <p className="text-xs font-mono font-bold tabular-nums text-light-text-muted dark:text-dark-text-muted mt-0.5">
                  {distribution.counts.LOW}
                </p>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
