import React from 'react';
import { UserCheck, UserX, User, Shield, Mail, XCircle, Eye } from 'lucide-react';
import { StatusBadge, Badge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { TableSkeleton } from '../../../components/common/LoadingSkeleton';
import { EmptyState } from '../../../components/common/EmptyState';
import { formatDate, truncateId } from '../../../utils/formatters';
import { useAuth } from '../../../context/AuthContext';

export function UserTable({
  users = [],
  isLoading = false,
  onChangeRole,
  onSuspend,
  onReactivate,
  onResendInvite,
  onRevokeInvite,
  onInspectOperator,
}) {
  const { user: currentUser } = useAuth();

  if (isLoading) {
    return <TableSkeleton rows={5} columns={5} />;
  }

  if (!users || users.length === 0) {
    return (
      <EmptyState
        icon={User}
        title="No user accounts found"
        description="No user accounts are registered in the system."
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="border-b border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 text-light-text-secondary dark:text-dark-text-secondary uppercase tracking-wider font-mono text-[10px]">
            <th className="py-3 px-4 font-semibold">User / Email</th>
            <th className="py-3 px-4 font-semibold">Role Context</th>
            <th className="py-3 px-4 font-semibold">Account Status</th>
            <th className="py-3 px-4 font-semibold">Registered</th>
            <th className="py-3 px-4 font-semibold text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-light-border dark:divide-dark-border">
          {users.map((u) => {
            const isSelf = currentUser?.id && u.id === currentUser.id;
            const isTargetAdmin = u.role === 'ADMIN';

            return (
              <tr
                key={u.id}
                className="hover:bg-light-surface-2/50 dark:hover:bg-dark-surface-2/50 transition-colors"
              >
                {/* User / Email */}
                <td className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-btn bg-dark-accent-subtle flex items-center justify-center text-brand-accent font-mono text-xs font-bold border border-brand-accent/30 shrink-0">
                      {u.email ? u.email.charAt(0).toUpperCase() : 'U'}
                    </div>
                    <div>
                      <span className="font-semibold text-light-text-primary dark:text-dark-text-primary block">
                        {u.display_name || u.email.split('@')[0]}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-mono text-brand-accent uppercase font-bold">
                            (You)
                          </span>
                        )}
                      </span>
                      <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted block">
                        {u.email}
                      </span>
                    </div>
                  </div>
                </td>

                {/* Role */}
                <td className="py-3 px-4">
                  <StatusBadge status={u.role} />
                </td>

                {/* Status */}
                <td className="py-3 px-4">
                  <StatusBadge status={u.status} />
                </td>

                {/* Registered */}
                <td className="py-3 px-4 text-light-text-muted dark:text-dark-text-muted whitespace-nowrap font-mono text-[11px]">
                  {formatDate(u.created_at)}
                </td>

                {/* Actions */}
                <td className="py-3 px-4 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    {/* Inspect Operator */}
                    {onInspectOperator && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onInspectOperator(u)}
                        className="p-1.5 h-7 w-7 text-light-text-secondary hover:text-light-text-primary"
                        title="Inspect operator identity & audit trail"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                    )}

                    {/* Role Modification Action */}
                    {onChangeRole && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onChangeRole(u)}
                        className="h-7 text-xs px-2 text-brand-accent hover:text-brand-accent"
                        title="Modify operator role"
                      >
                        <Shield className="w-3.5 h-3.5" />
                        <span>Role</span>
                      </Button>
                    )}

                    {/* Account Lifecycle Action */}
                    {isSelf ? (
                      <span className="text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted px-1.5 py-0.5 rounded bg-light-surface-2 dark:bg-dark-surface-2">
                        Self
                      </span>
                    ) : u.status === 'INVITED' ? (
                      <>
                        {onResendInvite && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => onResendInvite(u)}
                            className="h-7 text-xs px-2 text-brand-accent hover:text-brand-accent"
                            title="Resend invitation email"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Resend</span>
                          </Button>
                        )}
                        {onRevokeInvite && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => onRevokeInvite(u)}
                            className="h-7 text-xs px-2 text-rose-500 hover:text-rose-600"
                            title="Revoke invitation"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </Button>
                        )}
                      </>
                    ) : u.status === 'DEACTIVATED' ? (
                      <span className="text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted px-1.5 py-0.5 rounded bg-light-surface-2 dark:bg-dark-surface-2">
                        Revoked
                      </span>
                    ) : u.status === 'SUSPENDED' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onReactivate(u)}
                        className="h-7 text-xs px-2 text-emerald-600 dark:text-emerald-400 hover:text-emerald-700"
                        title="Reactivate suspended user account"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Reactivate</span>
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSuspend(u)}
                        className="h-7 text-xs px-2 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                        title="Suspend user account"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>Suspend</span>
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
