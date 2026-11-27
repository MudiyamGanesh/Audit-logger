import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';

export function Dialog({
  isOpen,
  onClose,
  children,
  title,
  description,
  maxWidth = 'max-w-lg', // 'max-w-md' | 'max-w-lg' | 'max-w-2xl' | 'max-w-4xl'
  className,
}) {
  const dialogRef = useRef(null);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? 'dialog-title' : undefined}
      aria-describedby={description ? 'dialog-desc' : undefined}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-brand-midnight/70 dark:bg-black/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Surface */}
      <div
        ref={dialogRef}
        className={cn(
          'relative w-full rounded-dialog border shadow-dark-elevation-2 z-10 transition-all my-auto',
          // Light mode
          'bg-light-surface-1 border-light-border text-light-text-primary',
          // Dark mode
          'dark:bg-dark-surface-2 dark:border-dark-border dark:text-dark-text-primary',
          maxWidth,
          className
        )}
      >
        {/* Header */}
        {(title || onClose) && (
          <div className="p-4 sm:p-5 border-b border-light-border dark:border-dark-border flex items-start justify-between gap-4">
            <div>
              {title && (
                <h2
                  id="dialog-title"
                  className="text-base sm:text-lg font-semibold text-light-text-primary dark:text-dark-text-primary"
                >
                  {title}
                </h2>
              )}
              {description && (
                <p id="dialog-desc" className="text-xs text-light-text-muted dark:text-dark-text-muted mt-0.5">
                  {description}
                </p>
              )}
            </div>
            {onClose && (
              <button
                onClick={onClose}
                aria-label="Close dialog"
                className="p-1 rounded-btn text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-3 transition-colors focus-ring"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Content */}
        <div className="p-4 sm:p-6 max-h-[75vh] overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

export function DialogFooter({ children, className }) {
  return (
    <div
      className={cn(
        'p-4 sm:p-5 border-t border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-1/40 flex items-center justify-end gap-3 rounded-b-dialog',
        className
      )}
    >
      {children}
    </div>
  );
}
