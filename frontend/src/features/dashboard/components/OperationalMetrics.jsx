import React from 'react';
import { FileText, Users, History, ShieldCheck, MailCheck, ShieldAlert, Clock, FileEdit } from 'lucide-react';
import { Card, CardContent } from '../../../components/common/Card';
import { Skeleton } from '../../../components/common/LoadingSkeleton';

/**
 * Operational Summary Metrics Bar
 * Role-aware: exactly maximum 4 focused summary cards per role.
 * Sourced entirely from live API responses. Zero mock or hardcoded statistics.
 */
export function OperationalMetrics({
  documentStats = { total: 0, draft: 0, inReview: 0, published: 0, archived: 0, workingPapers: 0 },
  userStats = { total: 0, active: 0, invited: 0, suspended: 0 },
  auditCount = 0,
  isLoading = false,
  role = 'USER',
}) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-16 w-full rounded-card" />
        ))}
      </div>
    );
  }

  // Define exactly 4 cards based on user's authorized role
  let cards = [];

  if (role === 'ADMIN') {
    cards = [
      {
        id: 'total-docs',
        label: 'Managed Documents',
        value: documentStats.total,
        subtext: `${documentStats.published} published · ${documentStats.inReview} in review`,
        icon: FileText,
        color: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
      },
      {
        id: 'active-users',
        label: 'Active Operators',
        value: userStats.active,
        subtext: `${userStats.total} total registered accounts`,
        icon: Users,
        color: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
      },
      {
        id: 'pending-invites',
        label: 'Pending Invitations',
        value: userStats.invited,
        subtext: userStats.invited === 1 ? '1 invite awaiting activation' : `${userStats.invited} invites awaiting activation`,
        icon: MailCheck,
        color: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border',
      },
      {
        id: 'suspended-users',
        label: 'Suspended Accounts',
        value: userStats.suspended,
        subtext: userStats.suspended > 0 ? 'Requires administrative review' : 'No suspended accounts',
        icon: ShieldAlert,
        color: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border',
      },
    ];
  } else if (role === 'AUDITOR') {
    cards = [
      {
        id: 'total-docs',
        label: 'Accessible Documents',
        value: documentStats.total,
        subtext: `${documentStats.published} published baselines`,
        icon: FileText,
        color: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
      },
      {
        id: 'working-papers',
        label: 'Audit Working Papers',
        value: documentStats.workingPapers || 0,
        subtext: 'Compliance working paper records',
        icon: ShieldCheck,
        color: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
      },
      {
        id: 'in-review',
        label: 'Pending Review',
        value: documentStats.inReview,
        subtext: 'Specifications awaiting signoff',
        icon: Clock,
        color: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border',
      },
      {
        id: 'audit-count',
        label: 'Recorded Audit Events',
        value: auditCount,
        subtext: 'Immutable ledger records',
        icon: History,
        color: 'text-brand-accent bg-brand-midnight border border-dark-border shadow-dark-elevation-1',
      },
    ];
  } else {
    // USER Role
    cards = [
      {
        id: 'total-docs',
        label: 'Accessible Documents',
        value: documentStats.total,
        subtext: `${documentStats.published} published · ${documentStats.draft} drafts`,
        icon: FileText,
        color: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
      },
      {
        id: 'draft-docs',
        label: 'Draft Work Items',
        value: documentStats.draft,
        subtext: 'In-progress authored drafts',
        icon: FileEdit,
        color: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border',
      },
      {
        id: 'in-review',
        label: 'Under Review',
        value: documentStats.inReview,
        subtext: 'Submitted for peer/audit review',
        icon: Clock,
        color: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border',
      },
      {
        id: 'published-docs',
        label: 'Published Documents',
        value: documentStats.published,
        subtext: 'Active verified specifications',
        icon: ShieldCheck,
        color: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
      },
    ];
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card
            key={card.id}
            className="hover:border-brand-accent/40 transition-colors shadow-sm bg-light-surface-1 dark:bg-dark-surface-1 border-light-border dark:border-dark-border"
          >
            <CardContent className="p-3 sm:p-3.5 flex items-center justify-between gap-2.5">
              <div className="min-w-0">
                <span className="font-mono text-[9px] sm:text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted font-semibold block truncate">
                  {card.label}
                </span>
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-light-text-primary dark:text-dark-text-primary mt-0.5 tracking-tight">
                  {card.value}
                </div>
                <span className="text-[10px] text-light-text-secondary dark:text-dark-text-secondary mt-0.5 block truncate">
                  {card.subtext}
                </span>
              </div>
              <div className={`p-2 rounded-btn shrink-0 border ${card.color}`}>
                <Icon className="w-4 h-4" />
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
