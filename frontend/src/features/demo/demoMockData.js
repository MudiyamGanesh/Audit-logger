// Seed mock data for the interactive Audit Logger Demo mode.
// All timestamps are computed relative to load time so feeds always look fresh.

const minsAgo = (m) => new Date(Date.now() - m * 60 * 1000).toISOString();
const hoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString();
const daysAgo = (d) => new Date(Date.now() - d * 86400 * 1000).toISOString();

export const DEMO_PERSONAS = {
  ADMIN: {
    id: 'demo-admin-001',
    email: 'elena.vance@auditlogger.demo',
    displayName: 'Elena Vance',
    role: 'ADMIN',
    status: 'ACTIVE',
    title: 'Security Administrator',
    summary: 'Full platform control: User Admin, Audit Logs, AI Incidents, Documents, and AI Agent.',
  },
  AUDITOR: {
    id: 'demo-auditor-002',
    email: 'marcus.thorne@auditlogger.demo',
    displayName: 'Marcus Thorne',
    role: 'AUDITOR',
    status: 'ACTIVE',
    title: 'Lead Compliance Auditor',
    summary: 'Read-only oversight of immutable Audit Logs, AI Incident investigations, and Working Papers.',
  },
  USER: {
    id: 'demo-user-003',
    email: 'alex.rivera@auditlogger.demo',
    displayName: 'Alex Rivera',
    role: 'USER',
    status: 'ACTIVE',
    title: 'Policy Contributor',
    summary: 'Scoped Document Workspace & AI Agent only. Audit logs, incidents, and user admin are restricted.',
  },
};

export function createInitialDemoUsers() {
  return [
    {
      id: 'demo-admin-001',
      email: 'elena.vance@auditlogger.demo',
      display_name: 'Elena Vance',
      role: 'ADMIN',
      status: 'ACTIVE',
      created_at: daysAgo(90),
      updated_at: hoursAgo(2),
    },
    {
      id: 'demo-auditor-002',
      email: 'marcus.thorne@auditlogger.demo',
      display_name: 'Marcus Thorne',
      role: 'AUDITOR',
      status: 'ACTIVE',
      created_at: daysAgo(65),
      updated_at: hoursAgo(5),
    },
    {
      id: 'demo-user-003',
      email: 'alex.rivera@auditlogger.demo',
      display_name: 'Alex Rivera',
      role: 'USER',
      status: 'ACTIVE',
      created_at: daysAgo(30),
      updated_at: minsAgo(45),
    },
    {
      id: 'demo-user-004',
      email: 'priya.nair@auditlogger.demo',
      display_name: 'Priya Nair',
      role: 'AUDITOR',
      status: 'ACTIVE',
      created_at: daysAgo(21),
      updated_at: daysAgo(2),
    },
    {
      id: 'demo-user-005',
      email: 'jordan.chen@auditlogger.demo',
      display_name: 'Jordan Chen',
      role: 'USER',
      status: 'INVITED',
      created_at: daysAgo(3),
      updated_at: daysAgo(3),
    },
    {
      id: 'demo-user-006',
      email: 'sam.kowalski@auditlogger.demo',
      display_name: 'Sam Kowalski',
      role: 'USER',
      status: 'SUSPENDED',
      created_at: daysAgo(48),
      updated_at: daysAgo(1),
    },
  ];
}

