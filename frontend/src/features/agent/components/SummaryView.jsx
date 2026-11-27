import React from 'react';
import { ShieldCheck, Info } from 'lucide-react';
import { formatRichText } from './TextMessage';
import { cn } from '../../../utils/cn';

const STATUS_TEXT_COLORS = {
  CRITICAL: 'text-red-600 dark:text-red-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-medium',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-medium',
  LOW: 'text-brand-accent font-medium',
  OPERATIONAL: 'text-emerald-600 dark:text-emerald-400 font-medium'
};

/**
 * SummaryView: Compact security & audit overview with key metric figures
 */
export function SummaryView({ data = {}, onNavigate }) {
  const { title, summary, keyMetrics = [], content } = data;

  return (
    <div className="space-y-3 font-sans text-xs">
      {title && (
        <div className="flex items-center gap-2 pb-2 border-b border-light-border dark:border-dark-border">
          <ShieldCheck className="w-4 h-4 text-brand-accent shrink-0" />
          <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
            {title}
          </h3>
        </div>
      )}

      {summary && (
        <div className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
          {formatRichText(summary, onNavigate)}
        </div>
      )}

      {keyMetrics && keyMetrics.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 py-1">
          {keyMetrics.map((metric, idx) => {
            const statusClass = STATUS_TEXT_COLORS[metric.status] || 'text-light-text-primary dark:text-dark-text-primary';
            return (
              <div
                key={idx}
                className="p-2.5 rounded-card bg-light-surface-2/60 dark:bg-dark-surface-2/60 border border-light-border dark:border-dark-border flex flex-col justify-between"
              >
                <span className="text-[11px] text-light-text-muted dark:text-dark-text-muted truncate">
                  {metric.label}
                </span>
                <span className={cn('text-base sm:text-lg font-mono font-semibold tabular-nums mt-1', statusClass)}>
                  {metric.value}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {content && (
        <div className="pt-2">
          {formatRichText(content, onNavigate)}
        </div>
      )}
    </div>
  );
}
