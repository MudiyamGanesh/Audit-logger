import React, { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useDocuments, useCreateDocument } from '../../documents/hooks/useDocuments';
import { useAuditLogs } from '../../audit/hooks/useAuditLogs';
import { useUsers } from '../../users/hooks/useUserAdmin';

// Dashboard Components
import { SecurityDashboardView } from '../components/SecurityDashboardView';
import { WorkspaceHeader } from '../components/WorkspaceHeader';
import { OperationalMetrics } from '../components/OperationalMetrics';
import { ContinueWorkingCard } from '../components/ContinueWorkingCard';
import { NeedsAttentionCard } from '../components/NeedsAttentionCard';
import { RecentActivityFeed } from '../components/RecentActivityFeed';

// Modals and Drawers
import { AuditDetailDrawer } from '../../audit/components/AuditDetailDrawer';
import { DocumentEditorModal } from '../../documents/components/DocumentEditorModal';

/**
 * Refined Audit Logger Dashboard Page
 * 
 * Provides immediate situational awareness answering three core operational questions:
 * 1. What is happening in this workspace? (Operational metrics + Recent Activity stream)
 * 2. What requires attention? (Needs Attention actionable items)
 * 3. Where should the user continue working? (Continue Working recently modified documents)
 * 
 * Sourced entirely from live Express /api/v1 backend endpoints. Zero mock or hardcoded statistics.
 */
export function DashboardPage() {
  const { role } = useAuth();
  const isAdmin = role === 'ADMIN';
  const isAuditor = role === 'AUDITOR';

  // For ADMIN and AUDITOR, present the Phase 6 Security Operations Dashboard
  if (isAdmin || isAuditor) {
    return <SecurityDashboardView />;
  }

  // Otherwise, for regular USER, present the document workspace overview
  return <UserWorkspaceView />;
}

function UserWorkspaceView() {
  const { user, role } = useAuth();
  const isAdmin = role === 'ADMIN';
  const isAuditor = role === 'AUDITOR';

  const [selectedAuditLog, setSelectedAuditLog] = useState(null);
  const [isCreateDocModalOpen, setIsCreateDocModalOpen] = useState(false);

  // Queries - Strictly role-scoped to prevent unauthorized endpoint polling
  const { data: docData, isLoading: isDocLoading } = useDocuments({
    limit: 100,
    includeDeleted: isAdmin,
  });

  // Only query audit logs for AUDITOR and ADMIN (USER receives 403 Forbidden on /api/v1/audit-logs)
  const { data: auditData, isLoading: isAuditLoading } = useAuditLogs({
    limit: 10,
    enabled: isAdmin || isAuditor,
  });

  // Only query user admin for ADMIN (USER and AUDITOR receive 403 Forbidden on /api/v1/auth/users)
  const { data: users = [], isLoading: isUsersLoading } = useUsers({
    enabled: isAdmin,
  });

  const createDocMutation = useCreateDocument();

  // Document stats aggregation from actual API data
  const allDocs = docData?.documents || [];
  const docStats = {
    total: docData?.pagination?.total ?? allDocs.length,
    draft: allDocs.filter((d) => d.status === 'DRAFT').length,
    inReview: allDocs.filter((d) => d.status === 'IN_REVIEW').length,
    published: allDocs.filter((d) => d.status === 'PUBLISHED').length,
    archived: allDocs.filter((d) => d.status === 'ARCHIVED').length,
    workingPapers: allDocs.filter((d) => d.metadata?.type === 'WORKING_PAPER').length,
  };

  // User stats aggregation from actual API data
  const userStats = {
    total: users.length,
    active: users.filter((u) => u.status === 'ACTIVE').length,
    invited: users.filter((u) => u.status === 'INVITED').length,
    suspended: users.filter((u) => u.status === 'SUSPENDED').length,
  };

  const auditCount = auditData?.pagination?.total ?? (auditData?.auditLogs?.length || 0);
  const auditLogs = auditData?.auditLogs || [];

  const handleCreateDocument = async (payload) => {
    try {
      await createDocMutation.mutateAsync({
        ...payload,
        metadata: role === 'AUDITOR' ? { type: 'WORKING_PAPER' } : {},
      });
    } finally {
      setIsCreateDocModalOpen(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. Welcome and Workspace Context + Quick Actions */}
      <WorkspaceHeader
        user={user}
        role={role}
        inReviewCount={docStats.inReview}
        onOpenCreateModal={() => setIsCreateDocModalOpen(true)}
      />

      {/* 2. Compact Operational Summary (Max 4 Cards per role) */}
      <OperationalMetrics
        documentStats={docStats}
        userStats={userStats}
        auditCount={auditCount}
        isLoading={isDocLoading || (isAdmin && isUsersLoading)}
        role={role}
      />

      {/* 3 & 4. Balanced Two-Column Operational Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
        {/* Left Column: Continue Working & Needs Attention */}
        <div className="space-y-3.5">
          {/* Continue Working: Recently modified or authored documents */}
          <ContinueWorkingCard
            documents={allDocs}
            isLoading={isDocLoading}
            role={role}
          />

          {/* Needs Attention: Role-specific actionable items or restrained operational state */}
          <NeedsAttentionCard
            documentStats={docStats}
            userStats={userStats}
            role={role}
          />
        </div>

        {/* Right Column: Recent Activity Feed */}
        <div>
          <RecentActivityFeed
            logs={auditLogs}
            documents={allDocs}
            isLoading={(isAdmin || isAuditor) ? isAuditLoading : isDocLoading}
            onSelectLog={(log) => setSelectedAuditLog(log)}
            role={role}
          />
        </div>
      </div>

      {/* Create Document Modal Triggered from Primary Action */}
      <DocumentEditorModal
        isOpen={isCreateDocModalOpen}
        onClose={() => setIsCreateDocModalOpen(false)}
        onSubmit={handleCreateDocument}
        isLoading={createDocMutation.isPending}
      />

      {/* Deep Audit Inspection Drawer for Auditor / Admin */}
      <AuditDetailDrawer
        isOpen={Boolean(selectedAuditLog)}
        onClose={() => setSelectedAuditLog(null)}
        log={selectedAuditLog}
      />
    </div>
  );
}
