import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  ShieldAlert,
  LayoutDashboard,
  FileText,
  History,
  Users,
  PanelLeftClose
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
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

export function Sidebar({ className }) {
  const { user, role } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('audit_logger_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('audit_logger_sidebar_collapsed', String(isCollapsed));
    } catch {}
  }, [isCollapsed]);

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
      label: 'User Admin',
      path: '/admin/users',
      icon: Users,
      visible: role === 'ADMIN',
    },
  ];

  return (
    <aside
      className={cn(
        'hidden md:flex flex-col border-r shrink-0 z-20 h-screen select-none transition-all duration-200 ease-in-out',
        isCollapsed ? 'w-16' : 'w-60',
        // Dark theme surfaces
        'dark:bg-dark-surface-1 dark:border-dark-border',
        // Light theme surfaces
        'bg-light-surface-1 border-light-border',
        className
      )}
    >
      {/* Brand Header */}
      <div
        className={cn(
          'h-16 flex items-center border-b border-light-border dark:border-dark-border shrink-0 transition-all duration-200',
          isCollapsed ? 'justify-center px-0' : 'justify-between px-4'
        )}
      >
        {isCollapsed ? (
          // Minimized view: Click logo to expand sidebar
          <button
            type="button"
            onClick={() => setIsCollapsed(false)}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="p-1 rounded-btn hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors focus-ring"
          >
            <img
              src="/logo.png"
              alt="Audit Logger Logo"
              className="w-9 h-9 object-contain cursor-pointer"
            />
          </button>
        ) : (
          // Expanded view: Logo + Title + Close Button
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setIsCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="focus-ring rounded-btn"
              >
                <img
                  src="/logo.png"
                  alt="Audit Logger Logo"
                  className="w-9 h-9 object-contain shrink-0 cursor-pointer"
                />
              </button>
              <span className="text-sm font-semibold tracking-tight text-light-text-primary dark:text-dark-text-primary truncate">
                Audit Logger
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsCollapsed(true);
              }}
              title="Close sidebar"
              aria-label="Close sidebar"
              className="p-1.5 rounded-btn text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors focus-ring shrink-0"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Navigation Links: Icons always remain visible; text labels hide when collapsed */}
      <nav
        className={cn(
          'flex-1 py-4 space-y-1 overflow-y-auto overflow-x-hidden',
          isCollapsed ? 'px-2' : 'px-3'
        )}
      >
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    'flex items-center rounded-btn text-xs font-medium transition-colors focus-ring h-10',
                    isCollapsed ? 'justify-center px-0 w-10 mx-auto' : 'px-3 gap-3 w-full',
                    isActive
                      ? cn(
                          'bg-dark-accent-subtle text-brand-accent font-semibold border border-brand-accent/30 shadow-sm',
                          'dark:bg-dark-accent-subtle dark:text-brand-accent'
                        )
                      : cn(
                          'text-light-text-secondary hover:text-light-text-primary hover:bg-light-surface-2',
                          'dark:text-dark-text-secondary dark:hover:text-dark-text-primary dark:hover:bg-dark-surface-2'
                        )
                  )
                }
              >
                <Icon className={cn('shrink-0', item.path === '/agent' ? 'w-5 h-5' : 'w-4 h-4')} />
                {!isCollapsed && (
                  <span className="truncate min-w-0">{item.label}</span>
                )}
              </NavLink>
            );
          })}
      </nav>

      {/* User Profile Footer */}
      <div className="border-t border-light-border dark:border-dark-border p-3 shrink-0">
        <div
          className={cn(
            'flex items-center gap-2.5 rounded-btn',
            isCollapsed ? 'justify-center p-0' : 'px-1 py-1'
          )}
          title={user?.displayName || user?.email || 'Operator'}
        >
          <div className="w-8 h-8 rounded-btn bg-dark-accent-subtle flex items-center justify-center text-brand-accent font-mono text-xs font-bold border border-brand-accent/30 shadow-sm shrink-0">
            {(user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase()}
          </div>
          {!isCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-light-text-primary dark:text-dark-text-primary leading-tight">
                {user?.displayName || user?.email?.split('@')[0] || 'Operator'}
              </p>
              <p className="truncate text-[10px] text-light-text-muted dark:text-dark-text-muted font-mono leading-tight mt-0.5">
                {role || 'USER'}
              </p>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
