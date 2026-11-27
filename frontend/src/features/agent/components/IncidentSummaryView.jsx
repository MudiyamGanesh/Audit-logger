import React from 'react';
import { ShieldAlert, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { InlineCitation } from './InlineCitation';
import { formatRichText } from './TextMessage';

const SEVERITY_COLORS = {
  CRITICAL: 'text-red-600 dark:text-red-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-medium',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-medium',
  LOW: 'text-brand-accent font-medium'
};

const STATUS_COLORS = {
  OPEN: 'text-brand-accent font-medium',
  IN_INVESTIGATION: 'text-brand-accent font-medium',
  CONTAINED: 'text-amber-600 dark:text-amber-400 font-medium',
  RESOLVED: 'text-light-text-muted dark:text-dark-text-muted font-normal',
  CLOSED: 'text-light-text-muted dark:text-dark-text-muted font-normal'
};

/**
 * IncidentSummaryView: Dedicated view for incident investigations and security triage
 */
export function IncidentSummaryView({ data = {}, onNavigate }) {
  const {
    title = 'Security Incident Investigation',
    severity = 'HIGH',
    status = 'OPEN',
    summary,
    incidentId,
    evidence = [],
    timeline = []
  } = data;

  const severityClass = SEVERITY_COLORS[String(severity).toUpperCase()] || 'text-brand-accent';
  const statusClass = STATUS_COLORS[String(status).toUpperCase()] || 'text-light-text-secondary dark:text-dark-text-secondary';

  return (
    <div className="space-y-3 font-sans text-xs">
      {/* Header */}
      <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-brand-accent shrink-0" />
          <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
            {title}
          </h3>
        </div>
        <button
          onClick={() => onNavigate && onNavigate('/incidents')}
          className="text-xs text-brand-accent hover:text-brand-accent-hover font-medium flex items-center gap-1 transition-colors"
        >
          <span>Incident console</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Meta tags */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <span className={severityClass}>
          {severity}
        </span>
        <span className="text-light-border dark:text-dark-border">·</span>
        <span className={statusClass}>
          {status}
        </span>
        {incidentId && (
          <>
            <span className="text-light-border dark:text-dark-border">·</span>
            <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
              #{String(incidentId).substring(0, 8)}
            </span>
          </>
        )}
      </div>

      {/* Summary */}
      {summary && (
        <div className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed bg-light-surface-2/40 dark:bg-dark-surface-2/40 p-3 rounded-card border border-light-border dark:border-dark-border">
          {formatRichText(summary, onNavigate)}
        </div>
      )}

      {/* Verified Evidence */}
      {evidence && evidence.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>Verified evidence items ({evidence.length})</span>
          </div>
          <div className="divide-y divide-light-border dark:divide-dark-border rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 overflow-hidden">
            {evidence.map((ev, idx) => (
              <div key={idx} className="p-2.5 flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <div className="text-light-text-primary dark:text-dark-text-primary">
                    {ev.summary || ev.title || 'Observed anomaly artifact'}
                  </div>
                  {ev.action && (
                    <span className="text-[10px] font-mono font-semibold text-brand-accent">
                      Action: {ev.action}
                    </span>
                  )}
                </div>
                {ev.id && (
                  <InlineCitation
                    sourceId={ev.id}
                    onClick={() => onNavigate && onNavigate('/incidents')}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mini Timeline */}
      {timeline && timeline.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
            <Clock className="w-3.5 h-3.5 text-brand-accent" />
            <span>Incident sequence</span>
          </div>
          <div className="space-y-1 pl-2 border-l border-light-border dark:border-dark-border ml-1.5">
            {timeline.map((step, idx) => (
              <div key={idx} className="flex items-baseline gap-2 text-xs py-0.5">
                <span className="font-mono text-[10px] tabular-nums text-light-text-muted dark:text-dark-text-muted shrink-0">
                  {step.time || step.timestamp}
                </span>
                <span className="text-light-text-secondary dark:text-dark-text-secondary">
                  {step.event || step.description}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
