import React from 'react';
import { FileQuestion } from 'lucide-react';
import { cn } from '../../utils/cn';

export function EmptyState({
  icon: Icon = FileQuestion,
  title = 'No records found',
  description = 'There are no items matching the current view or filter criteria.',
  action,
  className,
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 sm:p-12 text-center rounded-card border border-dashed',
        'border-light-border dark:border-dark-border bg-light-surface-1/50 dark:bg-dark-surface-2/30',
        className
      )}
    >
      <div className="p-3 rounded-card bg-light-surface-2 dark:bg-dark-surface-3 text-light-text-muted dark:text-dark-text-muted mb-3.5">
        <Icon className="w-6 h-6" />
      </div>
      <h4 className="text-sm sm:text-base font-semibold text-light-text-primary dark:text-dark-text-primary mb-1">
        {title}
      </h4>
      <p className="text-xs text-light-text-muted dark:text-dark-text-muted max-w-sm mb-4 leading-relaxed">
        {description}
      </p>
      {action && <div>{action}</div>}
    </div>
  );
}