export function createInitialDemoDocuments() {
  return [
    {
      id: 'doc-soc2-001',
      title: 'SOC 2 Type II Access Control Policy',
      content:
        '# SOC 2 Type II Access Control Policy\n\n## 1. Purpose\nEstablish least-privilege RBAC controls across all production databases, audit pipelines, and administrative consoles.\n\n## 2. Role Boundaries\n- **ADMIN**: Provisioning, role assignment, and account suspension.\n- **AUDITOR**: Immutable audit log inspection and incident triage.\n- **USER**: Standard document authoring and peer review.\n\n## 3. Enforcement\nAll privilege changes emit cryptographic hash-chained audit events.',
      status: 'PUBLISHED',
      classification: 'CONFIDENTIAL',
      created_by: 'demo-admin-001',
      author_email: 'elena.vance@auditlogger.demo',
      author_name: 'Elena Vance',
      version: 3,
      deleted_at: null,
      created_at: daysAgo(14),
      updated_at: hoursAgo(3),
      metadata: {},
    },
    {
      id: 'doc-ir-002',
      title: 'Q4 Incident Response & Escalation Runbook',
      content:
        '# Incident Response Runbook\n\n## Triage SLA\n- **CRITICAL**: Acknowledge within 15 minutes; trigger AI root-cause investigation.\n- **HIGH**: Acknowledge within 1 hour; correlate actor IP & session tokens.\n\n## Escalation Path\n1. Isolate compromised operator session via User Admin.\n2. Export signed JSON/CSV audit trail for forensics.',
      status: 'IN_REVIEW',
      classification: 'INTERNAL',
      created_by: 'demo-user-003',
      author_email: 'alex.rivera@auditlogger.demo',
      author_name: 'Alex Rivera',
      version: 2,
      deleted_at: null,
      created_at: daysAgo(7),
      updated_at: minsAgo(40),
      metadata: {},
    },
    {
      id: 'doc-wp-003',
      title: 'Auditor Working Paper: November Privilege Drift Check',
      content:
        '# Working Paper — Privilege Drift Review\n\n## Scope\nReviewed 14 role-change events and 3 suspended accounts from the past 30 days.\n\n## Findings\n- One anomalous after-hours role elevation attempt flagged by ML anomaly detector (INC-2026-041).\n- All other transitions matched approved change tickets.',
      status: 'PUBLISHED',
      classification: 'RESTRICTED',
      created_by: 'demo-auditor-002',
      author_email: 'marcus.thorne@auditlogger.demo',
      author_name: 'Marcus Thorne',
      version: 2,
      deleted_at: null,
      created_at: daysAgo(5),
      updated_at: hoursAgo(6),
      metadata: { type: 'WORKING_PAPER' },
    },
    {
      id: 'doc-dr-004',
      title: 'Data Retention & Log Archival Standard (Draft)',
      content:
        '# Data Retention Standard\n\n## Retention Windows\n- Immutable audit logs: 7 years cold-storage WORM compliance.\n- Soft-deleted documents: 30-day recovery window before permanent purge.\n\n## Open Questions\nConfirm EU-West encryption key rotation cadence with security team.',
      status: 'DRAFT',
      classification: 'INTERNAL',
      created_by: 'demo-user-003',
      author_email: 'alex.rivera@auditlogger.demo',
      author_name: 'Alex Rivera',
      version: 1,
      deleted_at: null,
      created_at: daysAgo(2),
      updated_at: minsAgo(18),
      metadata: {},
    },
    {
      id: 'doc-kv-005',
      title: 'API Key & Secret Rotation Guidelines',
      content:
        '# API Key & Secret Rotation\n\nService tokens must rotate every 90 days. Emergency revocation is logged with correlation IDs for downstream trace verification.',
      status: 'PUBLISHED',
      classification: 'CONFIDENTIAL',
      created_by: 'demo-admin-001',
      author_email: 'elena.vance@auditlogger.demo',
      author_name: 'Elena Vance',
      version: 1,
      deleted_at: null,
      created_at: daysAgo(20),
      updated_at: daysAgo(10),
      metadata: {},
    },
  ];
}

