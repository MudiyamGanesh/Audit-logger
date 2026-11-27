import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  ArrowRight,
  Shield,
  ShieldAlert,
  FileText,
  Clock,
  Sparkles,
  Inbox,
  AlertTriangle
} from 'lucide-react';
import { useNotifications } from '../../../context/NotificationContext';
import { useAuth } from '../../../context/AuthContext';
import { cn } from '../../../utils/cn';

export function NotificationDropdown() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const { role } = useAuth();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const dropdownRef = useRef(null);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const displayedNotifications = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    return true;
  });

  const getCategoryIcon = (category) => {
    switch (category) {
      case 'Security':
      case 'Incident':
        return ShieldAlert;
      case 'Compliance':
      case 'Audit':
      case 'Forensics':
        return Shield;
      case 'Documents':
      case 'Lifecycle':
        return FileText;
      default:
        return Clock;
    }
  };

  const handleActionClick = (notif) => {
    markAsRead(notif.id);
    setIsOpen(false);
    if (notif.actionPath) {
      navigate(notif.actionPath);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Trigger Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={`Notifications (${unreadCount} unread)`}
        title="Role-based notifications"
        className={cn(
          'relative p-2 rounded-btn transition-colors focus-ring',
          isOpen
            ? 'bg-light-surface-2 dark:bg-dark-surface-2 text-brand-accent'
            : 'text-light-text-secondary hover:text-light-text-primary dark:text-dark-text-secondary dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2'
        )}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-4 h-4 px-1 rounded-badge text-[9px] font-mono font-bold bg-brand-accent text-white shadow-sm ring-1 ring-light-surface-1 dark:ring-dark-surface-1">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-card border shadow-dark-elevation-2 z-50 bg-light-surface-1 dark:bg-dark-surface-2 border-light-border dark:border-dark-border overflow-hidden animate-in fade-in slide-in-from-top-1 text-xs">
          {/* Header */}
          <div className="p-3 border-b border-light-border dark:border-dark-border flex items-center justify-between bg-light-surface-2/40 dark:bg-dark-surface-3/30">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-light-text-primary dark:text-dark-text-primary text-sm">
                Notifications
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-badge bg-dark-accent-subtle text-brand-accent border border-brand-accent/30 font-medium">
                {role || 'USER'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  className="flex items-center gap-1 text-[11px] font-mono text-brand-accent hover:underline py-0.5"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex items-center gap-1 px-3 py-1.5 border-b border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-2 text-[11px]">
            <button
              onClick={() => setFilter('all')}
              className={cn(
                'px-2.5 py-1 rounded-btn font-medium transition-colors',
                filter === 'all'
                  ? 'bg-light-surface-3 dark:bg-dark-surface-3 text-light-text-primary dark:text-dark-text-primary font-semibold'
                  : 'text-light-text-muted dark:text-dark-text-muted hover:text-light-text-primary dark:hover:text-dark-text-primary'
              )}
            >
              All ({notifications.length})
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={cn(
                'px-2.5 py-1 rounded-btn font-medium transition-colors flex items-center gap-1.5',
                filter === 'unread'
                  ? 'bg-light-surface-3 dark:bg-dark-surface-3 text-brand-accent font-semibold'
                  : 'text-light-text-muted dark:text-dark-text-muted hover:text-light-text-primary dark:hover:text-dark-text-primary'
              )}
            >
              <span>Unread</span>
              {unreadCount > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-brand-accent" />
              )}
            </button>
          </div>

          {/* Notification List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-light-border/60 dark:divide-dark-border/60">
            {displayedNotifications.length === 0 ? (
              <div className="py-8 px-4 text-center space-y-2">
                <div className="w-9 h-9 rounded-btn bg-light-surface-2 dark:bg-dark-surface-3 flex items-center justify-center mx-auto text-light-text-muted dark:text-dark-text-muted">
                  <Inbox className="w-4 h-4" />
                </div>
                <p className="text-xs font-medium text-light-text-primary dark:text-dark-text-primary">
                  {filter === 'unread' ? 'No unread notifications' : 'No notifications'}
                </p>
                <p className="text-[11px] text-light-text-muted dark:text-dark-text-muted max-w-xs mx-auto">
                  Your {role} workspace has no pending alerts at this time.
                </p>
              </div>
            ) : (
              displayedNotifications.map((notif) => {
                const Icon = getCategoryIcon(notif.category);
                return (
                  <div
                    key={notif.id}
                    className={cn(
                      'p-3 transition-colors flex items-start gap-3 group',
                      notif.read
                        ? 'opacity-70 bg-light-surface-1 dark:bg-dark-surface-2 hover:opacity-100'
                        : 'bg-light-surface-2/30 dark:bg-dark-surface-3/20'
                    )}
                  >
                    {/* Category Icon */}
                    <div
                      className={cn(
                        'p-1.5 rounded-btn shrink-0 mt-0.5 border',
                        notif.severity === 'warning'
                          ? 'bg-light-surface-2 dark:bg-dark-surface-3 text-light-text-primary dark:text-dark-text-primary border-light-border dark:border-dark-border'
                          : 'bg-dark-accent-subtle text-brand-accent border-brand-accent/30'
                      )}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>

                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className="font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
                          {notif.title}
                        </span>
                        <span className="font-mono text-[10px] text-light-text-muted dark:text-dark-text-muted shrink-0">
                          {notif.time}
                        </span>
                      </div>

                      <p className="text-[11px] text-light-text-secondary dark:text-dark-text-secondary leading-relaxed mb-2">
                        {notif.description}
                      </p>

                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-badge bg-light-surface-2 dark:bg-dark-surface-3 text-light-text-muted dark:text-dark-text-muted">
                          {notif.category}
                        </span>

                        <div className="flex items-center gap-2">
                          {!notif.read && (
                            <button
                              onClick={() => markAsRead(notif.id)}
                              className="text-[11px] text-light-text-muted hover:text-brand-accent p-0.5"
                              title="Mark as read"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {notif.actionPath && (
                            <button
                              onClick={() => handleActionClick(notif)}
                              className="inline-flex items-center gap-1 font-semibold text-[11px] text-brand-accent hover:underline"
                            >
                              <span>{notif.actionLabel || 'View'}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-2 border-t border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-3/30 text-[10px] font-mono text-light-text-muted dark:text-dark-text-muted flex items-center justify-between">
            <span>Role: {role}</span>
            <span>Live telemetry stream</span>
          </div>
        </div>
      )}
    </div>
  );
}
