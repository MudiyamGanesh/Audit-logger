import React from 'react';
import { Link } from 'react-router-dom';
import { Plus, UserPlus, History, Clock, Shield } from 'lucide-react';
import { Button } from '../../../components/common/Button';
import { Badge, StatusBadge } from '../../../components/common/Badge';

/**
 * Workspace Header & Contextual Actions Component
 * Compact situational greeting, active operator context, and focused entry-point triggers.
 */
export function WorkspaceHeader({
  user,
  role = 'USER',
  inReviewCount = 0,
  onOpenCreateModal,
}) {
  const isAdmin = role === 'ADMIN';
  const isAuditor = role === 'AUDITOR';

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-0.5">
      <div>
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
            Workspace Overview
          </h1>
          <StatusBadge status={role} />
        </div>
        <p className="text-[11px] sm:text-xs text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
          Signed in as <strong className="text-light-text-primary dark:text-dark-text-primary font-medium">{user?.displayName || user?.email || 'Operator'}</strong> &bull; Situational awareness and document governance
        </p>
      </div>

      {/* Contextual Quick Actions */}
      <div className="flex items-center gap-2 flex-wrap">
        {/* Primary Action */}
        <Button
          variant="primary"
          size="sm"
          onClick={onOpenCreateModal}
          className="h-8 py-1 px-3 text-xs shadow-sm"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{isAuditor ? 'New Working Paper' : 'Create Document'}</span>
        </Button>

        {/* Secondary Contextual Actions */}
        {inReviewCount > 0 && (
          <Link to="/documents">
            <Button variant="outline" size="sm" className="h-8 py-1 px-2.5 text-xs">
              <Clock className="w-3.5 h-3.5 text-brand-accent" />
              <span>Review Queue ({inReviewCount})</span>
            </Button>
          </Link>
        )}

        {isAdmin && (
          <Link to="/admin/users">
            <Button variant="outline" size="sm" className="h-8 py-1 px-2.5 text-xs">
              <UserPlus className="w-3.5 h-3.5" />
              <span>Manage Users</span>
            </Button>
          </Link>
        )}

        {(isAdmin || isAuditor) && (
          <Link to="/audit-logs">
            <Button variant="outline" size="sm" className="h-8 py-1 px-2.5 text-xs">
              <History className="w-3.5 h-3.5" />
              <span>Audit Explorer</span>
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}