export function createInitialDemoVersions() {
  return {
    'doc-soc2-001': [
      {
        id: 'ver-soc2-3',
        document_id: 'doc-soc2-001',
        version_number: 3,
        title: 'SOC 2 Type II Access Control Policy',
        content:
          '# SOC 2 Type II Access Control Policy\n\n## 1. Purpose\nEstablish least-privilege RBAC controls across all production databases, audit pipelines, and administrative consoles.\n\n## 2. Role Boundaries\n- **ADMIN**: Provisioning, role assignment, and account suspension.\n- **AUDITOR**: Immutable audit log inspection and incident triage.\n- **USER**: Standard document authoring and peer review.\n\n## 3. Enforcement\nAll privilege changes emit cryptographic hash-chained audit events.',
        status: 'PUBLISHED',
        created_by: 'demo-admin-001',
        created_at: hoursAgo(3),
        change_summary: 'Added cryptographic hash-chaining requirement for privilege changes',
      },
      {
        id: 'ver-soc2-2',
        document_id: 'doc-soc2-001',
        version_number: 2,
        title: 'SOC 2 Type II Access Control Policy',
        content:
          '# SOC 2 Type II Access Control Policy\n\n## 1. Purpose\nEstablish least-privilege RBAC controls across all production databases and administrative consoles.\n\n## 2. Role Boundaries\n- **ADMIN**: Provisioning and role assignment.\n- **AUDITOR**: Immutable audit log inspection.\n- **USER**: Standard document authoring.',
        status: 'IN_REVIEW',
        created_by: 'demo-admin-001',
        created_at: daysAgo(4),
        change_summary: 'Clarified role boundaries for Auditor vs Admin',
      },
      {
        id: 'ver-soc2-1',
        document_id: 'doc-soc2-001',
        version_number: 1,
        title: 'SOC 2 Type II Access Control Policy',
        content: '# SOC 2 Type II Access Control Policy\n\nInitial draft outlining RBAC principles.',
        status: 'DRAFT',
        created_by: 'demo-admin-001',
        created_at: daysAgo(14),
        change_summary: 'Initial draft created',
      },
    ],
    'doc-ir-002': [
      {
        id: 'ver-ir-2',
        document_id: 'doc-ir-002',
        version_number: 2,
        title: 'Q4 Incident Response & Escalation Runbook',
        content:
          '# Incident Response Runbook\n\n## Triage SLA\n- **CRITICAL**: Acknowledge within 15 minutes; trigger AI root-cause investigation.\n- **HIGH**: Acknowledge within 1 hour; correlate actor IP & session tokens.\n\n## Escalation Path\n1. Isolate compromised operator session via User Admin.\n2. Export signed JSON/CSV audit trail for forensics.',
        status: 'IN_REVIEW',
        created_by: 'demo-user-003',
        created_at: minsAgo(40),
        change_summary: 'Submitted for peer review with AI investigation SLA',
      },
      {
        id: 'ver-ir-1',
        document_id: 'doc-ir-002',
        version_number: 1,
        title: 'Q4 Incident Response & Escalation Runbook',
        content: '# Incident Response Runbook\n\nInitial draft of Q4 triage SLAs.',
        status: 'DRAFT',
        created_by: 'demo-user-003',
        created_at: daysAgo(7),
        change_summary: 'Initial draft created',
      },
    ],
  };
}

export function createInitialDemoAuditLogs() {
  return [
    {
      id: 'aud-9f81a2c3',
      timestamp: minsAgo(12),
      action: 'INCIDENT_INVESTIGATION_COMPLETED',
      entity_type: 'incident',
      entity_id: 'inc-2026-041',
      actor_id: 'demo-auditor-002',
      actor_email_snapshot: 'marcus.thorne@auditlogger.demo',
      actor_role_snapshot: 'AUDITOR',
      correlation_id: 'corr-8841-x92b',
      ip_address: '10.24.18.42',
      before_state: { status: 'OPEN', investigation_status: 'PENDING' },
      after_state: { status: 'INVESTIGATING', investigation_status: 'COMPLETED' },
      metadata: { model: 'openai/gpt-oss-120b', anomalyScore: 0.94 },
    },
    {
      id: 'aud-7c32b110',
      timestamp: minsAgo(18),
      action: 'DOCUMENT_CREATED',
      entity_type: 'document',
      entity_id: 'doc-dr-004',
      actor_id: 'demo-user-003',
      actor_email_snapshot: 'alex.rivera@auditlogger.demo',
      actor_role_snapshot: 'USER',
      correlation_id: 'corr-7712-d04a',
      ip_address: '172.16.4.19',
      before_state: null,
      after_state: { title: 'Data Retention & Log Archival Standard (Draft)', status: 'DRAFT' },
      metadata: { classification: 'INTERNAL' },
    },
    {
      id: 'aud-6a19e402',
      timestamp: minsAgo(40),
      action: 'DOCUMENT_UPDATED',
      entity_type: 'document',
      entity_id: 'doc-ir-002',
      actor_id: 'demo-user-003',
      actor_email_snapshot: 'alex.rivera@auditlogger.demo',
      actor_role_snapshot: 'USER',
      correlation_id: 'corr-6610-r02c',
      ip_address: '172.16.4.19',
      before_state: { status: 'DRAFT', version: 1 },
      after_state: { status: 'IN_REVIEW', version: 2 },
      metadata: { changeSummary: 'Submitted for peer review' },
    },
    {
      id: 'aud-5b04f991',
      timestamp: hoursAgo(2),
      action: 'USER_SUSPENDED',
      entity_type: 'user',
      entity_id: 'demo-user-006',
      actor_id: 'demo-admin-001',
      actor_email_snapshot: 'elena.vance@auditlogger.demo',
      actor_role_snapshot: 'ADMIN',
      correlation_id: 'corr-5501-s06z',
      ip_address: '10.24.0.5',
      before_state: { status: 'ACTIVE', role: 'USER' },
      after_state: { status: 'SUSPENDED', role: 'USER' },
      metadata: { reason: 'Anomalous off-hours bulk export attempt detected by ML service' },
    },
    {
      id: 'aud-4d88c210',
      timestamp: hoursAgo(3),
      action: 'DOCUMENT_PUBLISHED',
      entity_type: 'document',
      entity_id: 'doc-soc2-001',
      actor_id: 'demo-admin-001',
      actor_email_snapshot: 'elena.vance@auditlogger.demo',
      actor_role_snapshot: 'ADMIN',
      correlation_id: 'corr-4490-p01k',
      ip_address: '10.24.0.5',
      before_state: { status: 'IN_REVIEW', version: 2 },
      after_state: { status: 'PUBLISHED', version: 3 },
      metadata: { classification: 'CONFIDENTIAL' },
    },
    {
      id: 'aud-3e71a804',
      timestamp: hoursAgo(6),
      action: 'USER_INVITED',
      entity_type: 'user',
      entity_id: 'demo-user-005',
      actor_id: 'demo-admin-001',
      actor_email_snapshot: 'elena.vance@auditlogger.demo',
      actor_role_snapshot: 'ADMIN',
      correlation_id: 'corr-3319-i05m',
      ip_address: '10.24.0.5',
      before_state: null,
      after_state: { email: 'jordan.chen@auditlogger.demo', role: 'USER', status: 'INVITED' },
      metadata: {},
    },
  ];
}

