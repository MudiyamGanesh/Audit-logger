import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { MobileNavigation } from './MobileNavigation';
import { cn } from '../utils/cn';

export function AppLayout() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();

  // Resolve breadcrumbs from pathname
  const generateBreadcrumbs = () => {
    const parts = location.pathname.split('/').filter(Boolean);
    const crumbs = [];

    if (parts.length === 0 || parts[0] === 'dashboard') {
      crumbs.push({ label: 'Dashboard', path: '/dashboard' });
    } else if (parts[0] === 'documents') {
      crumbs.push({ label: 'Documents', path: '/documents' });
      if (parts.length > 1) {
        crumbs.push({ label: 'Details', path: location.pathname });
      }
    } else if (parts[0] === 'audit-logs') {
      crumbs.push({ label: 'Audit Logs', path: '/audit-logs' });
    } else if (parts[0] === 'admin') {
      crumbs.push({ label: 'Administration', path: '/admin/users' });
      if (parts[1] === 'users') {
        crumbs.push({ label: 'Users', path: '/admin/users' });
      }
    } else {
      crumbs.push({ label: parts[0].charAt(0).toUpperCase() + parts[0].slice(1), path: location.pathname });
    }

    return crumbs;
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-light-surface-2 dark:bg-dark-surface-1 text-light-text-primary dark:text-dark-text-primary">
      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Mobile Navigation Drawer */}
      <MobileNavigation
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Topbar
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          breadcrumbs={generateBreadcrumbs()}
        />

        <main
          className={cn(
            "flex-1 overflow-x-hidden min-h-0",
            location.pathname.startsWith('/agent') || location.pathname.startsWith('/incidents')
              ? "overflow-hidden flex flex-col p-3 sm:p-4 lg:p-6"
              : location.pathname.startsWith('/dashboard') || location.pathname === '/'
              ? "overflow-y-auto lg:overflow-hidden flex flex-col p-3 sm:p-4 lg:p-6"
              : "overflow-y-auto p-3 sm:p-4 lg:p-6"
          )}
        >
          <div
            className={cn(
              "max-w-7xl mx-auto w-full",
              (location.pathname.startsWith('/agent') || location.pathname.startsWith('/incidents')) && "flex-1 min-h-0 flex flex-col h-full",
              (location.pathname.startsWith('/dashboard') || location.pathname === '/') && "flex-1 min-h-0 flex flex-col lg:h-full"
            )}
          >
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
