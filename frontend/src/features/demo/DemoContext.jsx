import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import {
  DEMO_PERSONAS,
  createInitialDemoUsers,
  createInitialDemoDocuments,
  createInitialDemoVersions,
  createInitialDemoAuditLogs,
  createInitialDemoIncidents,
  createInitialDemoNotifications,
} from './demoMockData';

export const DemoContext = createContext(null);

const genId = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;

export function DemoProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();

  const [demoRole, setDemoRoleState] = useState('ADMIN');
  const [users, setUsers] = useState(createInitialDemoUsers);
  const [documents, setDocuments] = useState(createInitialDemoDocuments);
  const [versionsByDoc, setVersionsByDoc] = useState(createInitialDemoVersions);
  const [auditLogs, setAuditLogs] = useState(createInitialDemoAuditLogs);
  const [incidents, setIncidents] = useState(createInitialDemoIncidents);
  const [notifications, setNotifications] = useState(createInitialDemoNotifications);

  const demoUser = DEMO_PERSONAS[demoRole] || DEMO_PERSONAS.ADMIN;

  const appendAuditLog = useCallback(
    ({ action, entityType, entityId, beforeState = null, afterState = null, metadata = {} }, actor = demoUser) => {
      const entry = {
        id: genId('aud'),
        timestamp: new Date().toISOString(),
        action,
        entity_type: entityType,
        entity_id: entityId,
        actor_id: actor.id,
        actor_email_snapshot: actor.email,
        actor_role_snapshot: actor.role,
        correlation_id: genId('corr'),
        ip_address: '10.24.0.15',
        before_state: beforeState,
        after_state: afterState,
        metadata,
      };
      setAuditLogs((prev) => [entry, ...prev]);
      return entry;
    },
    [demoUser]
  );

  const setDemoRole = useCallback(
    (nextRole) => {
      if (!DEMO_PERSONAS[nextRole] || nextRole === demoRole) return;
      setDemoRoleState(nextRole);

      const path = location.pathname;
      const isRestrictedForUser =
        nextRole === 'USER' &&
        (path.startsWith('/demo/audit-logs') ||
          path.startsWith('/demo/incidents') ||
          path.startsWith('/demo/admin'));
      const isRestrictedForAuditor =
        nextRole === 'AUDITOR' && path.startsWith('/demo/admin');

      if (isRestrictedForUser || isRestrictedForAuditor) {
        navigate('/demo/dashboard', { replace: true });
        addToast({
          title: `Switched to ${nextRole}`,
          message: `Redirected to Dashboard — that section is restricted for ${nextRole}.`,
          variant: 'default',
        });
      } else {
        addToast({
          title: `Acting as ${nextRole}`,
          message: DEMO_PERSONAS[nextRole].summary,
          variant: 'success',
        });
      }
    },
    [demoRole, location.pathname, navigate, addToast]
  );

  const resetDemo = useCallback(() => {
    setUsers(createInitialDemoUsers());
    setDocuments(createInitialDemoDocuments());
    setVersionsByDoc(createInitialDemoVersions());
    setAuditLogs(createInitialDemoAuditLogs());
    setIncidents(createInitialDemoIncidents());
    setNotifications(createInitialDemoNotifications());
    addToast({
      title: 'Demo Data Reset',
      message: 'All documents, audit logs, incidents, and users restored to initial state.',
      variant: 'default',
    });
  }, [addToast]);

  const exitDemo = useCallback(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  // --- Document Mutators ---
  const createDemoDocument = useCallback(
    async (docData) => {
      const now = new Date().toISOString();
      const newDoc = {
        id: genId('doc'),
        title: docData.title || 'Untitled Document',
        content: docData.content || '',
        status: docData.status || 'DRAFT',
        classification: docData.classification || 'INTERNAL',
        created_by: demoUser.id,
        author_email: demoUser.email,
        author_name: demoUser.displayName,
        version: 1,
        deleted_at: null,
        created_at: now,
        updated_at: now,
        metadata: docData.metadata || {},
      };
      setDocuments((prev) => [newDoc, ...prev]);
      setVersionsByDoc((prev) => ({
        ...prev,
        [newDoc.id]: [
          {
            id: genId('ver'),
            document_id: newDoc.id,
            version_number: 1,
            title: newDoc.title,
            content: newDoc.content,
            status: newDoc.status,
            created_by: demoUser.id,
            created_at: now,
            change_summary: 'Initial draft created in Demo',
          },
        ],
      }));
      appendAuditLog({
        action: 'DOCUMENT_CREATED',
        entityType: 'document',
        entityId: newDoc.id,
        afterState: { title: newDoc.title, status: newDoc.status },
        metadata: { classification: newDoc.classification },
      });
      return newDoc;
    },
    [demoUser, appendAuditLog]
  );

  const updateDemoDocument = useCallback(
    async (id, docData) => {
      let updatedDoc = null;
      const now = new Date().toISOString();
      setDocuments((prev) =>
        prev.map((d) => {
          if (d.id !== id) return d;
          const nextVersion = (d.version || 1) + 1;
          updatedDoc = { ...d, ...docData, version: nextVersion, updated_at: now };
          appendAuditLog({
            action: docData.status === 'PUBLISHED' ? 'DOCUMENT_PUBLISHED' : 'DOCUMENT_UPDATED',
            entityType: 'document',
            entityId: id,
            beforeState: { title: d.title, status: d.status, version: d.version },
            afterState: { title: updatedDoc.title, status: updatedDoc.status, version: nextVersion },
          });
          setVersionsByDoc((vPrev) => {
            const existing = vPrev[id] || [];
            return {
              ...vPrev,
              [id]: [
                {
                  id: genId('ver'),
                  document_id: id,
                  version_number: nextVersion,
                  title: updatedDoc.title,
                  content: updatedDoc.content,
                  status: updatedDoc.status,
                  created_by: demoUser.id,
                  created_at: now,
                  change_summary: `Updated to v${nextVersion}`,
                },
                ...existing,
              ],
            };
          });
          return updatedDoc;
        })
      );
      return updatedDoc;
    },
    [demoUser.id, appendAuditLog]
  );

  const deleteDemoDocument = useCallback(
    async ({ id, permanent = false }) => {
      if (permanent) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
      } else {
        setDocuments((prev) =>
          prev.map((d) => (d.id === id ? { ...d, deleted_at: new Date().toISOString() } : d))
        );
      }
      appendAuditLog({
        action: permanent ? 'DOCUMENT_PERMANENTLY_DELETED' : 'DOCUMENT_DELETED',
        entityType: 'document',
        entityId: id,
        afterState: { permanent },
      });
      return { success: true };
    },
    [appendAuditLog]
  );

  const restoreDemoDocument = useCallback(
    async (id) => {
      let restored = null;
      setDocuments((prev) =>
        prev.map((d) => {
          if (d.id !== id) return d;
          restored = { ...d, deleted_at: null, updated_at: new Date().toISOString() };
          return restored;
        })
      );
      appendAuditLog({
        action: 'DOCUMENT_RESTORED',
        entityType: 'document',
        entityId: id,
      });
      return restored;
    },
    [appendAuditLog]
  );

  // --- User Admin Mutators ---
  const inviteDemoUser = useCallback(
    async ({ email, role = 'USER', displayName }) => {
      const now = new Date().toISOString();
      const newUser = {
        id: genId('demo-user'),
        email,
        display_name: displayName || email.split('@')[0],
        role,
        status: 'INVITED',
        created_at: now,
        updated_at: now,
      };
      setUsers((prev) => [newUser, ...prev]);
      appendAuditLog({
        action: 'USER_INVITED',
        entityType: 'user',
        entityId: newUser.id,
        afterState: { email, role, status: 'INVITED' },
      });
      return newUser;
    },
    [appendAuditLog]
  );

  const suspendDemoUser = useCallback(
    async ({ userId, reason }) => {
      let target = null;
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          target = { ...u, status: 'SUSPENDED', updated_at: new Date().toISOString() };
          return target;
        })
      );
      appendAuditLog({
        action: 'USER_SUSPENDED',
        entityType: 'user',
        entityId: userId,
        afterState: { status: 'SUSPENDED' },
        metadata: { reason },
      });
      return target;
    },
    [appendAuditLog]
  );

  const reactivateDemoUser = useCallback(
    async ({ userId, reason }) => {
      let target = null;
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          target = { ...u, status: 'ACTIVE', updated_at: new Date().toISOString() };
          return target;
        })
      );
      appendAuditLog({
        action: 'USER_REACTIVATED',
        entityType: 'user',
        entityId: userId,
        afterState: { status: 'ACTIVE' },
        metadata: { reason },
      });
      return target;
    },
    [appendAuditLog]
  );

  const changeDemoUserRole = useCallback(
    async ({ userId, role, reason }) => {
      let target = null;
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== userId) return u;
          appendAuditLog({
            action: 'USER_ROLE_CHANGED',
            entityType: 'user',
            entityId: userId,
            beforeState: { role: u.role },
            afterState: { role },
            metadata: { reason },
          });
          target = { ...u, role, updated_at: new Date().toISOString() };
          return target;
        })
      );
      return target;
    },
    [appendAuditLog]
  );

  const revokeDemoInvite = useCallback(
    async ({ userId, reason }) => {
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      appendAuditLog({
        action: 'INVITATION_REVOKED',
        entityType: 'user',
        entityId: userId,
        metadata: { reason },
      });
      return { success: true };
    },
    [appendAuditLog]
  );

  // --- Incident Mutators ---
  const createDemoIncident = useCallback(
    async (payload) => {
      const now = new Date().toISOString();
      const newInc = {
        id: genId('inc'),
        title: payload.title || 'Manual Security Incident',
        severity: payload.severity || 'MEDIUM',
        status: 'OPEN',
        category: payload.category || 'POLICY_VIOLATION',
        anomaly_score: 0.75,
        affected_actor_email: payload.affected_actor_email || demoUser.email,
        created_at: now,
        updated_at: now,
        summary: payload.description || payload.summary || 'Created during interactive demo.',
        possible_cause: 'Pending AI investigation.',
        investigation_status: 'PENDING',
        investigation_report: null,
      };
      setIncidents((prev) => [newInc, ...prev]);
      appendAuditLog({
        action: 'INCIDENT_CREATED',
        entityType: 'incident',
        entityId: newInc.id,
        afterState: { title: newInc.title, severity: newInc.severity },
      });
      return newInc;
    },
    [demoUser.email, appendAuditLog]
  );

  const triggerDemoInvestigation = useCallback(
    async (id) => {
      const now = new Date().toISOString();
      let updated = null;
      setIncidents((prev) =>
        prev.map((inc) => {
          if (inc.id !== id) return inc;
          updated = {
            ...inc,
            status: 'INVESTIGATING',
            investigation_status: 'COMPLETED',
            updated_at: now,
            investigation_report: `## AI Root-Cause Investigation (Demo)\n\n### Findings for ${inc.title}\n- **Severity**: \`${inc.severity}\`\n- **Correlated Actor**: \`${inc.affected_actor_email || 'unknown'}\`\n- **Assessment**: Automated LangGraph trace correlated 6 recent audit events and verified containment status.\n\n### Recommended Action\nReview the actor's recent session activity in **Audit Logs** and confirm remediation.`,
          };
          return updated;
        })
      );
      appendAuditLog({
        action: 'INCIDENT_INVESTIGATION_COMPLETED',
        entityType: 'incident',
        entityId: id,
        afterState: { investigation_status: 'COMPLETED' },
      });
      return { incident: updated };
    },
    [appendAuditLog]
  );

  const updateDemoIncidentStatus = useCallback(
    async (id, { status, reason }) => {
      let updated = null;
      setIncidents((prev) =>
        prev.map((inc) => {
          if (inc.id !== id) return inc;
          updated = { ...inc, status, updated_at: new Date().toISOString() };
          return updated;
        })
      );
      appendAuditLog({
        action: 'INCIDENT_STATUS_UPDATED',
        entityType: 'incident',
        entityId: id,
        afterState: { status },
        metadata: { reason },
      });
      return updated;
    },
    [appendAuditLog]
  );

  // --- Notifications ---
  const markDemoNotificationRead = useCallback((id) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const markAllDemoNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const value = useMemo(
    () => ({
      isDemoMode: true,
      basePath: '/demo',
      demoRole,
      setDemoRole,
      demoUser,
      users,
      documents,
      versionsByDoc,
      auditLogs,
      incidents,
      notifications,
      resetDemo,
      exitDemo,
      createDemoDocument,
      updateDemoDocument,
      deleteDemoDocument,
      restoreDemoDocument,
      inviteDemoUser,
      suspendDemoUser,
      reactivateDemoUser,
      changeDemoUserRole,
      revokeDemoInvite,
      createDemoIncident,
      triggerDemoInvestigation,
      updateDemoIncidentStatus,
      markDemoNotificationRead,
      markAllDemoNotificationsRead,
    }),
    [
      demoRole,
      setDemoRole,
      demoUser,
      users,
      documents,
      versionsByDoc,
      auditLogs,
      incidents,
      notifications,
      resetDemo,
      exitDemo,
      createDemoDocument,
      updateDemoDocument,
      deleteDemoDocument,
      restoreDemoDocument,
      inviteDemoUser,
      suspendDemoUser,
      reactivateDemoUser,
      changeDemoUserRole,
      revokeDemoInvite,
      createDemoIncident,
      triggerDemoInvestigation,
      updateDemoIncidentStatus,
      markDemoNotificationRead,
      markAllDemoNotificationsRead,
    ]
  );

  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>;
}

export function useDemo() {
  const ctx = useContext(DemoContext);
  return ctx || { isDemoMode: false, basePath: '' };
}

export function useAppNavigate() {
  const navigate = useNavigate();
  const { isDemoMode, basePath } = useDemo();

  return useCallback(
    (to, options) => {
      if (
        isDemoMode &&
        typeof to === 'string' &&
        to.startsWith('/') &&
        !to.startsWith('/demo') &&
        to !== '/login'
      ) {
        return navigate(`${basePath}${to}`, options);
      }
      return navigate(to, options);
    },
    [navigate, isDemoMode, basePath]
  );
}
