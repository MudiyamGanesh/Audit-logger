import React from 'react';
import { NavLink } from 'react-router-dom';
import { X, Shield, ShieldAlert, LayoutDashboard, FileText, History, Users, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useDemo } from '../features/demo/DemoContext';
import { cn } from '../utils/cn';

function AgentNavIcon({ className }) {
  return (
    <img
      src="/agent-logo.png"
      alt="AI Agent"
      className={cn('w-5 h-5 object-contain shrink-0', className)}
    />
  );
}

export function MobileNavigation({ isOpen, onClose }) {
  const { role, user, logout } = useAuth();
  const { basePath } = useDemo();

  const navItems = [
    {
      label: 'Dashboard',
      path: '/dashboard',
      icon: LayoutDashboard,
      visible: true,
    },
    {
      label: 'AI Agent',
      path: '/agent',
      icon: AgentNavIcon,
      visible: true,
    },
    {
      label: 'Documents',
      path: '/documents',
      icon: FileText,
      visible: true,
    },
    {
      label: 'Audit Logs',
      path: '/audit-logs',
      icon: History,
      visible: role === 'AUDITOR' || role === 'ADMIN',
    },
    {
      label: 'Incidents & AI',
      path: '/incidents',
      icon: ShieldAlert,
      visible: role === 'AUDITOR' || role === 'ADMIN',
    },
    {
      label: 'User Administration',
      path: '/admin/users',
      icon: Users,
      visible: role === 'ADMIN',
    },
  ];

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 md:hidden flex" role="dialog" aria-modal="true">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-brand-midnight/70 dark:bg-black/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Surface */}
      <div className="relative w-4/5 max-w-xs flex-1 flex flex-col bg-light-surface-1 dark:bg-dark-surface-1 border-r border-light-border dark:border-dark-border shadow-dark-elevation-2 animate-in slide-in-from-left duration-200">
        {/* Drawer Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-light-border dark:border-dark-border">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Audit Logger Logo"
              className="w-9 h-9 object-contain shrink-0"
            />
            <span className="text-sm font-bold tracking-tight text-light-text-primary dark:text-dark-text-primary">
              Audit Logger
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close menu"
            className="p-2 -mr-2 rounded-btn text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Card */}
        <div className="p-4 border-b border-light-border dark:border-dark-border bg-light-surface-2/40 dark:bg-dark-surface-2/40">
          <p className="text-[10px] font-mono uppercase text-light-text-muted dark:text-dark-text-muted">Active Operator</p>
          <p className="text-xs font-semibold text-light-text-primary dark:text-dark-text-primary truncate mt-0.5">
            {user?.email || 'operator@local'}
          </p>
          <div className="mt-1.5 inline-block">
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-badge bg-dark-accent-subtle text-brand-accent border border-brand-accent/30 font-semibold uppercase">
              {role || 'USER'}
            </span>
          </div>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 py-4 px-3 space-y-1.5 overflow-y-auto">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.path}
                  to={`${basePath}${item.path}`}
                  onClick={onClose}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3.5 py-3 rounded-btn text-sm font-medium transition-colors min-h-[44px]',
                      isActive
                        ? 'bg-dark-accent-subtle text-brand-accent font-semibold'
                        : 'text-light-text-secondary hover:text-light-text-primary dark:text-dark-text-secondary dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2'
                    )
                  }
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
        </nav>

        {/* Drawer Footer */}
        <div className="p-3 border-t border-light-border dark:border-dark-border pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          <button
            onClick={() => {
              onClose();
              logout();
            }}
            className="w-full flex items-center justify-center gap-2 p-3 rounded-btn text-xs font-medium border border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 min-h-[44px]"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
