import React from 'react';
import { RefreshCw, ChevronRight } from 'lucide-react';
import { cn } from '../../../utils/cn';
import { cleanIncidentTitle, getInvestigationSource } from '../utils/formatters';

const SEVERITY_TEXT_COLORS = {
  CRITICAL: 'text-red-600 dark:text-red-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-semibold',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-semibold',
  LOW: 'text-light-text-secondary dark:text-dark-text-secondary font-medium'
};

const SEVERITY_LABELS = {
  CRITICAL: 'Critical',
  HIGH: 'High',
  MEDIUM: 'Medium',
  LOW: 'Low'
};

const STATUS_TEXT_COLORS = {
  RUNNING: 'text-brand-accent font-medium',
  IN_INVESTIGATION: 'text-brand-accent font-medium',
  COMPLETED: 'text-emerald-600 dark:text-emerald-400 font-medium',
  OPEN: 'text-amber-600 dark:text-amber-400 font-medium',
  FAILED: 'text-red-600 dark:text-red-400 font-medium'
};

function formatRelativeTime(val) {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  } catch {
    return '—';
  }
}

/**
 * Compact Investigation Row Component (68-80px)
 *
 * Implements strict visual hierarchy:
 * 1. Title (clean and prominent)
 * 2. Severity and current status
 * 3. Relevant incident reference or source
 * 4. Timestamp and selection affordance
 */
export function InvestigationListItem({
  incident,
  isSelected,
  isInvestigating,
  onSelect
}) {
  const isCurrentlyRunning = isInvestigating && isSelected;
  const isCompleted =
    incident.status === 'RESOLVED' ||
    incident.status === 'CLOSED' ||
    incident.status === 'CONTAINED' ||
    (Array.isArray(incident.reports) && incident.reports.length > 0);

  const statusLabel = isCurrentlyRunning
    ? 'Running'
    : incident.status === 'IN_INVESTIGATION'
    ? 'In investigation'
    : isCompleted
    ? 'Completed'
    : incident.status === 'OPEN'
    ? 'Open'
    : incident.status;

  const statusKey = isCurrentlyRunning || incident.status === 'IN_INVESTIGATION'
    ? 'IN_INVESTIGATION'
    : isCompleted
    ? 'COMPLETED'
    : incident.status === 'FAILED'
    ? 'FAILED'
    : 'OPEN';

  const statusTextColor = STATUS_TEXT_COLORS[statusKey] || 'text-light-text-secondary dark:text-dark-text-secondary';

  const sourceLabel = getInvestigationSource(incident);
  const refId = incident.id ? `#${incident.id.slice(0, 8)}` : '';

  return (
    <button
      type="button"
      onClick={() => onSelect(incident.id)}
      className={cn(
        'w-full min-h-[72px] p-2.5 rounded-card border cursor-pointer transition-all text-left flex flex-col justify-between select-none relative group',
        isSelected
          ? 'border-brand-accent bg-brand-accent/5 dark:bg-brand-accent/10 border-l-2 border-l-brand-accent shadow-sm'
          : 'border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2'
      )}
    >
      {/* 1. Primary Priority: Investigation Title */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
          {cleanIncidentTitle(incident.title)}
        </h3>
        <ChevronRight
          className={cn(
            'size-3.5 flex-shrink-0 transition-transform',
            isSelected
              ? 'text-brand-accent translate-x-0.5'
              : 'text-light-text-muted group-hover:text-light-text-secondary'
          )}
        />
      </div>

      {/* 2. Secondary Priority: Severity, Status & Timestamp (Pure text with colors, NO boxes/backgrounds/borders) */}
      <div className="flex items-center justify-between text-xs gap-2 pt-0.5">
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className={SEVERITY_TEXT_COLORS[incident.severity] || SEVERITY_TEXT_COLORS.LOW}>
            {SEVERITY_LABELS[incident.severity] || incident.severity}
          </span>
          <span className="text-light-text-muted">·</span>
          <span className={cn('flex items-center gap-1', statusTextColor)}>
            {isCurrentlyRunning && <RefreshCw className="size-2.5 animate-spin" />}
            {statusLabel}
          </span>
        </div>

        <span className="text-[11px] tabular-nums text-light-text-muted dark:text-dark-text-muted">
          {formatRelativeTime(incident.created_at)}
        </span>
      </div>

      {/* 3. Tertiary Priority: Source & Associated Incident Reference */}
      <div className="flex items-center justify-between text-[11px] text-light-text-muted dark:text-dark-text-muted pt-1 border-t border-light-border/60 dark:border-dark-border/40">
        <span className="truncate max-w-[160px] text-light-text-secondary dark:text-dark-text-secondary">
          {sourceLabel}
        </span>
        <code className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
          {refId}
        </code>
      </div>
    </button>
  );
}
