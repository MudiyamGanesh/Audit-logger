import React from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleGuard } from './RoleGuard';
import { AppLayout } from '../layouts/AppLayout';
import { DemoProvider } from '../features/demo/DemoContext';
import { DemoLayout } from '../features/demo/DemoLayout';

// Auth pages
import { LoginPage } from '../features/auth/pages/LoginPage';
import { SignInPage } from '../features/auth/pages/SignInPage';
import { AuthCallbackPage } from '../features/auth/pages/AuthCallbackPage';
import { AcceptInvitationPage } from '../features/auth/pages/AcceptInvitationPage';
import { ActivationPendingPage } from '../features/auth/pages/ActivationPendingPage';
import { SuspendedPage } from '../features/auth/pages/SuspendedPage';
import { UnauthorizedPage } from '../features/auth/pages/UnauthorizedPage';
import { NotFoundPage } from '../features/auth/pages/NotFoundPage';

// Features
import { DashboardPage } from '../features/dashboard/pages/DashboardPage';
import { AgentPage } from '../features/agent/pages/AgentPage';
import { DocumentListPage } from '../features/documents/pages/DocumentListPage';
import { DocumentDetailPage } from '../features/documents/pages/DocumentDetailPage';
import { AuditLogPage } from '../features/audit/pages/AuditLogPage';
import { UserAdminPage } from '../features/users/pages/UserAdminPage';
import { IncidentsPage } from '../features/incidents/pages/IncidentsPage';

export function AppRoutes() {
  const location = useLocation();
  const navigate = useNavigate();

  // Global invitation token catcher: if any URL hits the app with type=invite, route directly to /auth/accept-invitation
  React.useEffect(() => {
    const hash = window.location.hash || '';
    const search = location.search || '';
    const isInvite = hash.includes('type=invite') || search.includes('type=invite');

    if (isInvite && location.pathname !== '/auth/accept-invitation') {
      navigate('/auth/accept-invitation' + search + hash, { replace: true });
    }
  }, [location.pathname, location.search, navigate]);

  return (
    <Routes>
      {/* Public / Unauthenticated Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signin" element={<Navigate to="/login" replace />} />
      <Route path="/signup" element={<Navigate to="/login" replace />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/auth/accept-invitation" element={<AcceptInvitationPage />} />
      <Route path="/activation-pending" element={<ActivationPendingPage />} />
      <Route path="/suspended" element={<SuspendedPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Interactive Project Demo Routes (Admin, Auditor, User role switcher) */}
      <Route
        path="/demo"
        element={
          <DemoProvider>
            <DemoLayout />
          </DemoProvider>
        }
      >
        <Route index element={<Navigate to="/demo/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="agent" element={<AgentPage />} />
        <Route path="documents" element={<DocumentListPage />} />
        <Route path="documents/:id" element={<DocumentDetailPage />} />
        <Route
          path="audit-logs"
          element={
            <RoleGuard allowedRoles={['AUDITOR', 'ADMIN']}>
              <AuditLogPage />
            </RoleGuard>
          }
        />
        <Route
          path="incidents"
          element={
            <RoleGuard allowedRoles={['AUDITOR', 'ADMIN']}>
              <IncidentsPage />
            </RoleGuard>
          }
        />
        <Route
          path="admin/users"
          element={
            <RoleGuard allowedRoles={['ADMIN']}>
              <UserAdminPage />
            </RoleGuard>
          }
        />
      </Route>

      {/* Protected Routes inside AppLayout */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        
        {/* Security Operations Dashboard */}
        <Route path="/dashboard" element={<DashboardPage />} />

        {/* AI Security & Audit Investigation Agent */}
        <Route path="/agent" element={<AgentPage />} />

        {/* Documents (Accessible to USER, AUDITOR, ADMIN) */}
        <Route path="/documents" element={<DocumentListPage />} />
        <Route path="/documents/:id" element={<DocumentDetailPage />} />

        {/* Audit Logs (Accessible strictly to AUDITOR and ADMIN) */}
        <Route
          path="/audit-logs"
          element={
            <RoleGuard allowedRoles={['AUDITOR', 'ADMIN']}>
              <AuditLogPage />
            </RoleGuard>
          }
        />

        {/* Incidents & AI Investigations (Accessible to AUDITOR and ADMIN) */}
        <Route
          path="/incidents"
          element={
            <RoleGuard allowedRoles={['AUDITOR', 'ADMIN']}>
              <IncidentsPage />
            </RoleGuard>
          }
        />

        {/* User Administration (Accessible strictly to ADMIN) */}
        <Route
          path="/admin/users"
          element={
            <RoleGuard allowedRoles={['ADMIN']}>
              <UserAdminPage />
            </RoleGuard>
          }
        />
      </Route>

      {/* Catch-all 404 Route */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
