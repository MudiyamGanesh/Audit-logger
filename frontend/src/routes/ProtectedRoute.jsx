import React from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';

export function ProtectedRoute({ children }) {
  const { authState, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-light-canvas dark:bg-dark-canvas text-light-text-primary dark:text-dark-text-primary gap-3">
        <Loader2 className="w-8 h-8 text-brand-accent animate-spin" />
        <p className="text-xs font-medium text-light-text-muted dark:text-dark-text-muted">
          Verifying security context...
        </p>
      </div>
    );
  }

  if (authState === 'ANONYMOUS' || authState === 'AUTH_ERROR') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (authState === 'INVITED') {
    return <Navigate to="/auth/accept-invitation" replace />;
  }

  if (authState === 'SUSPENDED') {
    return <Navigate to="/suspended" replace />;
  }

  return children ? children : <Outlet />;
}
