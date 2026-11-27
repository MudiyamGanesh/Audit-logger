import React from 'react';
import { cn } from '../../utils/cn';

export function Badge({
  children,
  variant = 'neutral', // 'neutral' | 'accent' | 'muted' | 'outline' | 'working-paper'
  size = 'md', // 'sm' | 'md'
  className,
  icon: Icon,
  ...props
}) {
  const baseStyles = 'inline-flex items-center font-medium rounded-badge transition-colors tracking-wide select-none';

  const sizeStyles = {
    sm: 'text-[10px] px-1.5 py-0.5 gap-1',
    md: 'text-[11px] px-2 py-0.5 gap-1.5',
  };

  const variantStyles = {
    neutral: cn(
      'bg-light-surface-2 text-light-text-secondary border border-light-border',
      'dark:bg-dark-surface-2 dark:text-dark-text-secondary dark:border-dark-border'
    ),
    accent: cn(
      'bg-dark-accent-subtle text-brand-accent border border-brand-accent/30',
      'dark:bg-dark-accent-subtle dark:text-brand-accent dark:border-brand-accent/30'
    ),
    muted: cn(
      'bg-light-surface-3/60 text-light-text-muted border border-light-border/60',
      'dark:bg-dark-surface-1 dark:text-dark-text-muted dark:border-dark-border/40'
    ),
    outline: cn(
      'bg-transparent text-light-text-secondary border border-light-border',
      'dark:text-dark-text-secondary dark:border-dark-border'
    ),
    'working-paper': cn(
      'bg-brand-midnight text-brand-neutral border border-brand-accent/40 font-mono text-[10px]',
      'dark:bg-dark-surface-3 dark:text-dark-text-primary dark:border-brand-accent/50'
    ),
  };

  return (
    <span
      className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
      {...props}
    >
      {Icon && <Icon className="w-3 h-3 shrink-0" />}
      {children}
    </span>
  );
}

/**
 * Convenience component to render standardized document/user lifecycle badges
 */
export function StatusBadge({ status, className }) {
  const norm = (status || '').toUpperCase();

  switch (norm) {
    case 'ACTIVE':
      return <Badge size="sm" variant="accent" className={className}>ACTIVE</Badge>;
    case 'INVITED':
      return <Badge size="sm" variant="neutral" className={className}>INVITED</Badge>;
    case 'SUSPENDED':
      return <Badge size="sm" variant="muted" className={className}>SUSPENDED</Badge>;
    case 'DEACTIVATED':
      return <Badge size="sm" variant="muted" className={className}>DEACTIVATED</Badge>;
    case 'PUBLISHED':
      return <Badge size="sm" variant="accent" className={className}>PUBLISHED</Badge>;
    case 'IN_REVIEW':
      return <Badge size="sm" variant="neutral" className={className}>IN REVIEW</Badge>;
    case 'DRAFT':
      return <Badge size="sm" variant="outline" className={className}>DRAFT</Badge>;
    case 'ARCHIVED':
      return <Badge size="sm" variant="muted" className={className}>ARCHIVED</Badge>;
    case 'SOFT_DELETE':
    case 'SOFT_DELETED':
      return <Badge size="sm" variant="muted" className={className}>SOFT DELETE</Badge>;
    case 'DELETE':
    case 'PURGE':
      return <Badge size="sm" variant="muted" className={className}>DELETE</Badge>;
    case 'CREATE':
    case 'RESTORE':
      return <Badge size="sm" variant="accent" className={className}>{norm}</Badge>;
    case 'UPDATE':
    case 'REVERT':
      return <Badge size="sm" variant="neutral" className={className}>{norm}</Badge>;
    case 'ATTACHMENT_UPLOAD':
      return <Badge size="sm" variant="accent" className={className}>ATTACHMENT UPLOAD</Badge>;
    case 'ATTACHMENT_DELETE':
      return <Badge size="sm" variant="muted" className={className}>ATTACHMENT DELETE</Badge>;
    case 'ROLE_CHANGE':
      return <Badge size="sm" variant="neutral" className={className}>ROLE CHANGE</Badge>;
    case 'REACTIVATE':
      return <Badge size="sm" variant="accent" className={className}>REACTIVATE</Badge>;
    case 'ADMIN':
      return <Badge size="sm" variant="accent" className={className}>ADMIN</Badge>;
    case 'AUDITOR':
      return <Badge size="sm" variant="neutral" className={className}>AUDITOR</Badge>;
    case 'USER':
      return <Badge size="sm" variant="outline" className={className}>USER</Badge>;
    default:
      return <Badge size="sm" variant="neutral" className={className}>{status || '—'}</Badge>;
  }
}