export function createInitialDemoIncidents() {
  return [
    {
      id: 'inc-2026-041',
      title: 'Anomalous Off-Hours Bulk Export & Token Replay',
      severity: 'CRITICAL',
      status: 'OPEN',
      category: 'DATA_EXFILTRATION',
      anomaly_score: 0.94,
      affected_actor_id: 'demo-user-006',
      affected_actor_email: 'sam.kowalski@auditlogger.demo',
      created_at: hoursAgo(2),
      updated_at: minsAgo(12),
      summary:
        'Isolation Forest ML detector flagged 47 rapid document read/export requests at 03:14 UTC from an unrecognized ASN.',
      possible_cause:
        'Stolen session token or automated scraping script operating outside normal business hours.',
      investigation_status: 'COMPLETED',
      investigation_report: `## AI Root-Cause Investigation\n\n### Executive Summary\nBetween **03:12 UTC** and **03:16 UTC**, operator \`sam.kowalski@auditlogger.demo\` executed **47 consecutive API reads** across \`CONFIDENTIAL\` compliance documents—**14.2x** above their 30-day baseline.\n\n### Correlated Evidence\n- **Correlation ID**: \`corr-5501-s06z\`\n- **Source IP**: \`198.51.100.77\` (new ASN, never seen in prior 60 days)\n- **Containment**: Admin \`elena.vance@auditlogger.demo\` suspended the account at **03:21 UTC**, invalidating active refresh tokens.\n\n### Recommended Next Steps\n1. Confirm no downstream copies of \`SOC 2 Type II Access Control Policy\` were exfiltrated.\n2. Rotate shared API credentials referenced in \`doc-kv-005\`.`,
    },
    {
      id: 'inc-2026-039',
      title: 'Repeated Unauthorized Audit-Log Endpoint Probing',
      severity: 'HIGH',
      status: 'INVESTIGATING',
      category: 'PRIVILEGE_ESCALATION',
      anomaly_score: 0.81,
      affected_actor_id: 'demo-user-003',
      affected_actor_email: 'alex.rivera@auditlogger.demo',
      created_at: hoursAgo(9),
      updated_at: hoursAgo(4),
      summary:
        'Multiple HTTP 403 responses recorded on /api/v1/audit-logs from a standard USER session.',
      possible_cause:
        'Misconfigured local script or user attempting to access restricted compliance telemetry.',
      investigation_status: 'PENDING',
      investigation_report: null,
    },
    {
      id: 'inc-2026-034',
      title: 'Burst Failed Login Attempts (Brute-Force Pattern)',
      severity: 'MEDIUM',
      status: 'RESOLVED',
      category: 'AUTHENTICATION',
      anomaly_score: 0.67,
      affected_actor_id: 'demo-user-005',
      affected_actor_email: 'jordan.chen@auditlogger.demo',
      created_at: daysAgo(2),
      updated_at: daysAgo(1),
      summary: '12 failed sign-in attempts within 90 seconds prior to invitation activation.',
      possible_cause: 'User attempted password login before completing invitation activation link.',
      investigation_status: 'COMPLETED',
      investigation_report: `## AI Investigation Summary\n\nConfirmed benign user onboarding friction: **jordan.chen** attempted to sign in before clicking the Supabase invitation link. No credential compromise detected.`,
    },
  ];
}

