import React from 'react';
import { Clock } from 'lucide-react';
import { formatRelativeTime } from '../../../utils/formatters';

const SEVERITY_DOTS = {
  CRITICAL: 'bg-red-500',
  HIGH: 'bg-orange-500',
  MEDIUM: 'bg-amber-500',
  LOW: 'bg-brand-accent'
};

/**
 * EventTimelineView: Chronological event progression for investigation history or lifecycle sequence
 */
export function EventTimelineView({ data = {}, onNavigate }) {
  const { title = 'Chronological Event Sequence', events = [] } = data;

  return (
    <div className="space-y-3 font-sans text-xs">
      <div className="flex items-center gap-2 pb-2 border-b border-light-border dark:border-dark-border">
        <Clock className="w-4 h-4 text-brand-accent shrink-0" />
        <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
          {title}
        </h3>
        <span className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
          ({events.length} events)
        </span>
      </div>

      <div className="relative pl-4 space-y-4 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-px before:bg-light-border dark:before:bg-dark-border">
        {events.map((ev, idx) => {
          const dotColor = SEVERITY_DOTS[ev.severity] || 'bg-brand-accent';
          return (
            <div key={idx} className="relative flex items-start gap-3">
              <span className={`absolute -left-4 top-1 w-2.5 h-2.5 rounded-full ${dotColor} ring-4 ring-light-surface-1 dark:ring-dark-surface-1`} />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">
                    {ev.title}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-light-text-muted dark:text-dark-text-muted shrink-0">
                    {ev.timestamp ? formatRelativeTime(ev.timestamp) : ''}
                  </span>
                </div>
                {ev.description && (
                  <p className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
                    {ev.description}
                  </p>
                )}
                {ev.actor && (
                  <span className="text-[10px] text-light-text-muted dark:text-dark-text-muted block">
                    Triggered by {ev.actor}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
