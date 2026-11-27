import React from 'react';
import { ShieldAlert, AlertTriangle, Cpu, Bell } from 'lucide-react';
import { Skeleton } from '../../../components/common/LoadingSkeleton';

const METRIC_CONFIGS = [
  {
    key: 'openIncidents',
    label: 'Open incidents',
    subtext: 'Requiring operator triage',
    icon: AlertTriangle,
  },
  {
    key: 'criticalIncidents',
    label: 'Critical incidents',
    subtext: 'Highest forensic severity',
    icon: ShieldAlert,
  },
  {
    key: 'activeInvestigations',
    label: 'Active investigations',
    subtext: 'LangGraph runs in progress',
    icon: Cpu,
  },
  {
    key: 'unreviewedAlerts',
    label: 'Unreviewed alerts',
    subtext: 'ML detections awaiting triage',
    icon: Bell,
  },
];

export function SecurityMetricsGrid({ metrics = {}, isLoading = false, error = null }) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-[92px] w-full rounded-card" />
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
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {METRIC_CONFIGS.map((config) => {
        const Icon = config.icon;
        const val = metrics?.[config.key] ?? 0;

        return (
          <div
            key={config.key}
            className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary">
                {config.label}
              </span>
              <Icon className="w-4 h-4 text-brand-accent shrink-0" strokeWidth={1.5} />
            </div>

            <div className="mt-2.5">
              <span className="text-[28px] font-bold tracking-tight font-mono tabular-nums leading-none text-light-text-primary dark:text-dark-text-primary block">
                {val}
              </span>
              <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted mt-1 truncate">
                {config.subtext}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