export function createInitialDemoNotifications() {
  return [
    {
      id: 'notif-1',
      title: 'Critical Anomaly Flagged',
      message: 'Off-hours bulk export detected for sam.kowalski@auditlogger.demo',
      timestamp: minsAgo(12),
      read: false,
      actionPath: '/incidents',
    },
    {
      id: 'notif-2',
      title: 'Document Ready for Review',
      message: 'Q4 Incident Response & Escalation Runbook moved to IN_REVIEW',
      timestamp: minsAgo(40),
      read: false,
      actionPath: '/documents/doc-ir-002',
    },
    {
      id: 'notif-3',
      title: 'User Account Suspended',
      message: 'sam.kowalski@auditlogger.demo suspended by Elena Vance',
      timestamp: hoursAgo(2),
      read: true,
      actionPath: '/audit-logs',
    },
  ];
}

export function getDemoAgentReply(prompt, role, demoData) {
  const q = (prompt || '').toLowerCase();
  const openIncidents = demoData.incidents.filter((i) => i.status !== 'RESOLVED');
  const docs = demoData.documents;
  const logs = demoData.auditLogs;

  if (role === 'USER') {
    if (q.includes('draft') || q.includes('document') || q.includes('status')) {
      const userDocs = docs.filter((d) => !d.deleted_at);
      return {
        model: 'GPT OSS 20B (Demo)',
        reasoning: 'Scoped query to accessible documents for USER role. Audit logs and security incidents are excluded by RBAC.',
        message: `You currently have **${userDocs.length} accessible documents** in your workspace:\n\n${userDocs
          .slice(0, 4)
          .map((d) => `- **${d.title}** — \`${d.status}\` (v${d.version})`)
          .join('\n')}\n\nTip: Try creating or editing a document in **Documents**, then switch to **Auditor** in the top Demo Bar to see your action recorded in the immutable Audit Logs!`,
        toolCalls: [{ name: 'list_accessible_documents', status: 'completed' }],
      };
    }
    return {
      model: 'GPT OSS 20B (Demo)',
      reasoning: 'Evaluated prompt within USER RBAC boundary.',
      message: `As a **USER**, you can draft, edit, and review compliance documents in your workspace.\n\n- **Total Documents**: ${docs.length}\n- **Drafts**: ${docs.filter((d) => d.status === 'DRAFT').length}\n- **In Review**: ${docs.filter((d) => d.status === 'IN_REVIEW').length}\n\nNotice that **Audit Logs**, **Incidents & AI**, and **User Admin** are hidden for this role to enforce least privilege.`,
      toolCalls: [{ name: 'get_workspace_summary', status: 'completed' }],
    };
  }

  // ADMIN or AUDITOR
  if (q.includes('incident') || q.includes('critical') || q.includes('anomal')) {
    return {
      model: 'GPT OSS 120B (Demo)',
      reasoning: 'Correlated ML anomaly scores with recent audit_logs and incident_investigations.',
      message: `### Active Security Incidents (${openIncidents.length})\n\n${openIncidents
        .map(
          (inc) =>
            `- **[${inc.severity}] ${inc.title}** (\`${inc.status}\`, ML Score: \`${inc.anomaly_score}\`)\n  - ${inc.summary}`
        )
        .join('\n')}\n\nYou can inspect the full LangGraph root-cause report inside **Incidents & AI**.`,
      toolCalls: [
        { name: 'query_incidents', status: 'completed' },
        { name: 'correlate_audit_trail', status: 'completed' },
      ],
    };
  }

  return {
    model: 'GPT OSS 120B (Demo)',
    reasoning: 'Aggregated recent immutable audit events and platform posture.',
    message: `### Security Operations Snapshot (${role})\n\n- **Recent Audit Events**: ${logs.length} verified hash-chained records\n- **Open Incidents**: ${openIncidents.length} (${openIncidents.filter((i) => i.severity === 'CRITICAL').length} Critical)\n- **Managed Documents**: ${docs.length}\n\nLatest audit event: **${logs[0]?.action}** by \`${logs[0]?.actor_email_snapshot}\`.`,
    toolCalls: [{ name: 'fetch_security_posture', status: 'completed' }],
  };
}
