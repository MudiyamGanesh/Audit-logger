import React, { useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useAppNavigate } from '../../demo/DemoContext';
import { useOperationsDashboard } from '../hooks/useOperationsDashboard';
import { useDocuments } from '../../documents/hooks/useDocuments';
import { PlatformMetricsGrid } from './PlatformMetricsGrid';
import { SystemActivityFeed } from './SystemActivityFeed';
import { NeedsAttentionSection } from './NeedsAttentionSection';
import { AuditDetailDrawer } from '../../audit/components/AuditDetailDrawer';

export function OperationsDashboardView({ role: propRole }) {
  const navigate = useAppNavigate();
  const { role: contextRole } = useAuth();
  const role = propRole || contextRole || 'USER';
  const isAuditorOrAdmin = role === 'ADMIN' || role === 'AUDITOR';
  const [selectedAuditLog, setSelectedAuditLog] = useState(null);

  // 1. Privileged telemetry for AUDITOR and ADMIN
  const opsData = useOperationsDashboard({ enabled: isAuditorOrAdmin });

  // 2. User-scoped documents for standard USER (strictly RLS-scoped, no audit/incident queries)
  const docData = useDocuments({ limit: 100, enabled: !isAuditorOrAdmin });

  let metrics;
  let systemActivity;
  let needsAttention;
  let isLoading;
  let error;

  if (isAuditorOrAdmin) {
    metrics = opsData.metrics;
    systemActivity = opsData.systemActivity;
    needsAttention = opsData.needsAttention;
    isLoading = opsData.isLoading;
    error = opsData.error;
  } else {
    const allDocs = docData.data?.documents || [];
    metrics = {
      accessibleDocuments: docData.data?.pagination?.total ?? allDocs.length,
      draftDocuments: allDocs.filter((d) => d.status === 'DRAFT').length,
      inReviewDocuments: allDocs.filter((d) => d.status === 'IN_REVIEW').length,
      publishedDocuments: allDocs.filter((d) => d.status === 'PUBLISHED').length,
    };

    systemActivity = allDocs.slice(0, 15).map((doc) => ({
      id: doc.id,
      title: doc.title,
      status: doc.status,
      action: doc.status,
      entityType: 'document',
      author: doc.created_by ? `User ${String(doc.created_by).substring(0, 8)}` : null,
      timestamp: doc.updated_at || doc.created_at,
      link: `/documents/${doc.id}`,
    }));

    const userNeedsAttention = [];
    allDocs.filter((d) => d.status === 'DRAFT').forEach((doc) => {
      userNeedsAttention.push({
        id: `draft-${doc.id}`,
        title: doc.title,
        severity: 'MEDIUM',
        status: 'DRAFT',
        reason: 'In-progress draft awaiting completion and review submission',
        link: `/documents/${doc.id}`,
        timestamp: doc.updated_at || doc.created_at,
      });
    });

    allDocs.filter((d) => d.status === 'IN_REVIEW').forEach((doc) => {
      userNeedsAttention.push({
        id: `review-${doc.id}`,
        title: doc.title,
        severity: 'LOW',
        status: 'IN_REVIEW',
        reason: 'Specification submitted for peer/compliance review',
        link: `/documents/${doc.id}`,
        timestamp: doc.updated_at || doc.created_at,
      });
    });

    needsAttention = userNeedsAttention.slice(0, 5);
    isLoading = docData.isLoading;
    error = docData.error ? (docData.error.message || 'Failed to load documents') : null;
  }

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:overflow-hidden">
      {/* Error Banner if API error occurs */}
      {error && (
        <div className="flex-shrink-0 p-3 text-xs rounded-card border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400">
          Failed to load live dashboard operations: {error}
        </div>
      )}

      {/* 1. Platform Overview: Four Primary Metrics */}
      <section className="flex-shrink-0">
        <PlatformMetricsGrid metrics={metrics} isLoading={isLoading} role={role} />
      </section>

      {/* 2. Operational Split: Activity Feed (Left) & Needs Attention (Right) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-4 lg:overflow-hidden">
        {/* Left Column: Chronological Activity Feed */}
        <div className="h-[380px] lg:h-full lg:min-h-0 lg:overflow-hidden">
          <SystemActivityFeed
            activity={systemActivity}
            isLoading={isLoading}
            role={role}
            onSelectAuditLog={(log) => setSelectedAuditLog(log)}
          />
        </div>

        {/* Right Column: Needs Attention / Incident Details */}
        <div className="h-[380px] lg:h-full lg:min-h-0 lg:overflow-hidden">
          <NeedsAttentionSection items={needsAttention} isLoading={isLoading} role={role} />
        </div>
      </div>

      {/* Audit Detail Quick View Drawer */}
      <AuditDetailDrawer
        isOpen={Boolean(selectedAuditLog)}
        onClose={() => setSelectedAuditLog(null)}
        log={selectedAuditLog}
        onFilterTrace={(traceId) => navigate(`/audit-logs?trace=${encodeURIComponent(traceId)}`)}
      />
    </div>
  );
}
