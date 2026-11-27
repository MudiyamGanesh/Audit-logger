import React, { useState, useEffect } from 'react';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { Button } from '../../../components/common/Button';
import { Select } from '../../../components/common/Input';
import { Badge } from '../../../components/common/Badge';
import { useCompareVersions } from '../hooks/useDocumentVersions';
import { GitCompare, Loader2, ArrowRight } from 'lucide-react';
import { formatTimestamp } from '../../../utils/diffHelper';

export function VersionCompareModal({
  isOpen,
  onClose,
  documentId,
  versions = [],
  initialV1,
  initialV2,
}) {
  const [v1, setV1] = useState(initialV1 || (versions[1]?.version_number || 1));
  const [v2, setV2] = useState(initialV2 || (versions[0]?.version_number || 2));

  useEffect(() => {
    if (initialV1) setV1(Number(initialV1));
    if (initialV2) setV2(Number(initialV2));
  }, [initialV1, initialV2]);

  const { data: comparison, isLoading, isError, error } = useCompareVersions(documentId, v1, v2);

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Structured Revision Comparison"
      description="Inspect field-level modifications and content deltas between two document revisions."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-5">
        {/* Version Pickers */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-card bg-light-surface-2/60 dark:bg-dark-surface-2/60 border border-light-border dark:border-dark-border">
          <Select
            label="Base Revision (From)"
            value={v1}
            onChange={(e) => setV1(Number(e.target.value))}
          >
            {versions.map((ver) => (
              <option key={ver.version_number} value={ver.version_number}>
                v{ver.version_number} — {ver.title} ({ver.status})
              </option>
            ))}
          </Select>

          <Select
            label="Target Revision (To)"
            value={v2}
            onChange={(e) => setV2(Number(e.target.value))}
          >
            {versions.map((ver) => (
              <option key={ver.version_number} value={ver.version_number}>
                v{ver.version_number} — {ver.title} ({ver.status})
              </option>
            ))}
          </Select>
        </div>

        {/* Loading state */}
        {isLoading && (
          <div className="py-12 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-brand-accent" />
            <p className="text-xs font-mono text-light-text-muted dark:text-dark-text-muted">
              Computing cryptographic revision diff...
            </p>
          </div>
        )}

        {/* Error state */}
        {isError && (
          <div className="p-4 rounded-btn border border-slate-600 bg-slate-900/30 text-xs text-light-text-primary dark:text-dark-text-primary">
            Failed to compute diff: {error?.message || 'Select two different versions to compare'}
          </div>
        )}

        {/* Diff Result */}
        {!isLoading && comparison && (
          <div className="space-y-4 text-xs">
            {/* Meta delta header */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Title Delta */}
              <div className="p-3 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
                <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
                  Title Status
                </span>
                <div className="mt-1 flex items-center gap-2">
                  {comparison.titleChanged ? (
                    <Badge variant="accent">TITLE MODIFIED</Badge>
                  ) : (
                    <Badge variant="neutral">UNCHANGED</Badge>
                  )}
                  <span className="font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
                    {comparison.fromVersion?.title} <ArrowRight className="inline w-3 h-3 mx-1 text-light-text-muted" /> {comparison.toVersion?.title}
                  </span>
                </div>
              </div>

              {/* Status Delta */}
              <div className="p-3 rounded-btn border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1">
                <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
                  Lifecycle Status
                </span>
                <div className="mt-1 flex items-center gap-2">
                  {comparison.statusChanged ? (
                    <Badge variant="accent">STATUS MODIFIED</Badge>
                  ) : (
                    <Badge variant="neutral">UNCHANGED</Badge>
                  )}
                  <span className="font-mono text-light-text-secondary dark:text-dark-text-secondary">
                    {comparison.fromVersion?.status} <ArrowRight className="inline w-3 h-3 mx-1 text-light-text-muted" /> {comparison.toVersion?.status}
                  </span>
                </div>
              </div>
            </div>

            {/* Content Text Delta */}
            <div>
              <div className="flex items-center justify-between pb-1.5">
                <h4 className="font-semibold text-light-text-primary dark:text-dark-text-primary">
                  Content Delta
                </h4>
                <span className="font-mono text-[11px] text-light-text-muted dark:text-dark-text-muted">
                  Diff lines: {comparison.contentDiff?.length || 0}
                </span>
              </div>

              <div className="max-h-96 overflow-y-auto rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 font-mono text-[11px]">
                {comparison.contentDiff && comparison.contentDiff.length > 0 ? (
                  <div className="divide-y divide-light-border/40 dark:divide-dark-border/40">
                    {comparison.contentDiff.map((part, index) => {
                      const isAdded = part.added;
                      const isRemoved = part.removed;

                      return (
                        <div
                          key={index}
                          className={`px-3 py-1.5 flex items-start gap-2 whitespace-pre-wrap break-all ${
                            isAdded
                              ? 'bg-brand-accent/15 text-light-text-primary dark:text-white border-l-2 border-brand-accent font-semibold'
                              : isRemoved
                              ? 'bg-light-surface-3/80 dark:bg-dark-surface-3/80 text-light-text-muted dark:text-dark-text-muted line-through border-l-2 border-light-text-muted'
                              : 'text-light-text-secondary dark:text-dark-text-secondary opacity-80'
                          }`}
                        >
                          <span className="w-4 select-none shrink-0 font-bold opacity-60">
                            {isAdded ? '+' : isRemoved ? '-' : ' '}
                          </span>
                          <span className="flex-1">{part.value}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-6 text-center text-light-text-muted dark:text-dark-text-muted font-sans">
                    No content differences detected between v{v1} and v{v2}.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 mt-6">
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </div>
    </Dialog>
  );
}
