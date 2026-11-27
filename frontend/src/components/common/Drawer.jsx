import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';

/**
 * Slide-over Drawer Primitive
 * Follows Carbon / Midnight Navy enterprise visual design.
 * Features: Escape key close, backdrop blur, scroll locking, and accessible ARIA.
 */
export function Drawer({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md', // 'sm' | 'md' | 'lg' | 'xl'
  className,
}) {
  const drawerRef = useRef(null);

  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Lock background scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'drawer-title' : undefined}
      aria-describedby={description ? 'drawer-desc' : undefined}
      className="fixed inset-0 z-50 overflow-hidden"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-brand-midnight/70 dark:bg-black/80 backdrop-blur-sm transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel container */}
      <div className="fixed inset-y-0 right-0 flex max-w-full pl-10 pointer-events-none">
        <div
          ref={drawerRef}
          className={cn(
            'pointer-events-auto w-screen border-l shadow-2xl flex flex-col transition-all duration-300 ease-in-out',
            // Light mode
            'bg-light-surface-1 border-light-border text-light-text-primary',
            // Dark mode
            'dark:bg-dark-surface-1 dark:border-dark-border dark:text-dark-text-primary',
            sizeClasses[size] || sizeClasses.md,
            className
          )}
        >
          {/* Header */}
          <div className="p-4 sm:p-6 border-b border-light-border dark:border-dark-border flex items-start justify-between gap-4 shrink-0 bg-light-surface-1/90 dark:bg-dark-surface-1/90 backdrop-blur-sm sticky top-0 z-10">
            <div>
              {title && (
                <h2
                  id="drawer-title"
                  className="text-base sm:text-lg font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary"
                >
                  {title}
                </h2>
              )}
              {description && (
                <p id="drawer-desc" className="text-xs text-light-text-secondary dark:text-dark-text-secondary mt-0.5">
                  {description}
                </p>
              )}
            </div>
            <button
              onClick={onClose}
              aria-label="Close drawer"
              className="p-1.5 rounded-btn text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors focus-ring"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {children}
          </div>

          {/* Optional Footer */}
          {footer && (
            <div className="p-4 sm:p-5 border-t border-light-border dark:border-dark-border bg-light-surface-2/60 dark:bg-dark-surface-2/60 shrink-0">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
