import React from 'react';
import { ExternalLink } from 'lucide-react';
import { cn } from '../../../utils/cn';

/**
 * Kokonut UI inspired inline citation badge
 * Connects factual assertions to real source identifiers
 */
export function InlineCitation({ sourceId, label, onClick, className }) {
  if (!sourceId && !label) return null;

  const displayLabel = label || `src:${String(sourceId).substring(0, 6)}`;

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-0.5 px-1.5 py-0.5 mx-0.5 rounded-badge text-[10px] font-mono font-medium',
        'bg-light-surface-2 dark:bg-dark-surface-2 text-brand-accent hover:bg-brand-accent/10',
        'border border-light-border dark:border-dark-border hover:border-brand-accent/40 transition-colors',
        className
      )}
      title={`Inspect source reference: ${sourceId || label}`}
    >
      <span>[{displayLabel}]</span>
      {onClick && <ExternalLink className="w-2.5 h-2.5 opacity-60" />}
    </button>
  );
}
