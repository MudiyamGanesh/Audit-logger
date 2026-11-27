import React, { useState } from 'react';
import { Plus, Minus, Edit2, Code2, Columns, Eye, EyeOff } from 'lucide-react';
import { computeJsonDiff } from '../../../utils/diffHelper';
import { Button } from '../../../components/common/Button';

function formatVal(val) {
  if (val === undefined) return '<undefined>';
  if (val === null) return '<null>';
  if (typeof val === 'object') return JSON.stringify(val, null, 2);
  return String(val);
}

export function ChangeViewer({ oldData, newData }) {
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [viewMode, setViewMode] = useState('diff'); // 'diff' | 'raw'

  const allDiffs = computeJsonDiff(oldData, newData);
  const diffs = showUnchanged ? allDiffs : allDiffs.filter((d) => d.type !== 'UNCHANGED');

  const addedCount = allDiffs.filter((d) => d.type === 'ADDED').length;
  const modifiedCount = allDiffs.filter((d) => d.type === 'MODIFIED').length;
  const removedCount = allDiffs.filter((d) => d.type === 'REMOVED').length;

  if (!oldData && !newData) {
    return (
      <div className="p-4 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-2/30 text-center text-xs text-light-text-muted dark:text-dark-text-muted">
        No state payload associated with this audit event.
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      {/* Header controls & stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-light-border dark:border-dark-border">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-light-text-primary dark:text-dark-text-primary">
            State Delta:
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            +{addedCount} added
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-brand-accent/10 text-brand-accent border border-brand-accent/20">
            ~{modifiedCount} modified
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
            -{removedCount} removed
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowUnchanged(!showUnchanged)}
            className="h-7 text-xs px-2"
          >
            {showUnchanged ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Hide Unchanged</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Show All Fields</span>
              </>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setViewMode(viewMode === 'diff' ? 'raw' : 'diff')}
            className="h-7 text-xs px-2"
          >
            {viewMode === 'diff' ? (
              <>
                <Code2 className="w-3.5 h-3.5" />
                <span>Raw JSON</span>
              </>
            ) : (
              <>
                <Columns className="w-3.5 h-3.5" />
                <span>Field Diff</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Raw JSON Mode */}
      {viewMode === 'raw' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Previous State (old_data)
            </span>
            <pre className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 font-mono text-[10px] text-light-text-secondary dark:text-dark-text-secondary max-h-80 overflow-auto">
              {oldData ? JSON.stringify(oldData, null, 2) : 'null (New entity created)'}
            </pre>
          </div>
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase text-light-text-muted dark:text-dark-text-muted block">
              Mutated State (new_data)
            </span>
            <pre className="p-3 rounded-card border border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/40 font-mono text-[10px] text-light-text-secondary dark:text-dark-text-secondary max-h-80 overflow-auto">
              {newData ? JSON.stringify(newData, null, 2) : 'null (Entity removed)'}
            </pre>
          </div>
        </div>
      )}

      {/* Structured Diff Mode */}
      {viewMode === 'diff' && (
        <div className="space-y-2">
          {diffs.length === 0 ? (
            <div className="p-6 text-center text-light-text-muted dark:text-dark-text-muted italic border border-dashed border-light-border dark:border-dark-border rounded-card">
              No modifications detected between previous and mutated state.
            </div>
          ) : (
            diffs.map((diff) => {
              const isAdded = diff.type === 'ADDED';
              const isRemoved = diff.type === 'REMOVED';
              const isModified = diff.type === 'MODIFIED';
              const isUnchanged = diff.type === 'UNCHANGED';

              const badgeColors = isAdded
                ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                : isRemoved
                ? 'bg-rose-500/10 text-rose-500 border-rose-500/30'
                : isModified
                ? 'bg-brand-accent/10 text-brand-accent border-brand-accent/30'
                : 'bg-light-surface-2 dark:bg-dark-surface-2 text-light-text-muted border-light-border dark:border-dark-border';

              const Icon = isAdded ? Plus : isRemoved ? Minus : isModified ? Edit2 : Eye;

              return (
                <div
                  key={diff.key}
                  className={`p-3 rounded-card border transition-colors ${
                    isAdded
                      ? 'border-emerald-500/20 bg-emerald-500/[0.02]'
                      : isRemoved
                      ? 'border-rose-500/20 bg-rose-500/[0.02]'
                      : isModified
                      ? 'border-brand-accent/20 bg-brand-accent/[0.02]'
                      : 'border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-mono font-bold text-light-text-primary dark:text-dark-text-primary text-xs">
                      {diff.key}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${badgeColors}`}
                    >
                      <Icon className="w-2.5 h-2.5" />
                      <span>{diff.type}</span>
                    </span>
                  </div>

                  {/* Value comparison */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-[11px]">
                    {/* Before */}
                    <div className="p-2 rounded bg-light-surface-2/70 dark:bg-dark-surface-2/60 border border-light-border/60 dark:border-dark-border/60 overflow-x-auto">
                      <span className="text-[9px] uppercase font-bold text-light-text-muted dark:text-dark-text-muted block mb-0.5">
                        Before
                      </span>
                      <pre className={`whitespace-pre-wrap ${isRemoved ? 'line-through text-rose-400' : 'text-light-text-secondary dark:text-dark-text-secondary'}`}>
                        {formatVal(diff.oldValue)}
                      </pre>
                    </div>

                    {/* After */}
                    <div className="p-2 rounded bg-light-surface-2/70 dark:bg-dark-surface-2/60 border border-light-border/60 dark:border-dark-border/60 overflow-x-auto">
                      <span className="text-[9px] uppercase font-bold text-light-text-muted dark:text-dark-text-muted block mb-0.5">
                        After
                      </span>
                      <pre className={`whitespace-pre-wrap ${isAdded ? 'text-emerald-400 font-bold' : isModified ? 'text-brand-accent font-semibold' : 'text-light-text-secondary dark:text-dark-text-secondary'}`}>
                        {formatVal(diff.newValue)}
                      </pre>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
