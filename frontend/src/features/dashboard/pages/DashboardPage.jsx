import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { OperationsDashboardView } from '../components/OperationsDashboardView';

/**
 * Audit Logger Dashboard Page
 * 
 * Provides immediate situational awareness:
 * 1. What is happening in this workspace? (Platform metrics + Activity stream)
 * 2. What requires attention? (Needs attention actionable items)
 * 
 * Strictly role-scoped:
 * - ADMIN / AUDITOR: Full Security Operations Dashboard with immutable audit stream, security incidents, alerts, and investigations.
 * - USER: Role-scoped Document Workspace Dashboard with document metrics and document activity, strictly avoiding audit logs, security incidents, and investigations.
 */
export function DashboardPage() {
  const { role } = useAuth();
  return <OperationsDashboardView role={role} />;
}
