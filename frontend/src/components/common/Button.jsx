import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/cn';

export const Button = forwardRef(function Button(
  {
    children,
    className,
    variant = 'primary', // 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
    size = 'md', // 'sm' | 'md' | 'lg'
    isLoading = false,
    disabled = false,
    type = 'button',
    ...props
  },
  ref
) {
  const baseStyles = 'inline-flex items-center justify-center font-medium rounded-btn transition-all duration-150 focus-ring disabled:opacity-50 disabled:cursor-not-allowed select-none';

  const sizeStyles = {
    sm: 'text-xs px-2.5 py-1.5 gap-1.5',
    md: 'text-xs sm:text-sm px-3.5 py-2 gap-2',
    lg: 'text-sm px-4.5 py-2.5 gap-2.5',
  };

  const variantStyles = {
    primary: cn(
      'bg-brand-accent text-white hover:bg-dark-accent-hover active:bg-brand-accent shadow-sm',
      'dark:bg-brand-accent dark:hover:bg-dark-accent-hover'
    ),
    secondary: cn(
      'bg-light-surface-2 text-light-text-primary hover:bg-light-surface-3 active:bg-light-surface-2 border border-light-border',
      'dark:bg-dark-surface-2 dark:text-dark-text-primary dark:hover:bg-dark-surface-3 dark:border-dark-border'
    ),
    outline: cn(
      'bg-transparent text-light-text-primary border border-light-border hover:bg-light-surface-2/60',
      'dark:text-dark-text-primary dark:border-dark-border dark:hover:bg-dark-surface-2/60'
    ),
    ghost: cn(
      'bg-transparent text-light-text-secondary hover:text-light-text-primary hover:bg-light-surface-2',
      'dark:text-dark-text-secondary dark:hover:text-dark-text-primary dark:hover:bg-dark-surface-3/50'
    ),
    danger: cn(
      'bg-slate-800 text-white hover:bg-slate-900 border border-slate-700',
      'dark:bg-dark-surface-3 dark:hover:bg-slate-800 dark:border-dark-border dark:text-brand-neutral'
    ),
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
      {...props}
    >
      {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  );
});
