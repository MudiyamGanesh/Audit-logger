import React from 'react';
import { cn } from '../../utils/cn';

export function Card({ children, className, ...props }) {
  return (
    <div
      className={cn(
        'rounded-card border transition-all duration-150',
        // Light mode
        'bg-light-surface-1 border-light-border text-light-text-primary shadow-light-elevation-1',
        // Dark mode
        'dark:bg-dark-surface-2 dark:border-dark-border dark:text-dark-text-primary dark:shadow-dark-elevation-1',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className, ...props }) {
  return (
    <div
      className={cn(
        'p-4 sm:p-5 border-b border-light-border dark:border-dark-border flex items-center justify-between gap-4',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardTitle({ children, className, ...props }) {
  return (
    <h3
      className={cn(
        'text-sm sm:text-base font-semibold text-light-text-primary dark:text-dark-text-primary tracking-tight',
        className
      )}
      {...props}
    >
      {children}
    </h3>
  );
}

export function CardContent({ children, className, ...props }) {
  return (
    <div className={cn('p-4 sm:p-5', className)} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className, ...props }) {
  return (
    <div
      className={cn(
        'p-4 sm:p-5 border-t border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-1/40 flex items-center justify-end gap-3 rounded-b-card',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
