import React from 'react';
import { RefreshCw, Activity, Radio } from 'lucide-react';
import { getStatusTextColor } from './dashboardStyles';

export function DashboardHeader({
  overallStatus = 'OPERATIONAL',
  lastUpdated,
  isRefreshing,
  isLoading,
  sseConnected,
  onRefresh
}) {
  const formattedTime = React.useMemo(() => {
    if (!lastUpdated) return 'Syncing...';
    return lastUpdated.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }, [lastUpdated]);

  const dotColor = {
    OPERATIONAL: 'bg-emerald-500',
    DEGRADED: 'bg-amber-500',
    UNAVAILABLE: 'bg-red-500',
    UNKNOWN: 'bg-slate-400'
  }[overallStatus] || 'bg-slate-400';

  const statusLabel = {
    OPERATIONAL: 'Operational',
    DEGRADED: 'Degraded',
    UNAVAILABLE: 'Unavailable',
    UNKNOWN: 'Connecting'
  }[overallStatus] || overallStatus;

  return (
    <header className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-light-border dark:border-dark-border gap-3">
      {/* Title & Live Status */}
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary">
          Audit Logger
        </h1>

        <div className="flex items-center gap-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium">
            <span className={`w-2 h-2 rounded-full ${dotColor} shrink-0`} />
            <span className={getStatusTextColor(overallStatus)}>{statusLabel}</span>
          </span>

          <span className="text-light-border dark:text-dark-border">·</span>

          {sseConnected ? (
            <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              <Radio className="w-3 h-3 animate-pulse" />
              <span>Live</span>
            </span>
          ) : (
            <span className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
              Polling (30s)
            </span>
          )}
        </div>
      </div>

      {/* Freshness & Refresh Button */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="text-xs font-mono tabular-nums text-light-text-muted dark:text-dark-text-muted">
          Updated {formattedTime}
        </span>

        <button
          onClick={onRefresh}
          disabled={isLoading || isRefreshing}
          aria-label="Refresh operational dashboard data"
          className="px-2.5 py-1.5 text-xs font-medium border border-light-border dark:border-dark-border rounded-btn bg-light-surface-1 dark:bg-dark-surface-1 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary flex items-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`}
            strokeWidth={1.5}
          />
          <span className="hidden xs:inline">Refresh</span>
        </button>
      </div>
    </header>
  );
}
