import React, { useState } from 'react';
import {
  User,
  Shield,
  Copy,
  Check,
  Clock,
  Calendar,
  AlertTriangle,
  UserCheck,
  UserX,
  Mail,
  XCircle,
  History,
  Activity
} from 'lucide-react';
import { Drawer } from '../../../components/common/Drawer';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { useAuditLogs } from '../../audit/hooks/useAuditLogs';
import { formatTimestamp } from '../../../utils/diffHelper';
import { formatDate, truncateId } from '../../../utils/formatters';
import { useAuth } from '../../../context/AuthContext';

export function OperatorDetailDrawer({
  isOpen,
  onClose,
  operator,
  onChangeRole,
  onSuspend,
  onReactivate,
  onResendInvite,
  onRevokeInvite,
}) {
  const { user: currentUser } = useAuth();
  const [copiedId, setCopiedId] = useState(false);

  // Operator activity logs
  const { data: auditData, isLoading: isAuditLoading } = useAuditLogs({
    actorId: operator?.id,
    limit: 20,
  });

  if (!operator) return null;

  const isSelf = currentUser?.id && operator.id === currentUser.id;
  const logs = auditData?.auditLogs || [];

  const handleCopyId = () => {
    navigator.clipboard.writeText(operator.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Operator Account Governance"
      description="Inspect identity verification, lifecycle status, privileges, and immutable activity history."
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full">
          <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
            RBAC Enforcement: ACTIVE
          </span>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close Panel
          </Button>
        </div>
      }
    >
      <div className="space-y-6 text-xs p-1">
        {/* Operator Profile Header Card */}
        <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-card bg-dark-accent-subtle border border-brand-accent/40 flex items-center justify-center text-brand-accent font-bold text-lg">
              {operator.email ? operator.email.charAt(0).toUpperCase() : 'U'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-base text-light-text-primary dark:text-dark-text-primary">
                  {operator.display_name || operator.email.split('@')[0]}
                </h3>
                {isSelf && (
                  <span className="text-[10px] font-mono font-bold text-brand-accent px-1.5 py-0.5 rounded bg-dark-accent-subtle">
                    (You)
                  </span>
                )}
              </div>
              <p className="font-mono text-xs text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
                {operator.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge status={operator.role} />
            <StatusBadge status={operator.status} />
          </div>
        </div>

        {/* Identity & Technical Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Operator UUID
            </span>
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[11px] text-light-text-primary dark:text-dark-text-primary truncate">
                {truncateId(operator.id, 8, 6)}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                className="text-light-text-muted hover:text-light-text-primary transition-colors p-1"
                title="Copy User ID"
              >
                {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Account Registered
            </span>
            <span className="font-mono text-[11px] text-light-text-primary dark:text-dark-text-primary block mt-1">
              {formatDate(operator.created_at)}
            </span>
          </div>

          <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block font-semibold">
              Last Profile Mutation
            </span>
            <span className="font-mono text-[11px] text-light-text-primary dark:text-dark-text-primary block mt-1">
              {formatDate(operator.updated_at || operator.created_at)}
            </span>
          </div>
        </div>

        {/* Administrative Lifecycle Controls */}
        <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 space-y-3">
          <h4 className="font-semibold text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
            <Shield className="w-4 h-4 text-brand-accent" />
            <span>Account Privileges & Lifecycle Actions</span>
          </h4>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Change Role Button */}
            {onChangeRole && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onChangeRole(operator);
                  onClose();
                }}
              >
                <Shield className="w-3.5 h-3.5 text-brand-accent" />
                <span>Modify Role ({operator.role})</span>
              </Button>
            )}

            {/* Suspend / Reactivate Controls */}
            {!isSelf && operator.status === 'ACTIVE' && onSuspend && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onSuspend(operator);
                  onClose();
                }}
                className="text-amber-500 border-amber-500/30 hover:bg-amber-500/10"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Suspend Account</span>
              </Button>
            )}

            {!isSelf && operator.status === 'SUSPENDED' && onReactivate && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  onReactivate(operator);
                  onClose();
                }}
                className="text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/10"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Reactivate Account</span>
              </Button>
            )}

            {/* Invitation Controls */}
            {operator.status === 'INVITED' && (
              <>
                {onResendInvite && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onResendInvite(operator);
                      onClose();
                    }}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Resend Invitation Email</span>
                  </Button>
                )}
                {onRevokeInvite && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onRevokeInvite(operator);
                      onClose();
                    }}
                    className="text-rose-500 border-rose-500/30 hover:bg-rose-500/10"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Revoke Invitation</span>
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Operator Recent Activity Timeline */}
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-1 border-b border-light-border dark:border-dark-border">
            <h4 className="font-semibold text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
              <Activity className="w-4 h-4 text-brand-accent" />
              <span>Operator Activity Trail ({logs.length} events)</span>
            </h4>
            <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
              Actions authored by operator
            </span>
          </div>

          {isAuditLoading ? (
            <div className="p-4 text-center text-light-text-muted">Loading operator audit records...</div>
          ) : logs.length === 0 ? (
            <div className="p-6 text-center text-light-text-muted dark:text-dark-text-muted italic border border-dashed border-light-border dark:border-dark-border rounded-card">
              No audit actions authored by this operator yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs text-xs"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <StatusBadge status={log.action} />
                    <span className="font-mono font-semibold text-light-text-primary dark:text-dark-text-primary">
                      {log.entity_type}
                    </span>
                    <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted">
                      ID: {truncateId(log.entity_id || '')}
                    </span>
                  </div>

                  <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                    {formatTimestamp(log.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
