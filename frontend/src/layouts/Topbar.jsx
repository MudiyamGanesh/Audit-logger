import React, { useState, useRef, useEffect } from 'react';
import { Menu, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppNavigate } from '../features/demo/DemoContext';
import { useTheme } from '../context/ThemeContext';
import { StatusBadge } from '../components/common/Badge';
import AvatarNotifications from '../components/ui/avatar-notifications';
import SwitchButton from '@/components/kokonutui/switch-button';
import { useNotifications } from '../context/NotificationContext';

export function Topbar({ onOpenMobileMenu, breadcrumbs = [] }) {
  const navigate = useAppNavigate();
  const { user, role, logout } = useAuth();
  const { theme, toggleTheme, setTheme } = useTheme();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNotificationClick = (item) => {
    if (item.id) {
      markAsRead(item.id);
    }
    if (item.actionPath) {
      navigate(item.actionPath);
    }
  };

  return (
    <header className="h-16 border-b shrink-0 flex items-center justify-between px-4 sm:px-6 bg-light-surface-1 dark:bg-dark-surface-1 border-light-border dark:border-dark-border z-10 transition-colors">
      {/* Left: Mobile Toggle & Breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="p-2 -ml-2 rounded-btn md:hidden text-light-text-secondary hover:text-light-text-primary dark:text-dark-text-secondary dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 focus-ring"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-medium">
          <span className="text-light-text-muted dark:text-dark-text-muted hidden sm:inline">
            Audit Logger
          </span>
          {breadcrumbs.map((b, idx) => (
            <React.Fragment key={idx}>
              <span className="text-light-text-muted dark:text-dark-text-muted">/</span>
              <span className={idx === breadcrumbs.length - 1 ? 'text-light-text-primary dark:text-dark-text-primary font-semibold' : 'text-light-text-muted dark:text-dark-text-muted'}>
                {b.label}
              </span>
            </React.Fragment>
          ))}
        </nav>
      </div>

      {/* Right: Notification Center & User Profile */}
      <div className="flex items-center gap-3">
        {/* Kokonut UI SwitchButton for Dark/Light Mode */}
        <SwitchButton
          theme={theme}
          onThemeChange={setTheme}
          size="sm"
          showLabel={false}
          className="border-0 dark:border-0 shadow-none bg-transparent dark:bg-transparent hover:bg-light-surface-2 dark:hover:bg-dark-surface-2"
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        />

        {/* Actual System Notifications in Unmodified UI */}
        <AvatarNotifications
          items={notifications}
          unreadCount={unreadCount}
          onClearAll={markAllAsRead}
          onItemClick={handleNotificationClick}
        />

        {/* User Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            aria-expanded={isDropdownOpen}
            aria-haspopup="true"
            className="flex items-center gap-2.5 p-1 rounded-btn hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors focus-ring"
          >
            <div className="w-8 h-8 rounded-btn bg-dark-accent-subtle flex items-center justify-center text-brand-accent font-mono text-xs font-bold border border-brand-accent/30 shadow-sm">
              {(user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase()}
            </div>
            <span className="hidden sm:inline font-bold text-xs text-light-text-primary dark:text-dark-text-primary max-w-[140px] truncate">
              {user?.displayName || user?.email?.split('@')[0] || 'Operator'}
            </span>
          </button>

          {isDropdownOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-card border shadow-dark-elevation-2 py-1.5 z-50 bg-light-surface-1 dark:bg-dark-surface-2 border-light-border dark:border-dark-border animate-in fade-in slide-in-from-top-1 text-xs">
              <div className="px-3.5 py-2.5 border-b border-light-border dark:border-dark-border space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-light-text-primary dark:text-dark-text-primary truncate">
                    {user?.displayName || user?.email?.split('@')[0] || 'Operator'}
                  </span>
                  {role && <StatusBadge status={role} />}
                </div>
                <p className="text-[11px] font-mono text-light-text-muted dark:text-dark-text-muted truncate">
                  {user?.email || 'operator@local'}
                </p>
              </div>

              {/* Logout action */}
              <div className="pt-1">
                <button
                  onClick={() => {
                    setIsDropdownOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-3 transition-colors text-left"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Log out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
