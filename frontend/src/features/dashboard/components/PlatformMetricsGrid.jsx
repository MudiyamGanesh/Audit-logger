import React from 'react';
import { Skeleton } from '../../../components/common/LoadingSkeleton';

export function PlatformMetricsGrid({ metrics = {}, isLoading = false, role }) {
  const isAuditorOrAdmin = role ? (role === 'ADMIN' || role === 'AUDITOR') : (metrics.accessibleDocuments === undefined);

  const cards = isAuditorOrAdmin
    ? [
        {
          id: 'audit-events-today',
          label: 'Audit events today',
          value: metrics.auditEventsToday ?? 0,
          description: 'Logged today (UTC midnight)',
          alertCondition: false
        },
        {
          id: 'active-incidents',
          label: 'Active incidents',
          value: metrics.activeIncidents ?? 0,
          description: 'Requiring operator triage',
          alertCondition: (metrics.activeIncidents ?? 0) > 0,
          alertColor: 'text-red-600 dark:text-red-400'
        },
        {
          id: 'unreviewed-alerts',
          label: 'Unreviewed alerts',
          value: metrics.unreviewedAlerts ?? 0,
          description: 'Pending anomaly review',
          alertCondition: (metrics.unreviewedAlerts ?? 0) > 0,
          alertColor: 'text-amber-600 dark:text-amber-400'
        },
        {
          id: 'active-investigations',
          label: 'Active investigations',
          value: metrics.activeInvestigations ?? 0,
          description: 'LangGraph runs in progress',
          alertCondition: (metrics.activeInvestigations ?? 0) > 0,
          alertColor: 'text-brand-accent dark:text-brand-accent'
        }
      ]
    : [
        {
          id: 'accessible-documents',
          label: 'Accessible documents',
          value: metrics.accessibleDocuments ?? 0,
          description: 'Available in your workspace',
          alertCondition: false
        },
        {
          id: 'draft-documents',
          label: 'Draft work items',
          value: metrics.draftDocuments ?? 0,
          description: 'In-progress authored drafts',
          alertCondition: (metrics.draftDocuments ?? 0) > 0,
          alertColor: 'text-amber-600 dark:text-amber-400'
        },
        {
          id: 'in-review-documents',
          label: 'Under review',
          value: metrics.inReviewDocuments ?? 0,
          description: 'Submitted for peer review',
          alertCondition: false
        },
        {
          id: 'published-documents',
          label: 'Published documents',
          value: metrics.publishedDocuments ?? 0,
          description: 'Active verified specifications',
          alertCondition: false
        }
      ];

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="p-3 sm:p-4 bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-card space-y-2"
          >
            <Skeleton className="h-4 w-20 sm:w-28" />
            <Skeleton className="h-7 sm:h-8 w-14 sm:w-16" />
            <Skeleton className="h-3 w-24 sm:w-36 hidden sm:block" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card) => (
        <div
          key={card.id}
          className="p-3 sm:p-4 bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border rounded-card flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary truncate">
            {card.label}
          </div>
          <div className="my-1 sm:my-2">
            <span
              className={`text-xl sm:text-2xl lg:text-3xl font-semibold font-mono tabular-nums ${
                card.alertCondition && card.alertColor
                  ? card.alertColor
                  : 'text-light-text-primary dark:text-dark-text-primary'
              }`}
            >
              {card.value.toLocaleString()}
            </span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-light-text-muted dark:text-dark-text-muted truncate">
            {card.description}
          </div>
        </div>
      ))}
    </div>
  );
}
