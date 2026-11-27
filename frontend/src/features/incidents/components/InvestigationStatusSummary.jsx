import React from 'react';
import { cn } from '../../../utils/cn';

/**
 * Compact Status Summary for AI Investigations (Section 2)
 *
 * Displays Total, Running, Completed, and Requires Attention metrics.
 * Follows strict UnsLOP visual rules: 16px padding, 26-30px metric figures,
 * subtle hairlines, and restrained semantic colors.
 */
export function InvestigationStatusSummary({
  metrics,
  activeFilter = 'ALL',
  onFilterChange
}) {
  const { total = 0, running = 0, completed = 0, open = 0, failed = 0 } = metrics || {};

  const cards = [
    {
      id: 'ALL',
      label: 'Total investigations',
      value: total,
      subtext: 'Operational ledger',
      valueColor: 'text-light-text-primary dark:text-dark-text-primary',
      badgeClass: 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary'
    },
    {
      id: 'RUNNING',
      label: 'Running',
      value: running,
      subtext: 'AI pipeline active',
      valueColor: running > 0 ? 'text-brand-accent font-bold' : 'text-light-text-primary dark:text-dark-text-primary',
      badgeClass: 'bg-brand-accent/10 text-brand-accent border border-brand-accent/20'
    },
    {
      id: 'COMPLETED',
      label: 'Completed',
      value: completed,
      subtext: 'Forensic reports ready',
      valueColor: completed > 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-light-text-primary dark:text-dark-text-primary',
      badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
    },
    {
      id: 'OPEN',
      label: 'Requires attention',
      value: open + failed,
      subtext: failed > 0 ? `${failed} failed execution(s)` : 'Pending investigation',
      valueColor: (open + failed) > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-light-text-primary dark:text-dark-text-primary',
      badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
    }
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-shrink-0">
      {cards.map((card) => {
        const isSelected = activeFilter === card.id;

        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onFilterChange && onFilterChange(card.id)}
            className={cn(
              'p-4 rounded-card border text-left transition-all relative flex flex-col justify-between overflow-hidden',
              isSelected
                ? 'border-brand-accent bg-brand-accent/5 dark:bg-brand-accent/10 shadow-sm'
                : 'border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:bg-light-surface-2/60 dark:hover:bg-dark-surface-2/60'
            )}
          >
            <div className="flex items-center justify-between gap-1 pb-1">
              <span className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary">
                {card.label}
              </span>
              {isSelected && (
                <span className="size-1.5 rounded-full bg-brand-accent" />
              )}
            </div>

            <div className="flex items-baseline justify-between mt-1">
              <span className={cn('text-[26px] leading-tight font-bold tabular-nums', card.valueColor)}>
                {card.value}
              </span>
            </div>

            <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted mt-1 truncate">
              {card.subtext}
            </p>
          </button>
        );
      })}
    </div>
  );
}
