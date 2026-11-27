import React, { forwardRef } from 'react';
import { cn } from '../../utils/cn';

export const Input = forwardRef(function Input(
  {
    label,
    error,
    helperText,
    id,
    type = 'text',
    className,
    containerClassName,
    disabled = false,
    required = false,
    leftElement,
    rightElement,
    ...props
  },
  ref
) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={cn('flex flex-col gap-1.5 w-full', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary flex items-center justify-between"
        >
          <span>
            {label}
            {required && <span className="text-brand-accent ml-1" aria-hidden="true">*</span>}
          </span>
        </label>
      )}

      <div className="relative flex items-center w-full">
        {leftElement && (
          <div className="absolute left-3 flex items-center pointer-events-none text-light-text-muted dark:text-dark-text-muted">
            {leftElement}
          </div>
        )}
        <input
          ref={ref}
          id={inputId}
          type={type}
          disabled={disabled}
          required={required}
          className={cn(
            'w-full text-xs sm:text-sm rounded-btn px-3 py-2 transition-all duration-150 focus-ring',
            // Light theme
            'bg-light-surface-1 border border-light-border text-light-text-primary placeholder:text-light-text-muted',
            // Dark theme
            'dark:bg-dark-surface-2 dark:border-dark-border dark:text-dark-text-primary dark:placeholder:text-dark-text-muted',
            // States
            disabled && 'opacity-60 cursor-not-allowed bg-light-surface-3/50 dark:bg-dark-surface-1',
            error && 'border-slate-500 dark:border-slate-500 focus-visible:ring-slate-400',
            leftElement && 'pl-9',
            rightElement && 'pr-10',
            className
          )}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-3 flex items-center pointer-events-auto">
            {rightElement}
          </div>
        )}
      </div>

      {error ? (
        <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

export const Textarea = forwardRef(function Textarea(
  {
    label,
    error,
    helperText,
    id,
    rows = 4,
    className,
    containerClassName,
    disabled = false,
    required = false,
    ...props
  },
  ref
) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={cn('flex flex-col gap-1.5 w-full', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary flex items-center justify-between"
        >
          <span>
            {label}
            {required && <span className="text-brand-accent ml-1" aria-hidden="true">*</span>}
          </span>
        </label>
      )}

      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        disabled={disabled}
        required={required}
        className={cn(
          'w-full text-xs sm:text-sm rounded-btn px-3 py-2 transition-all duration-150 focus-ring',
          // Light theme
          'bg-light-surface-1 border border-light-border text-light-text-primary placeholder:text-light-text-muted',
          // Dark theme
          'dark:bg-dark-surface-2 dark:border-dark-border dark:text-dark-text-primary dark:placeholder:text-dark-text-muted',
          // States
          disabled && 'opacity-60 cursor-not-allowed bg-light-surface-3/50 dark:bg-dark-surface-1',
          error && 'border-slate-500 dark:border-slate-500 focus-visible:ring-slate-400',
          className
        )}
        {...props}
      />

      {error ? (
        <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});

export const Select = forwardRef(function Select(
  {
    label,
    error,
    helperText,
    id,
    children,
    className,
    containerClassName,
    disabled = false,
    required = false,
    ...props
  },
  ref
) {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={cn('flex flex-col gap-1.5 w-full', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-medium text-light-text-secondary dark:text-dark-text-secondary flex items-center justify-between"
        >
          <span>
            {label}
            {required && <span className="text-brand-accent ml-1" aria-hidden="true">*</span>}
          </span>
        </label>
      )}

      <select
        ref={ref}
        id={inputId}
        disabled={disabled}
        required={required}
        className={cn(
          'w-full text-xs sm:text-sm rounded-btn px-3 py-2 transition-all duration-150 focus-ring',
          // Light theme
          'bg-light-surface-1 border border-light-border text-light-text-primary',
          // Dark theme
          'dark:bg-dark-surface-2 dark:border-dark-border dark:text-dark-text-primary',
          // States
          disabled && 'opacity-60 cursor-not-allowed bg-light-surface-3/50 dark:bg-dark-surface-1',
          error && 'border-slate-500 dark:border-slate-500 focus-visible:ring-slate-400',
          className
        )}
        {...props}
      >
        {children}
      </select>

      {error ? (
        <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted mt-0.5">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
