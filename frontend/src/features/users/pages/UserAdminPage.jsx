import React, { useState } from 'react';
import { Users, UserPlus, ShieldAlert, CheckCircle2, Clock, AlertTriangle, Search, Shield, Mail, XCircle } from 'lucide-react';
import { useUsers, useInviteUser, useSuspendUser, useReactivateUser, useChangeUserRole, useResendInvite, useRevokeInvite } from '../hooks/useUserAdmin';
import { UserTable } from '../components/UserTable';
import { InviteUserModal } from '../components/InviteUserModal';
import { OperatorDetailDrawer } from '../components/OperatorDetailDrawer';
import { Button } from '../../../components/common/Button';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { Input } from '../../../components/common/Input';
import { Badge, StatusBadge } from '../../../components/common/Badge';

export function UserAdminPage() {
  const { data: users = [], isLoading, refetch } = useUsers();
  const inviteMutation = useInviteUser();
  const suspendMutation = useSuspendUser();
  const reactivateMutation = useReactivateUser();
  const changeRoleMutation = useChangeUserRole();
  const resendInviteMutation = useResendInvite();
  const revokeInviteMutation = useRevokeInvite();

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [inspectingOperator, setInspectingOperator] = useState(null);
  const [targetUser, setTargetUser] = useState(null);
  const [actionType, setActionType] = useState(null); // 'suspend' | 'reactivate'
  const [actionReason, setActionReason] = useState('');

  // Revoke Invitation State
  const [revokeTargetUser, setRevokeTargetUser] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');

  // Role Management State
  const [roleModalUser, setRoleModalUser] = useState(null);
  const [selectedRole, setSelectedRole] = useState('USER');
  const [roleReason, setRoleReason] = useState('');

  // Counts
  const activeCount = users.filter((u) => u.status === 'ACTIVE').length;
  const invitedCount = users.filter((u) => u.status === 'INVITED').length;
  const suspendedCount = users.filter((u) => u.status === 'SUSPENDED').length;

  // Filtered users by search query
  const filteredUsers = users.filter((u) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.display_name && u.display_name.toLowerCase().includes(q)) ||
      (u.role && u.role.toLowerCase().includes(q))
    );
  });

  const handleInviteSubmit = async (payload) => {
    try {
      await inviteMutation.mutateAsync(payload);
    } finally {
      setIsInviteModalOpen(false);
    }
  };

  const handleActionConfirm = async () => {
    if (!targetUser) return;

    try {
      if (actionType === 'suspend') {
        await suspendMutation.mutateAsync({
          userId: targetUser.id,
          reason: actionReason.trim() || undefined,
        });
      } else if (actionType === 'reactivate') {
        await reactivateMutation.mutateAsync({
          userId: targetUser.id,
          reason: actionReason.trim() || undefined,
        });
      }
    } finally {
      setTargetUser(null);
      setActionType(null);
      setActionReason('');
    }
  };

  const handleRoleChangeConfirm = async () => {
    if (!roleModalUser) return;

    try {
      await changeRoleMutation.mutateAsync({
        userId: roleModalUser.id,
        role: selectedRole,
        reason: roleReason.trim() || undefined,
      });
    } finally {
      setRoleModalUser(null);
      setRoleReason('');
    }
  };

  const handleResendInvite = async (user) => {
    try {
      await resendInviteMutation.mutateAsync({
        userId: user.id,
        email: user.email,
      });
    } catch (err) {
      console.error('Failed to resend invitation:', err);
    }
  };

  const handleRevokeConfirm = async () => {
    if (!revokeTargetUser) return;

    try {
      await revokeInviteMutation.mutateAsync({
        userId: revokeTargetUser.id,
        reason: revokeReason.trim() || undefined,
      });
    } finally {
      setRevokeTargetUser(null);
      setRevokeReason('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
              User Administration
            </h1>
            <Badge variant="accent" size="sm">ADMIN ACCESS</Badge>
          </div>
          <p className="text-xs sm:text-sm text-light-text-secondary dark:text-dark-text-secondary mt-1">
            Provision user invitations, manage roles, and enforce account lifecycles with last-Admin protection.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => setIsInviteModalOpen(true)}
          className="w-full sm:w-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Invite New Operator</span>
        </Button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm flex items-center justify-between">
          <div>
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Active Operators
            </span>
            <span className="text-2xl font-bold font-mono text-light-text-primary dark:text-dark-text-primary mt-1 block">
              {activeCount}
            </span>
          </div>
          <div className="p-2.5 rounded-btn bg-dark-accent-subtle text-brand-accent">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm flex items-center justify-between">
          <div>
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Pending Activation
            </span>
            <span className="text-2xl font-bold font-mono text-light-text-primary dark:text-dark-text-primary mt-1 block">
              {invitedCount}
            </span>
          </div>
          <div className="p-2.5 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-secondary dark:text-dark-text-secondary">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 shadow-sm flex items-center justify-between">
          <div>
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Suspended Accounts
            </span>
            <span className="text-2xl font-bold font-mono text-light-text-primary dark:text-dark-text-primary mt-1 block">
              {suspendedCount}
            </span>
          </div>
          <div className="p-2.5 rounded-btn bg-slate-800 text-brand-neutral">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search and Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-light-surface-1 dark:bg-dark-surface-1 p-3 rounded-card border border-light-border dark:border-dark-border shadow-sm">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-light-text-muted dark:text-dark-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search operators by email, display name, or role..."
            className="w-full pl-9 pr-4 py-1.5 text-xs rounded-btn border border-light-border dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-primary dark:text-dark-text-primary placeholder:text-light-text-muted dark:placeholder:text-dark-text-muted focus:outline-none focus:ring-1 focus:ring-brand-accent transition-colors font-sans"
          />
        </div>
        <div className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted">
          Showing {filteredUsers.length} of {users.length} registered operators
        </div>
      </div>

      {/* Users Data Table */}
      <UserTable
        users={filteredUsers}
        isLoading={isLoading}
        onInspectOperator={(user) => setInspectingOperator(user)}
        onChangeRole={(user) => {
          setRoleModalUser(user);
          setSelectedRole(user.role || 'USER');
          setRoleReason('');
        }}
        onSuspend={(user) => {
          setTargetUser(user);
          setActionType('suspend');
          setActionReason('');
        }}
        onReactivate={(user) => {
          setTargetUser(user);
          setActionType('reactivate');
          setActionReason('');
        }}
        onResendInvite={handleResendInvite}
        onRevokeInvite={(user) => {
          setRevokeTargetUser(user);
          setRevokeReason('');
        }}
      />

      {/* Invite Operator Modal */}
      <InviteUserModal
        isOpen={isInviteModalOpen}
        onClose={() => setIsInviteModalOpen(false)}
        onSubmit={handleInviteSubmit}
        isLoading={inviteMutation.isPending}
      />

      {/* Role Management Dialog */}
      <Dialog
        isOpen={Boolean(roleModalUser)}
        onClose={() => {
          setRoleModalUser(null);
          setRoleReason('');
        }}
        title="Modify Operator Role"
        description="Alter application role context and access permissions. Role modifications are authoritatively recorded in immutable audit events."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border flex items-center justify-between">
            <div>
              <p className="font-semibold text-light-text-primary dark:text-dark-text-primary">
                {roleModalUser?.display_name || roleModalUser?.email}
              </p>
              <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
                {roleModalUser?.email}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="font-mono text-[9px] uppercase text-light-text-muted dark:text-dark-text-muted">
                Current Role
              </span>
              <StatusBadge status={roleModalUser?.role || 'USER'} />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-light-text-primary dark:text-dark-text-primary mb-1">
              Select New System Role
            </label>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="w-full px-3 py-2 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-2 text-light-text-primary dark:text-dark-text-primary focus:outline-none focus:ring-1 focus:ring-brand-accent text-xs font-mono"
            >
              <option value="USER">USER — Read & Edit Own Documents</option>
              <option value="AUDITOR">AUDITOR — System-wide Document & Audit Inspection</option>
              <option value="ADMIN">ADMIN — Full Administrative & Operator Role Governance</option>
            </select>
          </div>

          {/* Last-Admin Protection Warning */}
          {roleModalUser?.role === 'ADMIN' && selectedRole !== 'ADMIN' && (
            <div className="p-3 rounded-btn border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <span className="font-semibold block">Last-Admin Protection Invariant</span>
                Demoting an administrator requires at least one other active system administrator. If this account is the sole active administrator, the request will be rejected.
              </div>
            </div>
          )}

          <Input
            label="Reason for Role Change (Optional Audit Attribution)"
            value={roleReason}
            onChange={(e) => setRoleReason(e.target.value)}
            placeholder="e.g. Promoted to security compliance auditor / periodic access review"
          />

          <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
            <Button
              variant="ghost"
              onClick={() => {
                setRoleModalUser(null);
                setRoleReason('');
              }}
              disabled={changeRoleMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleRoleChangeConfirm}
              isLoading={changeRoleMutation.isPending}
              disabled={roleModalUser?.role === selectedRole}
            >
              Confirm Role Change
            </Button>
          </DialogFooter>
        </div>
      </Dialog>

      {/* Suspend / Reactivate Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(targetUser && actionType)}
        onClose={() => {
          setTargetUser(null);
          setActionType(null);
          setActionReason('');
        }}
        title={actionType === 'suspend' ? 'Suspend Operator Account' : 'Reactivate Operator Account'}
        description={
          actionType === 'suspend'
            ? 'Suspending an account terminates all active sessions immediately and prevents further API requests.'
            : 'Reactivating an account restores full access permissions based on the operator role.'
        }
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-btn bg-light-surface-2 dark:bg-dark-surface-2 border border-light-border dark:border-dark-border">
            <p className="font-semibold text-light-text-primary dark:text-dark-text-primary">
              {targetUser?.display_name || targetUser?.email}
            </p>
            <p className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
              Role: {targetUser?.role} &bull; Status: {targetUser?.status}
            </p>
          </div>

          <Input
            label="Reason for Action (Recorded in Audit Trail)"
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
            placeholder={
              actionType === 'suspend'
                ? 'e.g. Security credential rotation / anomalous activity'
                : 'e.g. Identity re-verification completed'
            }
          />

          <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
            <Button
              variant="ghost"
              onClick={() => {
                setTargetUser(null);
                setActionType(null);
                setActionReason('');
              }}
              disabled={suspendMutation.isPending || reactivateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant={actionType === 'suspend' ? 'danger' : 'primary'}
              onClick={handleActionConfirm}
              isLoading={suspendMutation.isPending || reactivateMutation.isPending}
            >
              {actionType === 'suspend' ? 'Suspend Account' : 'Reactivate Account'}
            </Button>
          </DialogFooter>
        </div>
      </Dialog>

      {/* Revoke Invitation Dialog */}
      <Dialog
        isOpen={Boolean(revokeTargetUser)}
        onClose={() => {
          setRevokeTargetUser(null);
          setRevokeReason('');
        }}
        title="Revoke Operator Invitation"
        description="Revoking an invitation immediately deactivates the account. The recipient will not be able to establish credentials or activate."
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-btn bg-red-950/20 dark:bg-red-950/40 border border-red-500/30 text-red-600 dark:text-red-400">
            Are you sure you want to revoke the pending invitation for{' '}
            <strong className="text-light-text-primary dark:text-dark-text-primary font-mono">
              {revokeTargetUser?.email}
            </strong>
            ?
          </div>

          <Input
            label="Revocation Reason (Recorded in Audit Trail)"
            value={revokeReason}
            onChange={(e) => setRevokeReason(e.target.value)}
            placeholder="e.g. Sent to incorrect address / superseded by new role"
          />

          <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
            <Button
              variant="ghost"
              onClick={() => {
                setRevokeTargetUser(null);
                setRevokeReason('');
              }}
              disabled={revokeInviteMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleRevokeConfirm}
              isLoading={revokeInviteMutation.isPending}
            >
              Confirm Revoke
            </Button>
          </DialogFooter>
        </div>
      </Dialog>

      {/* Operator Detail Drawer */}
      <OperatorDetailDrawer
        isOpen={Boolean(inspectingOperator)}
        onClose={() => setInspectingOperator(null)}
        operator={inspectingOperator}
        onChangeRole={(user) => {
          setRoleModalUser(user);
          setSelectedRole(user.role || 'USER');
          setRoleReason('');
        }}
        onSuspend={(user) => {
          setTargetUser(user);
          setActionType('suspend');
          setActionReason('');
        }}
        onReactivate={(user) => {
          setTargetUser(user);
          setActionType('reactivate');
          setActionReason('');
        }}
        onResendInvite={handleResendInvite}
        onRevokeInvite={(user) => {
          setRevokeTargetUser(user);
          setRevokeReason('');
        }}
      />
    </div>
  );
}
