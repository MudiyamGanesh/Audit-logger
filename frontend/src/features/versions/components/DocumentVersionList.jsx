import React from 'react';
import { History, GitCommit, ArrowRight, User, Eye } from 'lucide-react';
import { StatusBadge } from '../../../components/common/Badge';
import { Button } from '../../../components/common/Button';
import { TableSkeleton } from '../../../components/common/LoadingSkeleton';
import { EmptyState } from '../../../components/common/EmptyState';
import { formatTimestamp } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

export function DocumentVersionList({
  versions = [],
  isLoading = false,
  onCompare,
  onInspect,
}) {
  if (isLoading) {
    return <TableSkeleton rows={4} columns={3} />;
  }

  if (!versions || versions.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No revisions recorded"
        description="This document does not have any recorded version snapshots yet."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-2 border-b border-light-border dark:border-dark-border">
        <h3 className="text-sm font-semibold text-light-text-primary dark:text-dark-text-primary flex items-center gap-2">
          <History className="w-4 h-4 text-brand-accent" />
          <span>Revision History ({versions.length})</span>
        </h3>
        {versions.length > 1 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onCompare(versions[0]?.version_number, versions[1]?.version_number)}
          >
            <GitCommit className="w-3.5 h-3.5" />
            <span>Compare Latest</span>
          </Button>
        )}
      </div>

      {/* Timeline items */}
      <div className="relative pl-6 space-y-6 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-light-border dark:before:bg-dark-border">
        {versions.map((ver, idx) => {
          const isLatest = idx === 0;
          const prevVersion = versions[idx + 1];

          return (
            <div key={ver.id || ver.version_number} className="relative group">
              {/* Timeline dot */}
              <div
                className={`absolute -left-6 top-1.5 w-4 h-4 rounded-full border-2 bg-light-surface-1 dark:bg-dark-surface-1 transition-colors ${
                  isLatest
                    ? 'border-brand-accent shadow-[0_0_8px_rgba(79,124,254,0.4)]'
                    : 'border-light-text-muted dark:border-dark-text-muted'
                }`}
              />

              <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 hover:border-brand-accent/40 dark:hover:border-brand-accent/40 transition-colors shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-light-border dark:border-dark-border">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-light-text-primary dark:text-dark-text-primary bg-light-surface-2 dark:bg-dark-surface-2 px-2 py-0.5 rounded-btn">
                      v{ver.version_number}
                    </span>
                    {isLatest && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-badge bg-dark-accent-subtle text-brand-accent border border-brand-accent/30 font-semibold uppercase">
                        Current
                      </span>
                    )}
                    <StatusBadge status={ver.status} />
                    <span className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary">
                      {ver.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted whitespace-nowrap">
                      {formatTimestamp(ver.created_at)}
                    </span>
                    {onInspect && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onInspect(ver)}
                        className="h-7 text-xs px-2"
                        title={`Inspect snapshot for v${ver.version_number}`}
                      >
                        <Eye className="w-3 h-3" />
                        <span>Inspect</span>
                      </Button>
                    )}
                    {prevVersion && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onCompare(prevVersion.version_number, ver.version_number)}
                        className="h-7 text-xs px-2"
                        title={`Compare v${prevVersion.version_number} with v${ver.version_number}`}
                      >
                        <ArrowRight className="w-3 h-3" />
                        <span>Compare with v{prevVersion.version_number}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="pt-2 text-xs text-light-text-secondary dark:text-dark-text-secondary flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="italic text-light-text-primary dark:text-dark-text-primary">
                    &ldquo;{ver.change_summary || 'No change summary provided for this revision.'}&rdquo;
                  </p>
                  <div className="flex items-center gap-1 font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted shrink-0">
                    <User className="w-3 h-3" />
                    <span>Author: {truncateId(ver.author_id)}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
