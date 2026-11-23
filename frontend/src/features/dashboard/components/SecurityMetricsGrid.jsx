import React from 'react';
import { ShieldAlert, AlertTriangle, Cpu, FolderArchive } from 'lucide-react';
import { Skeleton } from '../../../components/common/LoadingSkeleton';

const METRIC_CONFIGS = [
  {
    key: 'totalIncidents',
    label: 'Total Incidents',
    subtext: 'Recorded security incidents',
    icon: FolderArchive,
    tone: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border'
  },
  {
    key: 'openIncidents',
    label: 'Open Incidents',
    subtext: 'Requiring operational attention',
    icon: AlertTriangle,
    tone: 'text-brand-accent bg-dark-accent-subtle/40 border-brand-accent/30'
  },
  {
    key: 'criticalIncidents',
    label: 'Critical Incidents',
    subtext: 'Highest forensic severity',
    icon: ShieldAlert,
    tone: 'text-light-text-primary dark:text-dark-text-primary bg-light-surface-2/60 dark:bg-dark-surface-2/60 border-light-border/80 dark:border-dark-border/80'
  },
  {
    key: 'activeInvestigations',
    label: 'Active Investigations',
    subtext: 'LangGraph runs in progress',
    icon: Cpu,
    tone: 'text-brand-accent bg-brand-midnight border-dark-border/70 shadow-sm'
  }
];

export function SecurityMetricsGrid({ metrics, isLoading = false, error = null }) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-24 w-full rounded-card" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 text-xs text-light-text-secondary dark:text-dark-text-secondary">
        Unable to load live security metrics. {error}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
      {METRIC_CONFIGS.map((config) => {
        const Icon = config.icon;
        const val = metrics?.[config.key] ?? 0;

        return (
          <div
            key={config.key}
            className={`p-3.5 rounded-card border ${config.tone} transition-colors flex flex-col justify-between`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary">
                {config.label}
              </span>
              <Icon className="w-4 h-4 text-brand-accent" />
            </div>

            <div className="mt-2.5">
              <span className="text-2xl font-bold tracking-tight font-mono tabular-nums text-light-text-primary dark:text-dark-text-primary">
                {val}
              </span>
              <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5 truncate">
                {config.subtext}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
