import React from 'react';
import { cn } from '../../utils/cn';

export function Skeleton({ className, ...props }) {
  return (
    <div
      className={cn(
        'animate-pulse rounded-btn bg-light-surface-3/70 dark:bg-dark-surface-3/60',
        className
      )}
      {...props}
    />
  );
}

export function TableSkeleton({ rows = 5, cols = 4, className }) {
  return (
    <div className={cn('w-full space-y-3', className)}>
      <div className="flex gap-4 p-3 bg-light-surface-2 dark:bg-dark-surface-3/40 rounded-t-card border-b border-light-border dark:border-dark-border">
        {Array.from({ length: cols }).map((_, i) => (
          <Skeleton key={i} className="h-4 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex gap-4 p-3 items-center border-b border-light-border/50 dark:border-dark-border/40">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton key={c} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}
