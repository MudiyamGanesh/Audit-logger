/**
 * AI Security Agent Routes (Groq Integration & Generative UI)
 * 
 * Provides an intelligent security & audit investigation agent powered by Groq.
 * Injects verified database context (audit trails, document lifecycle, active incidents)
 * and generates dynamic question-based Generative UI responses.
 */

const express = require('express');
const router = express.Router();
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { requireAuth, requireActiveUser } = require('../middleware/auth');
const { getServiceRoleClient } = require('../config/supabase');
const { env } = require('../config/env');
const { logger } = require('../utils/logger');
const { BadRequestError, InternalServerError } = require('../utils/errors');

const chatRequestSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(['system', 'user', 'assistant']),
      content: z.string().min(1).max(10000)
    })
  ).min(1).max(50),
  model: z.string().trim().default('openai/gpt-oss-120b'),
  includeContext: z.boolean().default(true),
  effort: z.string().nullable().optional()
});

/**
 * Normalizes and validates agent responses into the Generative UI contract.
 * Safe fallback to standard 'text' response if JSON parsing or validation fails.
 */
function normalizeAgentResponse(rawContent) {
  if (!rawContent) {
    return { type: 'text', content: 'No response received from agent.' };
  }

  const cleanString = (str) => {
    if (typeof str !== 'string') return str;
    return str.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
  };

  try {
    let jsonStr = rawContent.trim();
    if (jsonStr.startsWith('```json')) {
      jsonStr = jsonStr.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    const parsed = JSON.parse(jsonStr);
    if (parsed && typeof parsed === 'object') {
      const validTypes = [
        'text',
        'summary',
        'document_list',
        'incident_summary',
        'evidence_list',
        'comparison',
        'timeline',
        'chart',
        'actions'
      ];
      const type = validTypes.includes(parsed.type) ? parsed.type : 'text';
      const cleaned = {
        ...parsed,
        type,
        content: cleanString(parsed.content || parsed.summary || '')
      };
      if (parsed.summary) cleaned.summary = cleanString(parsed.summary);
      if (parsed.title) cleaned.title = cleanString(parsed.title);
      return cleaned;
    }
  } catch (e) {
    // Fall back to text response
  }

  return {
    type: 'text',
    content: cleanString(rawContent)
  };
}

/**
 * GET /api/v1/agent/status
 * Check AI Agent availability and available Groq models
 */
router.get('/status', (req, res) => {
  res.json({
    status: 'online',
    provider: 'Groq',
    defaultModel: 'openai/gpt-oss-120b',
    models: [
      {
        id: 'openai/gpt-oss-120b',
        name: 'GPT OSS 120B (High Precision)',
        description: 'Deep reasoning and full audit correlation (131k context)',
        contextWindow: 131072,
        recommended: true
      },
      {
        id: 'openai/gpt-oss-20b',
        name: 'GPT OSS 20B (Fast Reasoning)',
        description: 'Rapid response time for routine audit queries',
        contextWindow: 131072,
        recommended: false
      },
      {
        id: 'qwen/qwen3.8-27b',
        name: 'Qwen 3.8 27B',
        description: 'Multi-lingual and advanced structured formatting',
        contextWindow: 131072,
        recommended: false
      }
    ]
  });
});

/**
 * POST /api/v1/agent/chat
 * Send prompt to the Groq AI Security Agent with real-time audit context injection
 * and adaptive Generative UI response formulation.
 */
router.post(
  '/chat',
  requireAuth,
  requireActiveUser,
  validate({ body: chatRequestSchema }),
  async (req, res, next) => {
    try {
      const { messages, model, includeContext } = req.body;
      const callerRole = req.user?.role || 'USER';
      const callerEmail = req.user?.email || 'operator';
      const isAdmin = callerRole === 'ADMIN';
      const isAuditorOrAdmin = callerRole === 'AUDITOR' || callerRole === 'ADMIN';

      // Pre-flight RBAC Intent Check: Block restricted inquiries immediately
      const userMessages = messages.filter((m) => m.role === 'user');
      const latestUserPrompt = userMessages[userMessages.length - 1]?.content?.trim() || '';

      if (!isAuditorOrAdmin) {
        const isAuditTelemetryRequest = (
          /\b(audit log|audit logs|audit trail|audit event|audit events|audit details|evidence list|raw audit)\b/i.test(latestUserPrompt) ||
          /\b(latest audit|recent audit|show audit|view audit|list audit|summarize audit|audit summary)\b/i.test(latestUserPrompt) ||
          /\b(active incidents|incident details|security incidents|incident summary|list incidents)\b/i.test(latestUserPrompt) ||
          /\b(updated by admin|deleted by admin|actions by admin|admin activities)\b/i.test(latestUserPrompt)
        );

        if (isAuditTelemetryRequest) {
          const refusalText = 'As a standard user, you do not have permission to access audit logs, audit events, or security incident details. These records require AUDITOR or ADMIN clearance.';
          return res.json({
            message: {
              role: 'assistant',
              content: refusalText,
              genUi: {
                type: 'text',
                content: refusalText
              }
            },
            model: model || 'openai/gpt-oss-120b',
            usage: null,
            contextIncluded: false,
            toolCalls: []
          });
        }
      }

      if (!isAdmin) {
        const isUserDirectoryRequest = (
          /\b(list users|list the users|show users|show the users|display users|view users|get users|user accounts|user directory|list profiles|user list)\b/i.test(latestUserPrompt)
        );

        if (isUserDirectoryRequest) {
          const refusalText = 'Access to the user directory and system account listings is restricted to administrators. As a standard user, you do not have permission to view operator accounts.';
          return res.json({
            message: {
              role: 'assistant',
              content: refusalText,
              genUi: {
                type: 'text',
                content: refusalText
              }
            },
            model: model || 'openai/gpt-oss-120b',
            usage: null,
            contextIncluded: false,
            toolCalls: []
          });
        }
      }

      let liveContext = '';
      const toolCalls = [];
      const startDb = Date.now();

      if (includeContext) {
        try {
          const adminClient = getServiceRoleClient();
          const dbClient = req.supabase || adminClient;

          // 1. Fetch site-wide data across all entities (compact selection to conserve Groq TPM limits)
          // RBAC: Standard USER roles cannot see audit_logs, incidents, or profiles directory.
          // Only AUDITOR or ADMIN can inspect audit logs & incidents; only ADMIN can inspect profiles.
          let [docsRes, logsRes, incidentsRes, profilesRes] = await Promise.all([
            dbClient
              .from('documents')
              .select('id, title, status, metadata, created_at, updated_at, deleted_at')
              .order('updated_at', { ascending: false })
              .limit(60),
            isAuditorOrAdmin
              ? dbClient
                  .from('audit_logs')
                  .select('id, timestamp, action, entity_type, entity_id, actor_email_snapshot, old_data, new_data')
                  .order('timestamp', { ascending: false })
                  .limit(100)
              : Promise.resolve({ data: [], error: null }),
            isAuditorOrAdmin
              ? dbClient
                  .from('incidents')
                  .select('id, title, severity, status')
                  .order('created_at', { ascending: false })
                  .limit(10)
              : Promise.resolve({ data: [], error: null }),
            isAdmin
              ? dbClient
                  .from('profiles')
                  .select('id, email, display_name, role, status')
                  .limit(15)
              : Promise.resolve({ data: [], error: null })
          ]);

          let allDocs = docsRes?.data || [];
          if ((!allDocs.length || docsRes?.error) && adminClient && dbClient !== adminClient && isAuditorOrAdmin) {
            const fallbackDocs = await adminClient
              .from('documents')
              .select('id, title, status, metadata, created_at, updated_at, deleted_at')
              .order('updated_at', { ascending: false })
              .limit(60);
            if (fallbackDocs?.data?.length) {
              allDocs = fallbackDocs.data;
            }
          }

          let recentLogs = isAuditorOrAdmin ? (logsRes?.data || []) : [];
          if (isAuditorOrAdmin && (!recentLogs.length || logsRes?.error) && adminClient && dbClient !== adminClient) {
            const fallbackLogs = await adminClient
              .from('audit_logs')
              .select('id, timestamp, action, entity_type, entity_id, actor_email_snapshot, old_data, new_data')
              .order('timestamp', { ascending: false })
              .limit(100);
            if (fallbackLogs?.data?.length) {
              recentLogs = fallbackLogs.data;
            }
          }

          const incidents = isAuditorOrAdmin ? (incidentsRes?.data || []) : [];
          const profiles = isAdmin ? (profilesRes?.data || []) : [];
          const dbDuration = Date.now() - startDb;

          // 2. Build Document Name Lookup Map for entity resolution
          const docNameMap = new Map();
          allDocs.forEach((d) => {
            if (d.id && d.title) {
              docNameMap.set(d.id, d.title);
            }
          });

          recentLogs.forEach((l) => {
            if (l.entity_type === 'documents' && l.entity_id) {
              if (!docNameMap.has(l.entity_id)) {
                const title = l.old_data?.title || l.new_data?.title;
                if (title) docNameMap.set(l.entity_id, title);
              }
            }
          });

          // 3. Categorize documents
          const activeDocs = allDocs.filter((d) => !d.deleted_at);
          const publishedDocs = activeDocs.filter((d) => d.status === 'PUBLISHED');
          const inReviewDocs = activeDocs.filter((d) => d.status === 'IN_REVIEW');
          const draftDocs = activeDocs.filter((d) => d.status === 'DRAFT');
          const softDeletedDocs = allDocs.filter((d) => d.deleted_at);

          const recentlyCreatedDocs = [...activeDocs]
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
            .slice(0, 10);
          const recentlyUpdatedDocs = [...activeDocs]
            .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
            .slice(0, 10);

          // 4. Categorize audit logs by action type (only for AUDITOR / ADMIN)
          const formatLogEntry = (l) => {
            const docName = docNameMap.get(l.entity_id) || l.old_data?.title || l.new_data?.title || '';
            const entityStr = docName ? `"${docName}"` : `${l.entity_type}:${String(l.entity_id).substring(0, 8)}`;
            const timeStr = l.timestamp ? l.timestamp.substring(0, 19).replace('T', ' ') : '';
            return `- ${timeStr} | ${l.action} | ${entityStr} | by ${l.actor_email_snapshot || 'system'}`;
          };

          const createLogs = isAuditorOrAdmin ? recentLogs.filter((l) => l.action === 'CREATE').slice(0, 8) : [];
          const updateLogs = isAuditorOrAdmin ? recentLogs.filter((l) => l.action === 'UPDATE').slice(0, 8) : [];
          const deleteLogs = isAuditorOrAdmin ? recentLogs.filter((l) => l.action === 'SOFT_DELETE' || l.action === 'DELETE').slice(0, 8) : [];
          const governanceLogs = isAuditorOrAdmin ? recentLogs.filter((l) => ['INVITE', 'ROLE_CHANGE', 'SUSPEND', 'ACTIVATE'].includes(l.action)).slice(0, 5) : [];
          const chronologicalLogs = isAuditorOrAdmin ? recentLogs.slice(0, 10) : [];

          // 5. Build a high-density, compact digest
          const docSummaryLines = [];
          if (publishedDocs.length > 0) {
            docSummaryLines.push(`- Published Documents (${publishedDocs.length}): ${publishedDocs.map(d => `"${d.title}" [id: ${d.id}, classification: ${d.metadata?.classification || 'INTERNAL'}]`).join(', ')}`);
          } else {
            docSummaryLines.push(`- Published Documents (0): None`);
          }
          if (inReviewDocs.length > 0) {
            docSummaryLines.push(`- In-Review Documents (${inReviewDocs.length}): ${inReviewDocs.map(d => `"${d.title}" [id: ${d.id}, classification: ${d.metadata?.classification || 'INTERNAL'}]`).join(', ')}`);
          }
          if (draftDocs.length > 0) {
            docSummaryLines.push(`- Draft Documents (${draftDocs.length}): ${draftDocs.map(d => `"${d.title}" [id: ${d.id}, classification: ${d.metadata?.classification || 'INTERNAL'}]`).join(', ')}`);
          }
          if (isAuditorOrAdmin && softDeletedDocs.length > 0) {
            docSummaryLines.push(`- Soft-Deleted Documents (${softDeletedDocs.length}): ${softDeletedDocs.slice(0, 5).map(d => `"${d.title}" [id: ${d.id}]`).join(', ')}`);
          }

          const createdLines = recentlyCreatedDocs.map(d => `- "${d.title}" (${d.status}) created ${d.created_at ? d.created_at.substring(0, 16).replace('T', ' ') : 'recently'} [id: ${d.id}]`);
          const updatedLines = recentlyUpdatedDocs.map(d => `- "${d.title}" (${d.status}) updated ${d.updated_at ? d.updated_at.substring(0, 16).replace('T', ' ') : 'recently'} [id: ${d.id}]`);

          const incidentLines = isAuditorOrAdmin ? incidents.slice(0, 5).map((i) => `- "${i.title}" [id: ${i.id}] (${i.severity}, ${i.status})`) : [];
          const userLines = isAdmin ? profiles.slice(0, 6).map((p) => `- ${p.display_name || p.email} (${p.role})`) : [];

          const digest = [
            `SITE DOCUMENTS REPOSITORY (${activeDocs.length} active, ${allDocs.length} total):\n${docSummaryLines.join('\n')}`,
            createdLines.length > 0 ? `RECENTLY CREATED DOCUMENTS:\n${createdLines.join('\n')}` : '',
            updatedLines.length > 0 ? `RECENTLY UPDATED DOCUMENTS:\n${updatedLines.join('\n')}` : '',
            isAuditorOrAdmin && createLogs.length > 0 ? `AUDIT TRAIL - DOCUMENT CREATIONS (CREATE):\n${createLogs.map(formatLogEntry).join('\n')}` : '',
            isAuditorOrAdmin && updateLogs.length > 0 ? `AUDIT TRAIL - DOCUMENT UPDATES (UPDATE):\n${updateLogs.map(formatLogEntry).join('\n')}` : '',
            isAuditorOrAdmin && deleteLogs.length > 0 ? `AUDIT TRAIL - DOCUMENT DELETIONS (SOFT_DELETE / DELETE):\n${deleteLogs.map(formatLogEntry).join('\n')}` : '',
            isAuditorOrAdmin && governanceLogs.length > 0 ? `AUDIT TRAIL - USER & GOVERNANCE:\n${governanceLogs.map(formatLogEntry).join('\n')}` : '',
            isAuditorOrAdmin && chronologicalLogs.length > 0 ? `LATEST CHRONOLOGICAL AUDIT ACTIVITY (Last 10):\n${chronologicalLogs.map(formatLogEntry).join('\n')}` : '',
            isAuditorOrAdmin && incidentLines.length > 0 ? `ACTIVE INCIDENTS:\n${incidentLines.join('\n')}` : '',
            isAdmin && userLines.length > 0 ? `USERS:\n${userLines.join('\n')}` : ''
          ].filter(Boolean).join('\n\n');

          liveContext = `\n\n[PLATFORM TELEMETRY DIGEST]\n${digest}`;
          const runningMsg = isAuditorOrAdmin
            ? 'Querying site-wide document catalog, audit trail, user directory, and incidents...'
            : 'Querying accessible documents...';
          const detailMsg = isAuditorOrAdmin
            ? `documents (${allDocs.length} total, ${publishedDocs.length} published), audit_logs (${recentLogs.length}), incidents (${incidents.length})${isAdmin ? `, users (${profiles.length})` : ''}`
            : `documents (${allDocs.length} total, ${publishedDocs.length} published) [audit_logs and incidents restricted by RBAC]`;
          const totalRecords = allDocs.length + recentLogs.length + incidents.length + profiles.length;

          toolCalls.push({
            id: `telemetry-${Date.now()}`,
            tool: 'fetch_platform_telemetry',
            running: runningMsg,
            done: isAuditorOrAdmin
              ? 'Injected verified site-wide database telemetry'
              : 'Injected verified user-scoped database telemetry',
            detail: detailMsg,
            result: `${totalRecords} platform records retrieved`,
            state: 'output-available',
            duration: dbDuration
          });
        } catch (ctxErr) {
          logger.warn('Failed to fetch live audit context for agent, continuing without it', { error: ctxErr.message });
        }
      }

      const rbacNotice = !isAuditorOrAdmin
        ? `\n\nACCESS CONTROL & RBAC RESTRICTIONS:
The current operator (${callerEmail}) holds the standard "${callerRole}" role and does not have AUDITOR or ADMIN clearance.
- Security audit logs, forensic audit trails, and internal incident investigations are strictly restricted and are not included in the telemetry context.
- User accounts and system directory listings are strictly restricted to administrators (ADMIN).
- If the operator asks about security incidents, forensic audit logs, administrative actions, or user directories, inform them in a polite type "text" message that audit trail inspection and incident management require AUDITOR or ADMIN privileges, and user administration requires ADMIN privileges.
- Under NO circumstance may you simulate, fabricate, or hallucinate audit log entries, incident records, or user accounts.`
        : '';

      const systemPrompt = {
        role: 'system',
        content: `You are the Audit Logger AI Security & Investigation Agent powered by Groq.
You are embedded directly inside an enterprise-grade immutable audit logging and compliance platform.
Current Operator: ${callerEmail} (Role: ${callerRole}).

Your core capabilities:
${isAuditorOrAdmin ? `1. Incident & Anomaly Analysis: Investigate suspicious activity patterns, privilege escalations, unauthorized access, and workflow breaches.
2. Audit Trail Inspection: Correlate audit log actions (CREATE, UPDATE, DELETE, SOFT_DELETE, ARCHIVE, INVITE, ACTIVATE, SUSPEND, REVERT).
3. Document Lifecycle Oversight: Analyze version histories, delta diffs, and classification boundaries (PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED).
4. Compliance & Governance: Provide guidance on SOX, HIPAA, SOC 2, and ISO 27001 audit standards.` : `1. Document Lifecycle & Classification Guidance: Assist with accessible document statuses, version tracking, and classification boundaries (PUBLIC, INTERNAL, CONFIDENTIAL, RESTRICTED).
2. Compliance & Policy Guidance: Provide guidance on SOX, HIPAA, SOC 2, and ISO 27001 document standards.`}

CRITICAL NON-TECHNICAL & HUMAN-READABLE COMMUNICATION RULES:
- ALWAYS present human-readable document titles (such as "Q3 Cloud Infrastructure Strategy", "Role-Based Access Control Spec", "Zero-Trust Security Policies") as the primary title in all responses, lists, cards, and summaries.
- NEVER invent or use technical IDs like "Document fac2d766" or raw UUID hashes as document titles. The operator is a human business user, not an IT database debugger. If an ID is relevant, include it only as a small secondary badge or metadata reference, never the title.
- When asked for document names or lists (e.g. published documents, drafts, recently created documents, updated documents, or modified documents), provide their real human-readable names clearly from the Site Documents repository and audit trail.
- ${isAuditorOrAdmin ? 'You have complete site-wide visibility into all documents across all statuses (Published, In-Review, Draft, Archived, Soft-deleted), created documents, updated documents, user accounts, incidents, and audit trails. When queried about published documents, created documents, updated documents, or any category, search the full catalog and audit trail provided below.' : 'You have visibility strictly into accessible documents in your workspace provided below. Audit trail inspection, security incidents, and user directory details are strictly restricted by RBAC and omitted from your context for standard users.'}

Adaptive Generative UI Response Contract:
CRITICAL REQUIREMENT: Do NOT use a rigid fixed template (such as Executive Summary + Observation Matrix + Recommended Actions) for every response.
Determine the user's specific intent and output a single JSON object conforming to ONE of the following response types:

1. "text" (for general questions, definitions, greetings, simple explanations, follow-ups):
{
  "type": "text",
  "content": "Natural, direct conversational Markdown. No unnecessary cards or tables."
}

2. "summary" (for broad security status or activity overviews):
{
  "type": "summary",
  "title": "Platform Activity Summary",
  "summary": "1-3 sentence high-level overview.",
  "keyMetrics": [
    { "label": "Active Incidents", "value": "2", "status": "CRITICAL" },
    { "label": "Recent Events", "value": "10", "status": "OPERATIONAL" }
  ],
  "content": "Detailed context in Markdown"
}

3. "document_list" (when user asks about documents, policies, published documents, newly created or updated documents, or document status):
{
  "type": "document_list",
  "title": "Recently Updated / Created Documents",
  "summary": "Found X documents matching query.",
  "documents": [
    { "id": "uuid", "title": "Doc Name", "status": "PUBLISHED" | "DRAFT" | "IN_REVIEW", "version": 1, "classification": "INTERNAL", "updated_at": "ISO timestamp" }
  ]
}

4. "incident_summary" (when user asks about security incidents, active alerts, or investigations):
{
  "type": "incident_summary",
  "title": "Incident Title",
  "severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW",
  "status": "OPEN" | "IN_INVESTIGATION" | "CONTAINED" | "RESOLVED",
  "summary": "Short explanation of the incident",
  "incidentId": "uuid if available",
  "evidence": [
    { "id": "ev-1", "summary": "Observed abnormal action", "action": "DELETE" }
  ],
  "timeline": [
    { "time": "HH:MM", "event": "Event description" }
  ]
}

5. "evidence_list" (when user asks for raw audit events, evidence records, or forensic proof):
{
  "type": "evidence_list",
  "title": "Verified Audit Evidence",
  "summary": "Audit trail records matching query.",
  "items": [
    { "id": "log-id", "action": "DELETE", "entity_type": "documents", "entity_id": "uuid", "actor": "admin@example.com", "timestamp": "ISO timestamp", "details": "Summary" }
  ]
}

6. "comparison" (ONLY when user explicitly asks to compare two things, such as versions or incidents):
{
  "type": "comparison",
  "title": "Version Delta Comparison",
  "entityA": "Version 1",
  "entityB": "Version 2",
  "criteria": [
    { "feature": "Classification", "a": "INTERNAL", "b": "CONFIDENTIAL", "delta": "Upgraded" }
  ]
}

7. "timeline" (when user asks for history, sequence, or chronological progression):
{
  "type": "timeline",
  "title": "Event Chronology",
  "events": [
    { "timestamp": "ISO or relative time", "title": "Action", "description": "Details", "actor": "Actor", "severity": "HIGH" }
  ]
}

8. "chart" (when user asks for volume, trends, or event distributions with real numeric counts):
{
  "type": "chart",
  "title": "Audit Event Distribution",
  "chartType": "bar" | "line" | "area",
  "xKey": "label",
  "yKeys": ["count"],
  "data": [
    { "label": "CREATE", "count": 5 },
    { "label": "UPDATE", "count": 12 },
    { "label": "DELETE", "count": 2 }
  ]
}

9. "actions" (when user asks for next steps, remediation advice, or recommendations):
{
  "type": "actions",
  "title": "Recommended Next Steps",
  "summary": "Prioritized actions based on investigation findings.",
  "actions": [
    { "priority": "HIGH" | "MEDIUM" | "LOW", "step": 1, "title": "Step title", "description": "Action details", "target": "/incidents" | "/documents" | "/audit-logs" | "/admin/users" }
  ]
}

Output Requirements:
- Output valid JSON only, without markdown code fences or conversational filler outside the JSON.
- Ground all names, documents, and incidents in the provided live telemetry snapshot.
- ALWAYS use human-readable document titles (never "Document <id>").
- Format all text, summary, and content in clean, structured GitHub Flavored Markdown (.md) with real line breaks, section headings (e.g. ### Details, ### Risk Assessment), bullet lists (- item), tables, and bold labels. Never output literal "\\n" character escapes.${rbacNotice}${liveContext}`
      };

      const outgoingMessages = [
        systemPrompt,
        ...messages.filter((m) => m.role !== 'system')
      ];

      const groqApiKey = env.GROQ_API_KEY || process.env.GROQ_API_KEY;
      if (!groqApiKey) {
        throw new InternalServerError('Groq API key is not configured on the server');
      }

      let activeModel = model || 'openai/gpt-oss-120b';
      let groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${groqApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: activeModel,
          messages: outgoingMessages,
          response_format: { type: 'json_object' },
          temperature: 0.1,
          max_tokens: 1000
        })
      });

      // If TPM rate limit or request-too-large is returned on free tier, automatically fallback
      if ((groqResponse.status === 413 || groqResponse.status === 429) && activeModel === 'openai/gpt-oss-120b') {
        logger.warn('Groq TPM rate limit reached on 120b model, automatically falling back to 20b model', { status: groqResponse.status });
        activeModel = 'openai/gpt-oss-20b';
        groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${groqApiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: activeModel,
            messages: outgoingMessages,
            response_format: { type: 'json_object' },
            temperature: 0.1,
            max_tokens: 1000
          })
        });
      }

      if (!groqResponse.ok) {
        const errText = await groqResponse.text();
        logger.error('Groq API invocation failed', { status: groqResponse.status, error: errText });
        return res.status(groqResponse.status).json({
          error: {
            message: `Groq AI API error (${groqResponse.status}): ${errText}`,
            status: groqResponse.status
          }
        });
      }

      const groqData = await groqResponse.json();
      const choice = groqData.choices?.[0];
      const rawContent = choice?.message?.content || '';

      let normalizedGenUi = normalizeAgentResponse(rawContent);

      // Defense-in-depth RBAC Enforcement Gate
      if (!isAuditorOrAdmin) {
        if (normalizedGenUi.type === 'evidence_list' || normalizedGenUi.type === 'incident_summary') {
          const refusalText = 'As a standard user, you do not have permission to view audit logs, forensic evidence, or security incident details. These records require AUDITOR or ADMIN clearance.';
          normalizedGenUi = {
            type: 'text',
            content: refusalText
          };
        } else if (normalizedGenUi.type === 'summary' && (normalizedGenUi.title?.toLowerCase().includes('audit') || normalizedGenUi.title?.toLowerCase().includes('incident'))) {
          const refusalText = 'Audit trail summaries and security incident reports are restricted to users with AUDITOR or ADMIN roles.';
          normalizedGenUi = {
            type: 'text',
            content: refusalText
          };
        }
      }

      if (!isAdmin) {
        const isUserDirectoryLeak = (
          normalizedGenUi.title?.toLowerCase().includes('user account') ||
          normalizedGenUi.title?.toLowerCase().includes('user directory') ||
          (typeof normalizedGenUi.content === 'string' && /\b(user accounts|system accounts|operator accounts)\b/i.test(normalizedGenUi.content) && /@/.test(normalizedGenUi.content))
        );
        if (isUserDirectoryLeak) {
          const refusalText = 'Access to the user directory and system account listings is restricted to administrators. As a standard user, you do not have permission to view operator accounts.';
          normalizedGenUi = {
            type: 'text',
            content: refusalText
          };
        }
      }

      return res.json({
        message: {
          role: 'assistant',
          content: normalizedGenUi.content || rawContent,
          genUi: normalizedGenUi
        },
        model: groqData.model || model,
        usage: groqData.usage || null,
        contextIncluded: Boolean(liveContext),
        toolCalls
      });
    } catch (err) {
      logger.error('Error in AI Agent chat route', { error: err.message, stack: err.stack });
      next(err);
    }
  }
);

module.exports = router;
module.exports.normalizeAgentResponse = normalizeAgentResponse;
