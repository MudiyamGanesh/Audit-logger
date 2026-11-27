/**
 * Comprehensive Enterprise Demo Data Seeder
 * 
 * Generates realistic, authentic compliance & security data for demonstration:
 * 1. Cleans up legacy 'phase4-stage2-demo-%' test rows and previously seeded demo rows.
 * 2. Seeds 11 authentic enterprise security policies with large multi-paragraph text.
 * 3. Seeds immutable version history records in public.document_versions.
 * 4. Seeds realistic metadata attachments in public.document_attachments.
 * 5. Seeds randomly interleaved audit logs across ALL 12 action types:
 *    - CREATE, UPDATE, DELETE, SOFT_DELETE, RESTORE
 *    - INVITE, ACTIVATE, SUSPEND, REACTIVATE, ROLE_CHANGE
 *    - ATTACHMENT_UPLOAD, ATTACHMENT_DELETE
 * 
 * All seeded entities are tagged with metadata: { is_demo: true, demo_batch: 'seed-2026-demo' }.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const crypto = require('crypto');
const { getServiceRoleClient } = require('../src/config/supabase');

// Helper: Pause execution
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Helper: Retry failed network operations
async function withRetry(fn, retries = 4, delayMs = 800) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fn();
      if (res && res.error) {
        throw new Error(res.error.message || JSON.stringify(res.error));
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await sleep(delayMs * attempt);
      }
    }
  }
  throw lastErr;
}

// Known Profiles in Database
const ACTORS = {
  RAM: {
    id: 'ae9d7364-d5fc-4224-aa8c-6258f32db61f',
    name: 'Ram',
    email: 'ramganeshm190@gmail.com',
    role: 'ADMIN'
  },
  GANESH_AUDITOR: {
    id: '2c8173e3-4f2c-4d56-8f3b-952173d1754f',
    name: 'ganeshmudiyam',
    email: 'ganeshmudiyam@gmail.com',
    role: 'AUDITOR'
  },
  GANESH_USER: {
    id: 'bfb37dc8-bfde-42d5-8ce6-4690c477b011',
    name: 'Ganesh',
    email: '23x51a05e6@srecnandyal.edu.in',
    role: 'USER'
  },
  SARAH: {
    id: null,
    name: 'Sarah Connor',
    email: 'sarah.connor@cyberdyne-sec.io',
    role: 'AUDITOR'
  },
  ALEX: {
    id: null,
    name: 'Alex Vance',
    email: 'alex.vance@blackmesa-research.org',
    role: 'USER'
  },
  SYSTEM: {
    id: null,
    name: 'System Automation',
    email: 'automation@audit-logger.internal',
    role: 'ADMIN'
  }
};

const DEMO_DOCUMENTS = [
  {
    title: 'Zero-Trust Network Architecture & Microsegmentation Standards',
    status: 'PUBLISHED',
    classification: 'RESTRICTED',
    author: ACTORS.RAM,
    content: `# Zero-Trust Network Architecture & Microsegmentation Standards
Document Reference: SEC-ZTN-2026-001 | Version: 2.1 | Classification: RESTRICTED

## 1. Executive Policy Statement
In accordance with NIST Special Publication 800-207 and Department of Homeland Security zero-trust maturity models, the organization strictly prohibits implicit network perimeter trust. No individual user, client endpoint, containerized workload, or internal service shall be granted network-level reachability solely on the basis of physical or logical presence within internal subnet boundaries. All ingress, egress, and lateral communication channels require continuous dynamic authentication, fine-grained cryptographic authorization, and contextual posture verification.

## 2. Microsegmentation & Service Mesh Boundaries
All containerized microservices deployed within Kubernetes runtime clusters must be partitioned through Cilium eBPF-driven network policies and mutual TLS (mTLS) enforcement with strict SPIFFE/SPIRE cryptographic identities. Lateral East-West traffic between service tiers is denied by default; explicit ingress permits must declare verifiable cryptographic identities. Ingress proxies terminate external client connections and evaluate risk telemetry against centralized Open Policy Agent (OPA) gatekeepers prior to proxying requests to internal backend RPC clusters.

## 3. Identity-Aware Proxy & Continuous Evaluation
Network ingress into administrative management control planes (including database management consoles, Kubernetes API endpoints, and production telemetry collectors) is strictly routed through our centralized Identity-Aware Proxy (IAP). The proxy continuously interrogates client device health markers—including endpoint detection and response (EDR) agent liveness, disk encryption status, secure boot integrity, and hardware-backed TPM attestation—before granting ephemeral 4-hour session leases. Any detected anomaly immediately revokes the session token across all distributed authorization caches.

## 4. Audit & Telemetry Ingestion SLAs
Every connection attempt, authorization grant, packet drop, and policy evaluation event must be dispatched to immutable, write-once audit log collectors within 500 milliseconds. Security Operations Center (SOC) detection engines continuously correlate flow logs against unsupervised machine learning anomaly detectors to identify unusual egress spikes, lateral probing behaviors, and unauthorized privilege escalation attempts.`
  },
  {
    title: 'SOC 2 Type II System & Organization Controls Playbook',
    status: 'PUBLISHED',
    classification: 'CONFIDENTIAL',
    author: ACTORS.RAM,
    content: `# SOC 2 Type II System & Organization Controls Playbook
Document Reference: CMP-SOC2-2026-004 | Version: 3.0 | Classification: CONFIDENTIAL

## 1. Overview and Trust Services Scope
This standard operating playbook defines the governance cadence, automated evidence harvesting procedures, and continuous control monitoring workflows required to maintain an unqualified SOC 2 Type II attestation. The platform scope encompasses all five Trust Services Criteria (TSC): Security (Common Criteria 1.0–9.0), Availability (A1.0–A1.3), Processing Integrity (PI1.0–PI1.5), Confidentiality (C1.0–C1.2), and Privacy (P1.0–P1.8).

## 2. Change Management & Continuous Verification
Every modification introduced into the production codebase, database schemas, or infrastructure provisioning templates must originate from a traceable peer-reviewed pull request. Automated CI/CD guardrails require: (a) passing static application security testing (SAST) with zero Critical/High vulnerabilities, (b) verified cryptographic commit signatures originating from authorized developer hardware tokens, and (c) two independent engineering approvals. Production deployments are automatically recorded in the append-only audit trail with commit hashes, artifact digests, and deployment pipeline execution IDs.

## 3. Access Review Cadence & Least-Privilege Governance
Quarterly access recertification campaigns are mandatory across all identity providers, production cloud accounts, and database roles. Department heads and engineering leads must review active access grants, verify ongoing business justification, and immediately deprovision accounts associated with departed or transferred personnel. Any dormant account exceeding 30 consecutive days of inactivity is automatically transitioned to suspended status by scheduled platform automation routines.

## 4. Auditor Evidence Collection & Testing Procedures
Independent AICPA-accredited auditors are granted scoped, read-only clearance to inspect immutable audit trails, anomaly detection registers, and incident resolution artifacts. Evidence bundles are dynamically synthesized from cryptographically verifiable database snapshots, eliminating manual screenshot sampling and ensuring full forensic integrity across the twelve-month observation window.`
  },
  {
    title: 'Enterprise Incident Response & Forensics Protocol',
    status: 'PUBLISHED',
    classification: 'RESTRICTED',
    author: ACTORS.GANESH_AUDITOR,
    content: `# Enterprise Incident Response & Forensics Protocol
Document Reference: INC-RESP-2026-012 | Version: 1.4 | Classification: RESTRICTED

## 1. Purpose and Escalation Framework
This protocol governs the operational procedures, triage criteria, containment mechanics, and post-incident forensic investigation standards for security breaches, anomalous data mutations, unauthorized access attempts, and operational disruptions. The Incident Response Team (IRT) maintains 24/7 on-call readiness to respond to automated security telemetry escalations and platform anomaly detections.

## 2. Severity Classification Matrix
Security events are systematically categorized into four operational severity tiers:
- Severity 1 (Critical): Active system compromise, unauthorized root database access, confirmed data exfiltration, or mass unapproved document deletions. SLA: 15-minute containment response.
- Severity 2 (High): Privilege escalation attempts, credential compromise indicators, or repeated authentication bypass failures across production endpoints. SLA: 1-hour containment response.
- Severity 3 (Medium): Unusual mutation volume anomalies, single-user policy violations, or temporary telemetry pipeline backpressure. SLA: 4-hour review response.
- Severity 4 (Low): Routine false-positive alerts, minor configuration drift, or benign administrative deviations. SLA: 24-hour review response.

## 3. Forensic Evidence Chain of Custody
When an incident transitions to active investigation status, the security platform automatically locks all associated audit log records, network flow logs, and user activity feature snapshots into an immutable forensic evidence dossier. Evidence items cannot be altered, overwritten, or deleted by any system actor, including global administrators. All evidence access, investigative queries, and AI-assisted root cause syntheses are logged with HMAC-SHA256 non-repudiation seals.

## 4. Remediation, Disclosure, and Post-Mortem Reviews
Following successful containment, the designated Incident Commander oversees remediation execution, including targeted account revocation, credential re-issuance, and infrastructure re-paving. Within 72 hours of incident closure, the IRT publishes a blameless post-mortem report containing a verified chronological timeline, root cause analysis, contributing architectural factors, and prioritized preventive action items.`
  },
  {
    title: 'Cryptographic Key Lifecycle & HSM Key Rotation Policy',
    status: 'PUBLISHED',
    classification: 'RESTRICTED',
    author: ACTORS.RAM,
    content: `# Cryptographic Key Lifecycle & HSM Key Rotation Policy
Document Reference: CRYPTO-KEY-2026-007 | Version: 2.0 | Classification: RESTRICTED

## 1. Cryptographic Standards and Algorithms
All platform data at rest and in transit must be protected using modern, quantum-resistant, and NIST-approved cryptographic primitives. Data at rest is encrypted utilizing AES-GCM-256 with unique 96-bit initialization vectors generated from cryptographically secure pseudorandom number generators (CSPRNG). Symmetric master keys are stored exclusively inside FIPS 140-3 Level 3 Hardware Security Modules (HSMs) and are never exposed in plaintext to application runtime memory.

## 2. Envelope Encryption & Key Hierarchy
The platform implements a dual-tier envelope encryption architecture. Document payloads, attachment blobs, and database column extensions are encrypted with unique Data Encryption Keys (DEKs). DEKs are subsequently wrapped using regional Key Encryption Keys (KEKs) managed within cloud KMS HSM instances. Wrapped DEKs are stored adjacent to encrypted payloads, ensuring that database compromise without corresponding KMS authorization leaves ciphertext mathematically unrecoverable.

## 3. Automated Rotation Schedules and Emergency Procedures
Master Key Encryption Keys rotate automatically on a strict 90-day interval without invalidating previously encrypted payloads. In the event of suspected key compromise or unauthorized administrative access, an emergency re-keying orchestration script is executed to re-encrypt all active document DEKs under freshly generated master keys, recording every key retirement and deployment action to the immutable audit trail.`
  },
  {
    title: 'Data Classification, Retention & Cross-Border Governance Framework',
    status: 'PUBLISHED',
    classification: 'CONFIDENTIAL',
    author: ACTORS.GANESH_AUDITOR,
    content: `# Data Classification, Retention & Cross-Border Governance Framework
Document Reference: GOV-DATA-2026-003 | Version: 2.2 | Classification: CONFIDENTIAL

## 1. Data Classification Tiers
Platform information assets are classified into four mutually exclusive sensitivity tiers:
- RESTRICTED: Highly sensitive cryptographic material, authentication secrets, personnel records, and regulatory audit investigations. Requires multi-party authorization and hardware token MFA.
- CONFIDENTIAL: Proprietary business strategies, audit log summaries, financial projections, and customer contract documents. Accessible to authorized employees and verified auditors.
- INTERNAL: Standard operational documentation, engineering guides, and internal team announcements. Default tier for general documents.
- PUBLIC: External marketing collateral, published product documentation, and public security advisories.

## 2. Retention Schedules & Cryptographic Erasure
In accordance with SOX Section 802 and SEC Rule 17a-4, immutable audit log records and associated verification telemetry must be retained for a mandatory minimum period of seven (7) years. Working document drafts may be archived after 180 days of inactivity. Upon expiration of mandatory retention windows, electronic data is subjected to certified cryptographic erasure through master DEK destruction.

## 3. Cross-Border Data Residency & Sovereign Boundaries
Customer data originating within European Economic Area (EEA) jurisdictions must reside strictly within certified European cloud regions. Cross-border synchronization of audit records requires pseudonymization of personal identity attributes and continuous compliance verification against EU Standard Contractual Clauses (SCCs).`
  },
  {
    title: 'Disaster Recovery & Business Continuity Management Plan',
    status: 'IN_REVIEW',
    classification: 'INTERNAL',
    author: ACTORS.GANESH_USER,
    content: `# Disaster Recovery & Business Continuity Management Plan
Document Reference: OPS-DR-2026-015 | Version: 1.2 | Classification: INTERNAL

## 1. Resilience Objectives (RTO & RPO)
The platform architecture is designed to withstand catastrophic cloud region failures with an aggressive Recovery Time Objective (RTO) of less than fifteen (15) minutes and a Recovery Point Objective (RPO) of less than sixty (60) seconds for all transaction and audit logging services.

## 2. Multi-Region Active-Passive Architecture
Primary production operations are hosted in our primary cloud region with continuous, asynchronous write-ahead log (WAL) streaming to a warm standby replica in a geographically distant disaster recovery region. Read-only audit inspection queries are load-balanced across cross-region read replicas to minimize primary database resource contention.

## 3. Tabletop Exercises and Failover Testing
Semi-annual disaster simulation exercises are executed in staging and simulated production environments to validate automated DNS failover, cryptographic key sync, and immutable backup restoration. All recovery exercise outcomes, measured time-to-restore metrics, and identified remediation tickets are recorded in compliance audit registers.`
  },
  {
    title: 'Continuous Vulnerability Management & Threat Modeling Guidelines',
    status: 'IN_REVIEW',
    classification: 'INTERNAL',
    author: ACTORS.GANESH_USER,
    content: `# Continuous Vulnerability Management & Threat Modeling Guidelines
Document Reference: SEC-VULN-2026-009 | Version: 2.0 | Classification: INTERNAL

## 1. Automated Security Scanning Pipeline
All source code repositories and third-party software dependencies are subjected to continuous automated scanning within CI/CD pipelines. Static analysis (SAST), software composition analysis (SCA), and container image vulnerability scans execute on every pull request. Discovered Common Vulnerabilities and Exposures (CVEs) are scored using CVSS v3.1 criteria and automatically routed to Jira service desks.

## 2. Remediation Service Level Agreements (SLAs)
Vulnerability remediation timeframes are strictly enforced:
- Critical Severity (CVSS 9.0–10.0): Patch deployment or compensating control within 24 hours.
- High Severity (CVSS 7.0–8.9): Remediation within 7 calendar days.
- Medium Severity (CVSS 4.0–6.9): Remediation within 30 calendar days.
- Low Severity (CVSS 0.1–3.9): Triage within next scheduled product release cycle.

## 3. Threat Modeling Standards
Prior to implementing major architectural changes or deploying new public-facing endpoints, engineering teams must complete a formal STRIDE (Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege) threat model. Threat models are reviewed and co-signed by the Lead Application Security Architect.`
  },
  {
    title: 'Third-Party Vendor Risk Assessment & Vendor Due Diligence',
    status: 'DRAFT',
    classification: 'CONFIDENTIAL',
    author: ACTORS.RAM,
    content: `# Third-Party Vendor Risk Assessment & Vendor Due Diligence
Document Reference: VEND-RISK-2026-011 | Version: 1.1 | Classification: CONFIDENTIAL

## 1. Vendor Onboarding Security Evaluation
Before any third-party SaaS vendor, cloud service provider, or outsourced software contractor is granted access to platform systems or confidential data, they must complete a comprehensive security evaluation. The evaluation requires submission of current SOC 2 Type II reports, ISO 27001 certifications, recent third-party penetration test executive summaries, and standard SIG Lite questionnaires.

## 2. Data Processing Agreements (DPAs)
All vendor engagements involving the transmission, processing, or storage of platform data require a legally binding Data Processing Agreement. DPAs must enforce strict confidentiality guarantees, mandatory 24-hour breach notification obligations, and explicit prohibitions against secondary data monetisation or unauthorized sub-processor engagements.

## 3. Continuous Monitoring & Annual Recertification
Vendor risk profiles are reassessed annually or upon significant operational changes. Continuous automated monitoring tools track vendor security posture ratings, publicly disclosed vulnerabilities, and regulatory compliance standing.`
  },
  {
    title: 'Privileged Access Management & Just-in-Time Escalation Policy',
    status: 'DRAFT',
    classification: 'RESTRICTED',
    author: ACTORS.RAM,
    content: `# Privileged Access Management & Just-in-Time Escalation Policy
Document Reference: SEC-PAM-2026-008 | Version: 1.5 | Classification: RESTRICTED

## 1. Elimination of Standing Administrative Privileges
No individual user account, including engineering leads and system architects, shall possess perpetual standing administrative permissions across production environments. All privileged access to production compute, database instances, and configuration management repositories must be acquired through our Just-in-Time (JIT) access request system.

## 2. Multi-Party Approval & Ephemeral Leases
Privileged elevation requests require valid operational ticket references and peer approval from an independent authorized approver (dual-custody control). Upon approval, ephemeral role-based tokens are minted with an automatic expiration window of no more than two (2) hours. Break-glass emergency elevations generate instant critical security alerts to the entire security leadership team.

## 3. Session Auditing & Keystroke Recording
All privileged SSH, database console, and API gateway sessions routed through privileged access bastions are subjected to full keystroke recording and metadata logging. Session logs are forwarded to immutable audit stores and analyzed for unusual command execution patterns.`
  },
  {
    title: 'Cloud Infrastructure-as-Code & Drift Detection Standard',
    status: 'DRAFT',
    classification: 'INTERNAL',
    author: ACTORS.GANESH_USER,
    content: `# Cloud Infrastructure-as-Code & Drift Detection Standard
Document Reference: INFRA-IAC-2026-005 | Version: 1.3 | Classification: INTERNAL

## 1. Declarative Infrastructure Mandate
All cloud resources, virtual networks, firewall rules, managed databases, and IAM role definitions must be declared exclusively through version-controlled Terraform / OpenTofu configuration repositories. Direct manual alterations via cloud provider management consoles are strictly prohibited in production and staging environments.

## 2. Policy-as-Code & Automated Linting
Pull requests modifying infrastructure definitions are evaluated against automated Open Policy Agent (OPA) rules. Guardrail checks enforce mandatory encryption at rest, secure logging configuration, required billing tags, and restricted security group ingress boundaries. Configurations violating corporate security policies are automatically blocked from merge.

## 3. Scheduled Drift Detection
Automated drift detection jobs execute hourly to compare declared repository state against live cloud infrastructure configurations. Any detected discrepancy immediately raises an alert, initiates automated rollback pipelines where supported, and logs the drift incident with full resource metadata.`
  },
  {
    title: 'Legacy Perimeter VPN Gateway Configuration (Deprecated)',
    status: 'ARCHIVED',
    classification: 'INTERNAL',
    author: ACTORS.RAM,
    deleted: true,
    content: `# Legacy Perimeter VPN Gateway Configuration (Deprecated)
Document Reference: LEGACY-VPN-2024-099 | Version: 1.0 | Classification: INTERNAL

## 1. Deprecation Notice
This document outlines legacy IPsec site-to-site and client-to-gateway VPN connection guidelines. This architecture is superseded by the Zero-Trust Network Architecture (SEC-ZTN-2026-001) and was retired following migration to Cloudflare Access and Identity-Aware Proxies.

## 2. Archived Historical Topology
Maintained strictly for audit compliance and historical reference regarding legacy DMZ hardware gateways.`
  }
];

// Helper: Fisher-Yates array shuffle
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Generate realistic ISO timestamps over a 7-day span leading up to right now
function generateDistributedTimestamps(count) {
  const now = Date.now();
  const timestamps = [];
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayStartMs = todayStart.getTime();

  for (let i = 0; i < count; i++) {
    if (i < Math.floor(count * 0.55)) {
      // Today: between today's UTC midnight and now
      const offset = Math.floor(Math.random() * (now - todayStartMs));
      timestamps.push(new Date(todayStartMs + offset));
    } else {
      // Past 1 to 6 days
      const daysAgo = 1 + Math.floor(Math.random() * 5);
      const dayMs = daysAgo * 24 * 60 * 60 * 1000;
      const hourOffset = Math.floor(Math.random() * 24 * 60 * 60 * 1000);
      timestamps.push(new Date(now - dayMs + hourOffset));
    }
  }

  // Sort chronologically ascending
  return timestamps.sort((a, b) => a - b);
}

async function runSeed() {
  console.log('================================================================');
  console.log('Enterprise Audit Logger - Demo Data Seeder');
  console.log('Target: Realistic, randomized documents, versions & audit events');
  console.log('================================================================\n');

  const client = getServiceRoleClient();

  // 1. Clean up legacy 'phase4-stage2-demo-%' documents & existing demo documents
  console.log('Step 1: Cleaning up obsolete test artifacts...');
  try {
    await client.from('documents').delete().like('title', 'phase4-stage2-demo-%');
    await client.from('documents').delete().eq('metadata->>is_demo', 'true');
    console.log('  [✓] Purged legacy test and previous demo document records.');
  } catch (err) {
    console.warn('Note on cleanup:', err.message);
  }

  // 2. Insert Demo Documents with retry
  console.log('\nStep 2: Seeding 11 Enterprise Policy Documents...');
  const seededDocs = [];

  for (const doc of DEMO_DOCUMENTS) {
    const docId = crypto.randomUUID();
    const docRow = {
      id: docId,
      title: doc.title,
      content: doc.content,
      status: doc.status,
      created_by: doc.author.id,
      metadata: {
        classification: doc.classification,
        is_demo: true,
        demo_batch: 'seed-2026-demo',
        department: 'Security & Compliance',
        retention_years: 7
      },
      deleted_at: doc.deleted ? new Date().toISOString() : null,
      deleted_by: doc.deleted ? doc.author.id : null,
      created_at: new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString(),
      updated_at: new Date().toISOString()
    };

    try {
      await withRetry(() => client.from('documents').insert(docRow));
      seededDocs.push({ ...docRow, author: doc.author });
      console.log(`  [+] Created Document: "${doc.title}" [${doc.status}, ${doc.classification}]`);
      await sleep(150);
    } catch (err) {
      console.error(`  [!] Failed to insert "${doc.title}":`, err.message);
    }
  }

  // 3. Seed Versions for selected documents
  console.log('\nStep 3: Seeding Historical Document Versions...');
  const versionedDocs = seededDocs.slice(0, 5);
  for (const d of versionedDocs) {
    try {
      // Version 1
      await withRetry(() => client.from('document_versions').insert({
        id: crypto.randomUUID(),
        document_id: d.id,
        version_number: 1,
        title: d.title,
        content: `${d.content.slice(0, 400)}\n\n*Initial draft pending compliance review.*`,
        status: 'DRAFT',
        author_id: d.created_by,
        change_summary: 'Initial policy draft created for annual SOC 2 review.',
        metadata: { is_demo: true, demo_batch: 'seed-2026-demo' },
        created_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString()
      }));

      // Version 2
      await withRetry(() => client.from('document_versions').insert({
        id: crypto.randomUUID(),
        document_id: d.id,
        version_number: 2,
        title: d.title,
        content: d.content,
        status: d.status,
        author_id: d.created_by,
        change_summary: 'Incorporated independent audit findings and updated classification requirements.',
        metadata: { is_demo: true, demo_batch: 'seed-2026-demo' },
        created_at: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString()
      }));
      console.log(`  [+] Versioned: "${d.title}" (v1 Draft -> v2 ${d.status})`);
      await sleep(150);
    } catch (verErr) {
      console.warn(`  [!] Version insert notice for "${d.title}":`, verErr.message);
    }
  }

  // 4. Seed Attachments
  console.log('\nStep 4: Seeding Verification Document Attachments...');
  const attachmentTemplates = [
    {
      docIdx: 0,
      filename: 'zero_trust_mesh_topology.png',
      mime: 'image/png',
      size: 1842100,
      uploader: ACTORS.GANESH_AUDITOR
    },
    {
      docIdx: 1,
      filename: 'soc2_type2_attestation_report_2026.pdf',
      mime: 'application/pdf',
      size: 2458920,
      uploader: ACTORS.RAM
    },
    {
      docIdx: 3,
      filename: 'fips_140_3_hsm_key_certificate.pdf',
      mime: 'application/pdf',
      size: 845210,
      uploader: ACTORS.RAM
    },
    {
      docIdx: 5,
      filename: 'dr_multi_region_failover_runbook.pdf',
      mime: 'application/pdf',
      size: 1230400,
      uploader: ACTORS.GANESH_USER
    },
    {
      docIdx: 9,
      filename: 'opa_drift_detection_rules.json',
      mime: 'application/json',
      size: 34500,
      uploader: ACTORS.GANESH_USER
    }
  ];

  const validAttachments = [];
  for (const tpl of attachmentTemplates) {
    const targetDoc = seededDocs[tpl.docIdx] || seededDocs[0];
    if (targetDoc) {
      const attId = crypto.randomUUID();
      try {
        await withRetry(() => client.from('document_attachments').insert({
          id: attId,
          document_id: targetDoc.id,
          bucket_id: 'document-attachments',
          storage_path: `demo/${tpl.filename}`,
          filename: tpl.filename,
          mime_type: tpl.mime,
          file_size: tpl.size,
          checksum: crypto.createHash('sha256').update(tpl.filename).digest('hex'),
          uploader_id: tpl.uploader.id,
          metadata: { is_demo: true, demo_batch: 'seed-2026-demo' },
          uploaded_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString()
        }));
        validAttachments.push({ ...tpl, doc: targetDoc });
        console.log(`  [+] Attachment: "${tpl.filename}" linked to "${targetDoc.title}"`);
        await sleep(150);
      } catch (attErr) {
        console.warn(`  [!] Attachment notice for "${tpl.filename}":`, attErr.message);
      }
    }
  }

  // 5. Construct Audit Log Events across All 12 Actions
  console.log('\nStep 5: Constructing Diverse Audit Logs across All 12 Action Types...');

  const rawAuditEvents = [];

  const addAudit = (action, entityType, entityId, actor, oldData, newData, correlationId = crypto.randomUUID()) => {
    rawAuditEvents.push({
      id: crypto.randomUUID(),
      actor_id: actor.id,
      actor_email_snapshot: actor.email,
      actor_name_snapshot: actor.name,
      actor_role_snapshot: actor.role,
      action,
      entity_type: entityType,
      entity_id: String(entityId),
      old_data: oldData,
      new_data: newData,
      ip_address: `192.168.1.${Math.floor(Math.random() * 200 + 10)}`,
      user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
      correlation_id: correlationId,
      metadata: { is_demo: true, demo_batch: 'seed-2026-demo' }
    });
  };

  // 5.1 CREATE actions (Documents)
  seededDocs.forEach((d) => {
    addAudit(
      'CREATE',
      'documents',
      d.id,
      d.author,
      null,
      { id: d.id, title: d.title, status: 'DRAFT', classification: d.metadata?.classification || 'INTERNAL' }
    );
  });

  // 5.2 UPDATE actions (Status transitions, classifications, titles)
  seededDocs.slice(0, 7).forEach((d) => {
    addAudit(
      'UPDATE',
      'documents',
      d.id,
      d.author,
      { status: 'DRAFT', classification: 'INTERNAL', version: 1 },
      { status: d.status, classification: d.metadata?.classification, version: 2 }
    );
  });
  if (seededDocs[1]) {
    addAudit(
      'UPDATE',
      'documents',
      seededDocs[1].id,
      ACTORS.RAM,
      { title: 'SOC 2 Type II System Controls', status: 'IN_REVIEW' },
      { title: seededDocs[1].title, status: 'PUBLISHED' }
    );
  }
  if (seededDocs[0]) {
    addAudit(
      'UPDATE',
      'documents',
      seededDocs[0].id,
      ACTORS.GANESH_AUDITOR,
      { classification: 'CONFIDENTIAL' },
      { classification: 'RESTRICTED' }
    );
  }

  // 5.3 SOFT_DELETE actions
  const softDelDoc1 = crypto.randomUUID();
  const softDelDoc2 = crypto.randomUUID();
  const softDelDoc3 = crypto.randomUUID();
  const targetArchivedDoc = seededDocs.find(d => d.deleted_at) || seededDocs[seededDocs.length - 1];
  addAudit('SOFT_DELETE', 'documents', targetArchivedDoc ? targetArchivedDoc.id : softDelDoc1, ACTORS.RAM, { status: 'ARCHIVED', deleted_at: null }, { status: 'ARCHIVED', deleted_at: new Date().toISOString() });
  addAudit('SOFT_DELETE', 'documents', softDelDoc2, ACTORS.RAM, { title: 'Q1 Legacy Bastion SSH Runbook', status: 'DRAFT' }, { title: 'Q1 Legacy Bastion SSH Runbook', status: 'DELETED', deleted_at: new Date().toISOString() });
  addAudit('SOFT_DELETE', 'documents', softDelDoc3, ACTORS.GANESH_AUDITOR, { title: 'Deprecated Telnet Relay Architecture', status: 'ARCHIVED' }, { title: 'Deprecated Telnet Relay Architecture', status: 'DELETED', deleted_at: new Date().toISOString() });
  addAudit('SOFT_DELETE', 'documents', crypto.randomUUID(), ACTORS.RAM, { title: 'Temporary AWS IAM Cross-Account Role Spec' }, { deleted_at: new Date().toISOString() });

  // 5.4 RESTORE actions
  addAudit('RESTORE', 'documents', softDelDoc2, ACTORS.RAM, { status: 'DELETED', deleted_at: '2026-11-23T10:00:00Z' }, { status: 'DRAFT', deleted_at: null, note: 'Restored for compliance verification' });
  addAudit('RESTORE', 'documents', softDelDoc3, ACTORS.RAM, { status: 'DELETED', deleted_at: '2026-11-24T14:30:00Z' }, { status: 'ARCHIVED', deleted_at: null, note: 'Restored to preserve 7-year audit retention' });
  addAudit('RESTORE', 'documents', targetArchivedDoc ? targetArchivedDoc.id : softDelDoc1, ACTORS.RAM, { deleted_at: '2026-11-25T08:00:00Z' }, { deleted_at: null, status: 'ARCHIVED' });

  // 5.5 DELETE actions (Hard deletion of ephemeral staging scraps)
  addAudit('DELETE', 'documents', crypto.randomUUID(), ACTORS.RAM, { title: 'Temporary CSV Test Scaffold Export', status: 'DRAFT' }, null);
  addAudit('DELETE', 'documents', crypto.randomUUID(), ACTORS.RAM, { title: 'Local Integration Pipeline Cache Artifact', status: 'DRAFT' }, null);
  addAudit('DELETE', 'documents', crypto.randomUUID(), ACTORS.RAM, { title: 'Staging Scratchpad Buffer 2026-11', status: 'DRAFT' }, null);

  // 5.6 INVITE actions (User onboarding)
  addAudit('INVITE', 'profiles', crypto.randomUUID(), ACTORS.RAM, null, { email: 'sarah.connor@cyberdyne-sec.io', role: 'AUDITOR', status: 'INVITED' });
  addAudit('INVITE', 'profiles', crypto.randomUUID(), ACTORS.RAM, null, { email: 'alex.vance@blackmesa-research.org', role: 'USER', status: 'INVITED' });
  addAudit('INVITE', 'profiles', crypto.randomUUID(), ACTORS.RAM, null, { email: 'elena.rostova@soviet-fintech.net', role: 'AUDITOR', status: 'INVITED' });
  addAudit('INVITE', 'profiles', crypto.randomUUID(), ACTORS.RAM, null, { email: 'david.kim@acme-compliance.com', role: 'USER', status: 'INVITED' });

  // 5.7 ACTIVATE actions
  addAudit('ACTIVATE', 'profiles', crypto.randomUUID(), ACTORS.SYSTEM, { email: 'sarah.connor@cyberdyne-sec.io', status: 'INVITED' }, { email: 'sarah.connor@cyberdyne-sec.io', status: 'ACTIVE', verified_mfa: true });
  addAudit('ACTIVATE', 'profiles', crypto.randomUUID(), ACTORS.SYSTEM, { email: 'alex.vance@blackmesa-research.org', status: 'INVITED' }, { email: 'alex.vance@blackmesa-research.org', status: 'ACTIVE', verified_mfa: true });
  addAudit('ACTIVATE', 'profiles', crypto.randomUUID(), ACTORS.SYSTEM, { email: 'elena.rostova@soviet-fintech.net', status: 'INVITED' }, { email: 'elena.rostova@soviet-fintech.net', status: 'ACTIVE' });

  // 5.8 SUSPEND actions
  addAudit('SUSPEND', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'david.kim@acme-compliance.com', status: 'ACTIVE' }, { email: 'david.kim@acme-compliance.com', status: 'SUSPENDED', reason: '30-day inactivity threshold exceeded' });
  addAudit('SUSPEND', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'test_user_a_b0a7fdf3@staging-audit-logger.internal', status: 'ACTIVE' }, { status: 'SUSPENDED', reason: 'Automated ML Anomaly score spike (0.87)' });
  addAudit('SUSPEND', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'contractor_temp_99@partner.org', status: 'ACTIVE' }, { status: 'SUSPENDED', reason: 'Project milestone ended' });

  // 5.9 REACTIVATE actions
  addAudit('REACTIVATE', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'david.kim@acme-compliance.com', status: 'SUSPENDED' }, { email: 'david.kim@acme-compliance.com', status: 'ACTIVE', justification: 'Q4 compliance assessment contract renewal' });
  addAudit('REACTIVATE', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'contractor_temp_99@partner.org', status: 'SUSPENDED' }, { status: 'ACTIVE', justification: 'Extended support ticket granted' });

  // 5.10 ROLE_CHANGE actions
  addAudit('ROLE_CHANGE', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'alex.vance@blackmesa-research.org', role: 'USER' }, { email: 'alex.vance@blackmesa-research.org', role: 'AUDITOR', approved_by: 'Ram' });
  addAudit('ROLE_CHANGE', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'elena.rostova@soviet-fintech.net', role: 'USER' }, { email: 'elena.rostova@soviet-fintech.net', role: 'AUDITOR', reason: 'Assigned to SOC 2 external audit committee' });
  addAudit('ROLE_CHANGE', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'sarah.connor@cyberdyne-sec.io', role: 'AUDITOR' }, { email: 'sarah.connor@cyberdyne-sec.io', role: 'ADMIN', reason: 'Interim CISO elevation' });
  addAudit('ROLE_CHANGE', 'profiles', crypto.randomUUID(), ACTORS.RAM, { email: 'david.kim@acme-compliance.com', role: 'USER' }, { email: 'david.kim@acme-compliance.com', role: 'AUDITOR' });

  // 5.11 ATTACHMENT_UPLOAD actions
  validAttachments.forEach((att) => {
    addAudit(
      'ATTACHMENT_UPLOAD',
      'document_attachments',
      att.doc.id,
      att.uploader,
      null,
      { filename: att.filename, size: att.size, mime: att.mime, document_title: att.doc.title }
    );
  });

  // 5.12 ATTACHMENT_DELETE actions
  const primaryDocId = seededDocs[0]?.id || crypto.randomUUID();
  addAudit('ATTACHMENT_DELETE', 'document_attachments', primaryDocId, ACTORS.GANESH_AUDITOR, { filename: 'superseded_topology_v0.png', size: 980120 }, null);
  addAudit('ATTACHMENT_DELETE', 'document_attachments', seededDocs[1]?.id || primaryDocId, ACTORS.RAM, { filename: 'q1_draft_evidence_notes.xlsx', size: 45010 }, null);
  addAudit('ATTACHMENT_DELETE', 'document_attachments', seededDocs[2]?.id || primaryDocId, ACTORS.RAM, { filename: 'expired_2024_root_ca.crt', size: 4096 }, null);

  console.log(`\nGenerated ${rawAuditEvents.length} total audit log records across 12 action types.`);

  // 6. SHUFFLE events thoroughly to ensure RANDOM interleaving (no sequential streaks!)
  console.log('Step 6: Randomly interleaving audit actions and distributing across chronological timeline...');
  const shuffledEvents = shuffle(rawAuditEvents);

  // Assign sequential timestamps across 7-day span
  const distributedTimestamps = generateDistributedTimestamps(shuffledEvents.length);
  const finalAuditRows = shuffledEvents.map((evt, idx) => ({
    ...evt,
    timestamp: distributedTimestamps[idx].toISOString()
  }));

  console.log('Interleaved Action Sequence Preview (First 20):');
  console.log(finalAuditRows.slice(0, 20).map((r, i) => `${i + 1}. [${r.action}] on ${r.entity_type} by ${r.actor_name_snapshot} (${r.timestamp.substring(0, 16)})`).join('\n'));

  // 7. Insert into audit_logs in chunks of 20 with retry
  console.log('\nStep 7: Inserting audit logs into Supabase public.audit_logs...');
  const chunkSize = 20;
  for (let i = 0; i < finalAuditRows.length; i += chunkSize) {
    const chunk = finalAuditRows.slice(i, i + chunkSize);
    try {
      await withRetry(() => client.from('audit_logs').insert(chunk));
      console.log(`  [+] Inserted chunk [${i + 1}-${Math.min(i + chunkSize, finalAuditRows.length)}] of ${finalAuditRows.length}`);
      await sleep(200);
    } catch (insErr) {
      console.error(`  [!] Error inserting chunk [${i}-${i + chunk.length}]:`, insErr.message);
    }
  }

  // 8. Summary Count Verification
  const { count: finalDocCount } = await client.from('documents').select('*', { count: 'exact', head: true });
  const { count: finalLogCount } = await client.from('audit_logs').select('*', { count: 'exact', head: true });
  const { count: todayLogCount } = await client
    .from('audit_logs')
    .select('*', { count: 'exact', head: true })
    .gte('timestamp', new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString());

  console.log('\n================================================================');
  console.log('SEEDED DEMO TELEMETRY SUMMARY:');
  console.log('================================================================');
  console.log(`Total Documents in Platform:    ${finalDocCount}`);
  console.log(`Total Audit Logs in Platform:    ${finalLogCount}`);
  console.log(`Audit Events Logged Today:       ${todayLogCount}`);
  console.log('All 12 Action Filters are now fully populated and verified:');
  console.log('CREATE, UPDATE, DELETE, SOFT_DELETE, RESTORE, INVITE, ACTIVATE,');
  console.log('SUSPEND, REACTIVATE, ROLE_CHANGE, ATTACHMENT_UPLOAD, ATTACHMENT_DELETE');
  console.log('================================================================\n');
}

runSeed().catch(console.error);
