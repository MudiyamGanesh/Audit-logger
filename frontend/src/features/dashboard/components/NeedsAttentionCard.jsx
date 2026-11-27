import React from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Mail, UserX, Clock, ArrowRight, ShieldAlert, FileEdit } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/common/Card';
import { Button } from '../../../components/common/Button';

/**
 * Needs Attention Component
 * Highlights only genuine, role-specific actionable items.
 * When no actions are pending, displays a restrained operational baseline.
 */
export function NeedsAttentionCard({
  documentStats = { total: 0, draft: 0, inReview: 0, published: 0 },
  userStats = { total: 0, active: 0, invited: 0, suspended: 0 },
  role = 'USER',
}) {
  const items = [];

  if (role === 'ADMIN') {
    if (userStats.invited > 0) {
      items.push({
        id: 'pending-invites',
        title: 'Pending Operator Invitations',
        description: `${userStats.invited} ${userStats.invited === 1 ? 'invitation is' : 'invitations are'} pending activation and password setup.`,
        actionLabel: 'Manage Users',
        actionPath: '/admin/users',
        badge: `${userStats.invited} Pending`,
        badgeColor: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border',
        icon: Mail,
      });
    }

    if (userStats.suspended > 0) {
      items.push({
        id: 'suspended-accounts',
        title: 'Suspended Operator Accounts',
        description: `${userStats.suspended} ${userStats.suspended === 1 ? 'account is' : 'accounts are'} currently locked under suspension governance.`,
        actionLabel: 'Review Accounts',
        actionPath: '/admin/users',
        badge: `${userStats.suspended} Suspended`,
        badgeColor: 'text-light-text-muted dark:text-dark-text-muted bg-light-surface-3/60 dark:bg-dark-surface-1 border-light-border/60 dark:border-dark-border/40',
        icon: UserX,
      });
    }

    if (documentStats.inReview > 0) {
      items.push({
        id: 'in-review-docs',
        title: 'Documents Awaiting Approval',
        description: `${documentStats.inReview} ${documentStats.inReview === 1 ? 'document is' : 'documents are'} in review ready for publication or rejection.`,
        actionLabel: 'Review Documents',
        actionPath: '/documents',
        badge: `${documentStats.inReview} In Review`,
        badgeColor: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
        icon: Clock,
      });
    }
  } else if (role === 'AUDITOR') {
    if (documentStats.inReview > 0) {
      items.push({
        id: 'compliance-review',
        title: 'Documents Pending Compliance Review',
        description: `${documentStats.inReview} ${documentStats.inReview === 1 ? 'document requires' : 'documents require'} auditor review and signoff.`,
        actionLabel: 'Review Documents',
        actionPath: '/documents',
        badge: `${documentStats.inReview} In Review`,
        badgeColor: 'text-brand-accent bg-dark-accent-subtle border-brand-accent/30',
        icon: Clock,
      });
    }
  } else {
    // USER role
    if (documentStats.draft > 0) {
      items.push({
        id: 'draft-docs',
        title: 'Incomplete Draft Documents',
        description: `You have ${documentStats.draft} ${documentStats.draft === 1 ? 'draft document' : 'draft documents'} awaiting completion and review submission.`,
        actionLabel: 'View Drafts',
        actionPath: '/documents',
        badge: `${documentStats.draft} Drafts`,
        badgeColor: 'text-light-text-secondary dark:text-dark-text-secondary bg-light-surface-2 dark:bg-dark-surface-2 border-light-border dark:border-dark-border',
        icon: FileEdit,
      });
    }
  }

  return (
    <Card className="shadow-sm bg-light-surface-1 dark:bg-dark-surface-1 border-light-border dark:border-dark-border">
      <CardHeader className="pb-2 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs sm:text-sm font-semibold flex items-center gap-2 text-light-text-primary dark:text-dark-text-primary">
            <ShieldAlert className="w-3.5 h-3.5 text-brand-accent" />
            <span>Needs Attention</span>
          </CardTitle>
          {items.length > 0 && (
            <span className="font-mono text-[10px] px-2 py-0.5 rounded-badge font-semibold bg-dark-accent-subtle text-brand-accent border border-brand-accent/30">
              {items.length} Actionable {items.length === 1 ? 'Item' : 'Items'}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="pt-2 text-xs">
        {items.length === 0 ? (
          <div className="p-2.5 rounded-card bg-light-surface-2/60 dark:bg-dark-surface-2/40 border border-light-border/60 dark:border-dark-border/60 flex items-center gap-2 text-light-text-secondary dark:text-dark-text-secondary">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="text-[11px]">
              All workspace items operational. No pending tasks require immediate operator attention.
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className="p-2 sm:p-2.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/30 dark:bg-dark-surface-2/30 hover:border-brand-accent/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="p-1 rounded-btn bg-dark-accent-subtle text-brand-accent shrink-0 mt-0.5">
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-light-text-primary dark:text-dark-text-primary text-[11px] sm:text-xs">
                          {item.title}
                        </span>
                        <span className={`font-mono text-[9px] px-1.5 py-0.5 rounded border font-semibold ${item.badgeColor}`}>
                          {item.badge}
                        </span>
                      </div>
                      <p className="text-[10px] text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <Link to={item.actionPath} className="shrink-0 self-end sm:self-center">
                    <Button variant="outline" size="sm" className="h-6 text-[11px] px-2">
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="w-3 h-3 ml-1" />
                    </Button>
                  </Link>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
