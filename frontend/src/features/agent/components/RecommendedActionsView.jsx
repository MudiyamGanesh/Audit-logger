import React from 'react';
import { CheckCircle2, ArrowRight, ShieldAlert, History, FileText, Users } from 'lucide-react';
import { formatRichText } from './TextMessage';

const TARGET_ICONS = {
  '/incidents': ShieldAlert,
  '/audit-logs': History,
  '/documents': FileText,
  '/admin/users': Users
};

const PRIORITY_COLORS = {
  HIGH: 'text-orange-600 dark:text-orange-400 font-semibold',
  CRITICAL: 'text-red-600 dark:text-red-400 font-semibold',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-medium',
  LOW: 'text-brand-accent font-medium'
};

/**
 * RecommendedActionsView: Prioritized actionable next steps
 * Only displayed when the user asks for recommendations, next steps, or remediation
 */
export function RecommendedActionsView({ data = {}, onNavigate }) {
  const {
    title = 'Recommended Next Steps',
    summary,
    actions = []
  } = data;

  return (
    <div className="space-y-3 font-sans text-xs">
      <div className="flex items-center gap-2 pb-2 border-b border-light-border dark:border-dark-border">
        <CheckCircle2 className="w-4 h-4 text-brand-accent shrink-0" />
        <h3 className="font-semibold text-sm text-light-text-primary dark:text-dark-text-primary">
          {title}
        </h3>
      </div>

      {summary && (
        <p className="text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
          {summary}
        </p>
      )}

      {actions.length === 0 ? (
        <div className="py-4 text-center text-light-text-muted dark:text-dark-text-muted">
          No pending actions required.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {actions.map((act, idx) => {
            const stepNum = act.step || idx + 1;
            const prioClass = PRIORITY_COLORS[act.priority] || 'text-brand-accent font-medium';
            const TargetIcon = TARGET_ICONS[act.target] || ArrowRight;

            return (
              <div
                key={idx}
                className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 flex flex-col justify-between hover:border-brand-accent/40 transition-colors"
              >
                <div className="space-y-1.5 mb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-badge bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted">
                      Step #{stepNum}
                    </span>
                    {act.priority && (
                      <span className={`text-[10px] ${prioClass}`}>
                        {act.priority}
                      </span>
                    )}
                  </div>
                  <h4 className="font-semibold text-xs text-light-text-primary dark:text-dark-text-primary">
                    {act.title}
                  </h4>
                  {act.description && (
                    <div className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary leading-relaxed">
                      {formatRichText(act.description, onNavigate)}
                    </div>
                  )}
                </div>

                {act.target && (
                  <div className="pt-2 border-t border-light-border/60 dark:border-dark-border/60 flex justify-end">
                    <button
                      onClick={() => onNavigate && onNavigate(act.target)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-btn text-[11px] font-medium bg-brand-accent/10 text-brand-accent hover:bg-brand-accent hover:text-white transition-colors border border-brand-accent/30"
                    >
                      <TargetIcon className="w-3 h-3" />
                      <span>Execute</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
