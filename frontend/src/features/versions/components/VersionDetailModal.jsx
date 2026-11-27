import React from 'react';
import { Eye, Calendar, User, FileText, GitCommit, Copy, Check } from 'lucide-react';
import { Dialog, DialogFooter } from '../../../components/common/Dialog';
import { Button } from '../../../components/common/Button';
import { StatusBadge } from '../../../components/common/Badge';
import { formatTimestamp } from '../../../utils/diffHelper';
import { truncateId } from '../../../utils/formatters';

export function VersionDetailModal({
  isOpen,
  onClose,
  version,
}) {
  const [copied, setCopied] = React.useState(false);

  if (!version) return null;

  const handleCopyContent = () => {
    if (version.content) {
      navigator.clipboard.writeText(version.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={`Revision Snapshot: v${version.version_number}`}
      description={`Captured on ${formatTimestamp(version.created_at)}`}
      size="lg"
    >
      <div className="space-y-5 text-xs">
        {/* Version Metadata Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40">
          <div>
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Version
            </span>
            <span className="font-mono font-bold text-light-text-primary dark:text-dark-text-primary mt-0.5 block">
              v{version.version_number}
            </span>
          </div>

          <div>
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Status at Snapshot
            </span>
            <div className="mt-0.5">
              <StatusBadge status={version.status} />
            </div>
          </div>

          <div>
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Author
            </span>
            <span className="font-mono text-light-text-secondary dark:text-dark-text-secondary mt-0.5 block truncate">
              {truncateId(version.author_id || 'System')}
            </span>
          </div>

          <div>
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Timestamp
            </span>
            <span className="font-mono text-light-text-secondary dark:text-dark-text-secondary mt-0.5 block truncate">
              {formatTimestamp(version.created_at)}
            </span>
          </div>
        </div>

        {/* Change Summary */}
        <div>
          <label className="font-semibold text-light-text-primary dark:text-dark-text-primary block mb-1">
            Change Summary
          </label>
          <div className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 italic text-light-text-secondary dark:text-dark-text-secondary">
            &ldquo;{version.change_summary || 'No change summary recorded for this version.'}&rdquo;
          </div>
        </div>

        {/* Title */}
        <div>
          <label className="font-semibold text-light-text-primary dark:text-dark-text-primary block mb-1">
            Document Title in this Revision
          </label>
          <div className="p-2.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 font-medium text-light-text-primary dark:text-dark-text-primary">
            {version.title}
          </div>
        </div>

        {/* Content Body */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="font-semibold text-light-text-primary dark:text-dark-text-primary">
              Content Snapshot
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopyContent}
              className="h-6 text-[11px] px-2"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span className="text-emerald-500">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Body</span>
                </>
              )}
            </Button>
          </div>
          <div className="p-3.5 rounded-card border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 max-h-72 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-light-text-primary dark:text-dark-text-primary leading-relaxed">
            {version.content || '(Empty document body)'}
          </div>
        </div>

        {/* Metadata JSON if present */}
        {version.metadata && Object.keys(version.metadata).length > 0 && (
          <div>
            <label className="font-semibold text-light-text-primary dark:text-dark-text-primary block mb-1">
              Version Metadata
            </label>
            <pre className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2 dark:bg-dark-surface-2 font-mono text-[10px] text-light-text-secondary dark:text-dark-text-secondary overflow-x-auto">
              {JSON.stringify(version.metadata, null, 2)}
            </pre>
          </div>
        )}
      </div>

      <DialogFooter className="mt-5">
        <Button variant="outline" size="sm" onClick={onClose}>
          Close Snapshot
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
