import React, { createContext, useContext, useState, useCallback } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { cn } from '../utils/cn';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((toast) => {
    const id = Date.now().toString(36) + Math.random().toString(36).substring(2);
    const title = typeof toast === 'object' ? toast.title : undefined;
    const rawMessage = typeof toast === 'string' ? toast : (toast.message || toast.title || '');
    const rawType = typeof toast === 'object'
      ? (toast.type || (toast.variant === 'error' ? 'error' : toast.variant === 'success' ? 'success' : toast.variant === 'warning' ? 'warning' : 'info'))
      : 'info';

    const newToast = {
      id,
      title,
      message: rawMessage,
      type: rawType,
      duration: toast.duration || 4500,
    };

    setToasts((prev) => [...prev, newToast]);

    if (newToast.duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, newToast.duration);
    }
  }, [removeToast]);

  const addToast = showToast;

  return (
    <ToastContext.Provider value={{ showToast, addToast, removeToast }}>
      {children}
      {/* Toast Viewport (Accessible Live Region) */}
      <div 
        aria-live="polite" 
        aria-atomic="true" 
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              'pointer-events-auto flex items-start gap-3 p-3.5 rounded-card border shadow-dark-elevation-2 transition-all duration-200 animate-in fade-in slide-in-from-bottom-2',
              // Dark mode surfaces
              'dark:bg-dark-surface-2 dark:border-dark-border dark:text-dark-text-primary',
              // Light mode surfaces
              'bg-light-surface-1 border-light-border text-light-text-primary',
              // Accent borders depending on severity (all within neutral / electric blue palette)
              t.type === 'error' && 'dark:border-red-900/60 border-slate-400',
              t.type === 'success' && 'dark:border-brand-accent/50 border-brand-accent/50',
              t.type === 'info' && 'dark:border-dark-border border-light-border'
            )}
          >
            <div className="shrink-0 mt-0.5">
              {t.type === 'error' && <AlertCircle className="w-4 h-4 text-brand-neutral dark:text-brand-neutral" />}
              {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-brand-accent" />}
              {t.type === 'info' && <Info className="w-4 h-4 text-brand-accent" />}
              {t.type === 'warning' && <AlertCircle className="w-4 h-4 text-brand-neutral" />}
            </div>
            <div className="flex-1 text-xs leading-relaxed">
              {t.title && (
                <div className="font-semibold text-light-text-primary dark:text-dark-text-primary mb-0.5">
                  {t.title}
                </div>
              )}
              <div className={t.title ? "text-light-text-secondary dark:text-dark-text-secondary" : "font-medium"}>
                {t.message}
              </div>
            </div>
            <button
              onClick={() => removeToast(t.id)}
              aria-label="Close notification"
              className="shrink-0 p-1 rounded-btn hover:bg-dark-surface-3/50 dark:hover:bg-dark-surface-3 transition-colors text-dark-text-muted hover:text-dark-text-primary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
