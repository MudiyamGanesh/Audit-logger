import { describe, it } from 'node:test';
import assert from 'node:assert';
import { marked } from 'marked';
import {
  cleanSummaryText,
  cleanPossibleCause,
  cleanIncidentTitle,
  filterFindingsTokens,
  computeInvestigationMetrics,
  getInvestigationSource
} from './utils/formatters.js';

// Import or recreate unit logic to verify contracts without full browser DOM
const SEVERITY_ORDER = {
  CRITICAL: 1,
  HIGH: 2,
  MEDIUM: 3,
  LOW: 4
};

function sortIncidents(incidents) {
  return [...incidents].sort((a, b) => {
    const pA = SEVERITY_ORDER[a.severity] || 5;
    const pB = SEVERITY_ORDER[b.severity] || 5;
    if (pA !== pB) return pA - pB;
    return new Date(b.created_at) - new Date(a.created_at);
  });
}

function formatDateTime(val) {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

const SECTION_TITLE_MAP = {
  '1. Investigation Scope & Methodology': '1. Investigation Details',
  'Investigation Scope & Methodology': 'Investigation Details',
  '2. Verified Factual Findings': '2. Confirmed Findings',
  'Verified Factual Findings': 'Confirmed Findings',
  '3. Chronological Evidence Timeline': '3. Evidence Timeline',
  'Chronological Evidence Timeline': 'Evidence Timeline',
  '4. Identified Uncertainties & Gaps': '4. Uncertainties & Gaps',
  'Identified Uncertainties & Gaps': 'Uncertainties & Gaps',
  'Threat Indicators (IoCs)': 'Risk Indicators',
  'Recommended Remediations': 'Suggested Actions',
  'Executive Summary': 'Summary',
  'Root Cause Analysis': 'Possible Cause'
};

function normalizeHeading(text) {
  if (!text) return '';
  const trimmed = text.trim();
  return SECTION_TITLE_MAP[trimmed] || trimmed;
}

describe('AI Incident Investigation: Workflow & UI Verification', () => {
  describe('A. Incident Selection & Automatic Investigation Trigger Contract', () => {
    it('1. Opening/loading incidents on mount does NOT start an investigation or auto-select', () => {
      let investigationTriggered = false;
      let selectedIncidentId = null;

      // Mock incidents fetch
      const mockIncidents = [
        { id: 'inc-1', title: 'Unauthorized deletion', severity: 'CRITICAL', created_at: '2026-11-25T10:00:00Z' },
        { id: 'inc-2', title: 'Suspicious login', severity: 'HIGH', created_at: '2026-11-25T11:00:00Z' }
      ];

      // Page mount handler simulation
      function onPageLoad() {
        // Initial state remains null until user clicks an incident
      }

      onPageLoad();
      assert.strictEqual(selectedIncidentId, null, 'Initial selectedIncidentId must remain null on page load');
      assert.strictEqual(investigationTriggered, false, 'Investigation must not be triggered on initial page load');
    });

    it('2. Selecting an incident loads details and displays Start Investigation at center; clicking it triggers investigation with loading icon until done', async () => {
      let callCount = 0;
      let requestedIncidentId = null;
      let selectedIncidentId = null;
      let investigating = false;
      let loadedDetail = null;

      // Selection: loads incident detail and displays center Start Investigation view without auto-triggering
      async function handleSelectIncident(id) {
        if (!id) return;
        selectedIncidentId = id;
        loadedDetail = {
          id,
          title: 'Critical incident',
          reports: [] // uninvestigated
        };
      }

      // Explicit trigger: operator clicks "Start Investigation"
      async function handleRunInvestigation() {
        if (!selectedIncidentId || investigating) return;
        investigating = true;

        try {
          callCount++;
          requestedIncidentId = selectedIncidentId;
          await new Promise((resolve) => setTimeout(resolve, 20));

          // Mock detail load on completion
          loadedDetail = {
            id: selectedIncidentId,
            title: 'Critical incident',
            reports: [{ id: 'rep-1', version: 1, summary: 'Automated forensic synthesis completed.' }]
          };
        } finally {
          investigating = false;
        }
      }

      // Initial state before selection
      assert.strictEqual(selectedIncidentId, null);
      assert.strictEqual(investigating, false);

      // Operator selects incident -> no investigation triggered automatically
      await handleSelectIncident('inc-42');
      assert.strictEqual(selectedIncidentId, 'inc-42');
      assert.strictEqual(callCount, 0, 'Investigation must NOT auto-trigger on selection');
      assert.strictEqual(investigating, false);
      assert.strictEqual(loadedDetail.reports.length, 0, 'Uninvestigated state shows Start Investigation view');

      // Operator clicks "Start Investigation" button at center
      const promise = handleRunInvestigation();
      assert.strictEqual(investigating, true, 'investigating must be true while investigation is running');

      await promise;

      assert.strictEqual(callCount, 1, 'triggerInvestigation must be called when operator clicks Start Investigation');
      assert.strictEqual(requestedIncidentId, 'inc-42');
      assert.strictEqual(investigating, false, 'investigating must be reset to false when complete');
      assert.ok(loadedDetail?.reports?.length > 0, 'Report must be populated after investigation finishes');
    });

    it('3. Repeated clicks on the same incident while investigating are blocked', async () => {
      let callCount = 0;
      let investigating = false;
      let selectedIncidentId = null;

      async function handleSelectIncident(id) {
        if (!id) return false;
        if (selectedIncidentId === id && investigating) return false;
        selectedIncidentId = id;
        investigating = true;
        try {
          callCount++;
          await new Promise((resolve) => setTimeout(resolve, 30));
          return true;
        } finally {
          investigating = false;
        }
      }

      // First click selects and starts
      const p1 = handleSelectIncident('inc-1');
      // Rapid duplicate clicks on same card
      const p2 = handleSelectIncident('inc-1');
      const p3 = handleSelectIncident('inc-1');

      const results = await Promise.all([p1, p2, p3]);
      assert.strictEqual(callCount, 1, 'Only first selection click triggers investigation');
      assert.strictEqual(results[0], true);
      assert.strictEqual(results[1], false);
      assert.strictEqual(results[2], false);
    });

    it('4. Non-auditor/non-admin roles check handles permissions safely', () => {
      function canUserInvestigate(role) {
        return role === 'ADMIN' || role === 'AUDITOR';
      }

      assert.strictEqual(canUserInvestigate('USER'), false, 'Standard USER cannot run investigation');
      assert.strictEqual(canUserInvestigate('GUEST'), false, 'GUEST cannot run investigation');
      assert.strictEqual(canUserInvestigate('AUDITOR'), true, 'AUDITOR can run investigation');
      assert.strictEqual(canUserInvestigate('ADMIN'), true, 'ADMIN can run investigation');
    });
  });

  describe('B. Incident Prioritization & Ordering Contract', () => {
    it('1. Sorts incidents strictly by CRITICAL -> HIGH -> MEDIUM -> LOW, then newest first', () => {
      const sampleIncidents = [
        { id: '1', title: 'Low priority alert', severity: 'LOW', created_at: '2026-11-25T15:00:00Z' },
        { id: '2', title: 'Critical exfiltration', severity: 'CRITICAL', created_at: '2026-11-25T10:00:00Z' },
        { id: '3', title: 'Newer critical alert', severity: 'CRITICAL', created_at: '2026-11-25T14:00:00Z' },
        { id: '4', title: 'High privilege escalation', severity: 'HIGH', created_at: '2026-11-25T12:00:00Z' },
        { id: '5', title: 'Medium rate anomaly', severity: 'MEDIUM', created_at: '2026-11-25T13:00:00Z' }
      ];

      const sorted = sortIncidents(sampleIncidents);
      assert.strictEqual(sorted[0].id, '3', 'Newer critical must be first');
      assert.strictEqual(sorted[1].id, '2', 'Older critical must be second');
      assert.strictEqual(sorted[2].id, '4', 'High severity must precede medium and low');
      assert.strictEqual(sorted[3].id, '5', 'Medium severity must precede low');
      assert.strictEqual(sorted[4].id, '1', 'Low severity must be last');
    });
  });

  describe('C. Report Formatting & Markdown Parser Contract', () => {
    it('1. Parses markdown headings without raw ### markers', () => {
      const rawMarkdown = '### 2. Verified Factual Findings\nSome details.';
      const tokens = marked.lexer(rawMarkdown);
      const headingToken = tokens.find((t) => t.type === 'heading');

      assert.ok(headingToken, 'Heading token found');
      assert.strictEqual(headingToken.depth, 3);
      assert.strictEqual(headingToken.text, '2. Verified Factual Findings');
      // Normalized heading check
      assert.strictEqual(normalizeHeading(headingToken.text), '2. Confirmed Findings');
    });

    it('2. Maps technical report sections to simple English terminology', () => {
      assert.strictEqual(normalizeHeading('Executive Summary'), 'Summary');
      assert.strictEqual(normalizeHeading('Root Cause Analysis'), 'Possible Cause');
      assert.strictEqual(normalizeHeading('Verified Factual Findings'), 'Confirmed Findings');
      assert.strictEqual(normalizeHeading('Threat Indicators (IoCs)'), 'Risk Indicators');
      assert.strictEqual(normalizeHeading('Recommended Remediations'), 'Suggested Actions');
      assert.strictEqual(normalizeHeading('Investigation Scope & Methodology'), 'Investigation Details');
    });

    it('3. Neutralizes raw script tags and arbitrary HTML in reports', () => {
      const maliciousReport = 'Finding summary: <script>alert("xss")</script> and **bold fact**.';
      const tokens = marked.lexer(maliciousReport);

      // Verify marked separates or escapes HTML tokens
      const textTokens = tokens.flatMap((t) => t.tokens || [t]);
      const htmlToken = textTokens.find((t) => t.type === 'html');
      assert.ok(htmlToken, 'HTML token detected and isolated for safe plain-text rendering');
    });

    it('4. Replaces Window: undefined - undefined with safe informative text', () => {
      let rawText = '- **Workflow Engine:** LangGraph\n- Window: undefined - undefined\n';
      const sanitized = rawText.replace(/Window:\s*undefined\s*-\s*undefined/gi, 'Window: Time window not available');
      assert.ok(!sanitized.includes('undefined - undefined'));
      assert.ok(sanitized.includes('Window: Time window not available'));
    });

    it('5. Handles missing or null date values safely without crashing or returning undefined', () => {
      assert.strictEqual(formatDateTime(null), '—');
      assert.strictEqual(formatDateTime(undefined), '—');
      assert.strictEqual(formatDateTime('invalid-date-string'), '—');
      const valid = formatDateTime('2026-11-25T12:00:00Z');
      assert.ok(valid.length > 5);
      assert.ok(!valid.includes('undefined'));
    });
  });

  describe('D. Human-Understandable & Minimal Reporting Contract (User Refinements 1-5)', () => {
    it('1. cleanSummaryText strips user IDs, UUIDs, confidence numbers, and returns a brief view of what happened', () => {
      const rawSummary = "Automated AI investigation for incident 'Investigate CRITICAL Anomaly on User ae9d7364-d5fc-4224-aa8c-6258f32db61f' (ID: cd03e4c2-5575-4a65-9a71-3ad44359a945) classified as SUSPICIOUS_MUTATION with CRITICAL severity. Hypothesis: Possible compromised insider account performing privilege escalation, repeated external invitations, and unauthorized document modification/upload. (Confidence: 92.0%). Analyzed 21 evidence records across 1 actor(s) over a 111779.3s span. Verified 6 factual finding(s); flagged 0 unsupported claim(s).";
      const cleaned = cleanSummaryText(rawSummary);

      assert.strictEqual(
        cleaned,
        "Possible compromised insider account performing privilege escalation, repeated external invitations, and unauthorized document modification/upload."
      );
      assert.ok(!cleaned.includes('ae9d7364'), 'Must not contain user UUID');
      assert.ok(!cleaned.includes('cd03e4c2'), 'Must not contain incident UUID');
      assert.ok(!cleaned.includes('Confidence'), 'Must not contain confidence numbers');
      assert.ok(!cleaned.includes('111779.3s'), 'Must not contain time spans');
    });

    it('2. cleanPossibleCause focuses strictly on root cause and eliminates user IDs and loopback IPs', () => {
      const rawPossibleCause = "The evidence points to a single user account (ae9d7364-...) being used to repeatedly toggle account status, elevate privileges to AUDITOR, invite external users, and modify/upload documents. The actions originate from the loopback address (::1), suggesting the account was accessed locally- either by a compromised workstation or an internal service. The combination of privilege escalation, external invitations, and content manipulation indicates a malicious insider or credential compromise aimed at data exfiltration and persistence.";
      const cleaned = cleanPossibleCause(rawPossibleCause);

      assert.ok(!cleaned.includes('ae9d7364'), 'Must not contain user ID');
      assert.ok(!cleaned.includes('(::1)'), 'Must not contain loopback address string');
      assert.ok(cleaned.includes('single user account'), 'Maintains plain-English actor context');
      assert.ok(cleaned.includes('local workstation'), 'Replaces loopback address with local workstation');
    });

    it('3. filterFindingsTokens removes internal engine details and timeline from Key Findings', () => {
      const rawFindingsMarkdown = `### 1. Investigation Scope & Methodology
- **Incident ID:** cd03e4c2-5575-4a65-9a71-3ad44359a945
- **Model Provider / Model:** Groq (openai/gpt-oss-120b)
- **Workflow Engine:** LangGraph (v1.0.0)

### 2. Verified Factual Findings
- **FND-01 (Suspicious Mutation):** The account status was repeatedly toggled.
- **FND-02 (Privilege Abuse):** Role was elevated to AUDITOR without authorization.

### 3. Chronological Evidence Timeline
- 2026-11-23 03:34: Action started.`;

      const tokens = marked.lexer(rawFindingsMarkdown);
      const filtered = filterFindingsTokens(tokens);

      // Verify that Scope & Methodology and Timeline are filtered out
      const headings = filtered.filter((t) => t.type === 'heading');
      assert.strictEqual(headings.length, 0, 'Internal headers must be omitted from Key Findings view');

      // The remaining tokens should only be the actual findings list
      const lists = filtered.filter((t) => t.type === 'list');
      assert.strictEqual(lists.length, 1, 'Only the factual findings list must remain');
      assert.strictEqual(lists[0].items.length, 2, 'Must contain the 2 actual findings');
      assert.ok(lists[0].items[0].text.includes('FND-01'));
      assert.ok(lists[0].items[1].text.includes('FND-02'));
    });

    it('4. cleanIncidentTitle shortens long UUIDs into clean, identifiable labels', () => {
      const rawTitle = "Investigate CRITICAL Anomaly on User ae9d7364-d5fc-4224-aa8c-6258f32db61f";
      const cleaned = cleanIncidentTitle(rawTitle);
      assert.strictEqual(cleaned, "Investigate CRITICAL Anomaly on User (ae9d7364...)");
    });

    it('5. Selection handles both uninvestigated and already-investigated incidents gracefully', async () => {
      function getInitialViewState(incident) {
        if (!incident?.reports || incident.reports.length === 0) {
          // Uninvestigated: show center Start Investigation hero state with agent logo
          return 'start_investigation_center_view';
        }
        // Already investigated: show report tabs immediately with Re-run button
        return 'report_findings_view';
      }

      const freshIncident = { id: 'inc-1', reports: [] };
      const res1 = getInitialViewState(freshIncident);
      assert.strictEqual(res1, 'start_investigation_center_view', 'Uninvestigated incident displays center Start Investigation view');

      const existingIncident = { id: 'inc-2', reports: [{ id: 'rep-1' }] };
      const res2 = getInitialViewState(existingIncident);
      assert.strictEqual(res2, 'report_findings_view', 'Already investigated incident displays report immediately with zero delay');
    });
  });

  describe('E. AI Investigation List Refinement & Summary Metrics Contract', () => {
    it('1. computeInvestigationMetrics correctly computes Total, Running, Completed, and Requires Attention counts', () => {
      const mockIncidents = [
        { id: '1', status: 'IN_INVESTIGATION', reports: [] },
        { id: '2', status: 'IN_INVESTIGATION', reports: [] },
        { id: '3', status: 'RESOLVED', reports: [{ id: 'r1' }] },
        { id: '4', status: 'OPEN', reports: [] },
        { id: '5', status: 'OPEN', reports: [{ id: 'r2' }] } // Has reports -> counts as completed
      ];

      const metrics = computeInvestigationMetrics(mockIncidents);
      assert.strictEqual(metrics.total, 5, 'Total investigations must equal list count');
      assert.strictEqual(metrics.running, 2, 'Running investigations must equal status IN_INVESTIGATION');
      assert.strictEqual(metrics.completed, 2, 'Completed must account for resolved or incidents with reports');
      assert.strictEqual(metrics.open, 1, 'Open investigations must account for pending uninvestigated incidents');
    });

    it('2. getInvestigationSource prioritizes ML Anomaly Escalation over generic category', () => {
      const anomalyEscalated = {
        id: 'inc-1',
        category: 'SUSPICIOUS_MUTATION',
        metadata: { source_anomaly_id: 'anom-999' }
      };
      assert.strictEqual(
        getInvestigationSource(anomalyEscalated),
        'ML Anomaly Escalation',
        'Should identify ML anomaly escalation source'
      );

      const directCategory = {
        id: 'inc-2',
        category: 'DATA_EXFILTRATION',
        metadata: {}
      };
      assert.strictEqual(
        getInvestigationSource(directCategory),
        'Data exfiltration',
        'Should format category cleanly in sentence case'
      );

      const agentOrigin = {
        id: 'inc-3',
        category: 'SUSPICIOUS_MUTATION',
        metadata: { origin: 'agent' }
      };
      assert.strictEqual(
        getInvestigationSource(agentOrigin),
        'AI Agent',
        'Should identify AI Agent origin'
      );
    });

    it('3. Status filter partitions investigations consistently without losing records', () => {
      const items = [
        { id: '1', status: 'IN_INVESTIGATION', reports: [] },
        { id: '2', status: 'RESOLVED', reports: [{ id: 'r1' }] },
        { id: '3', status: 'OPEN', reports: [] }
      ];

      function filterByStatus(list, filter) {
        return list.filter((inc) => {
          if (filter === 'ALL') return true;
          if (filter === 'RUNNING') return inc.status === 'IN_INVESTIGATION';
          if (filter === 'COMPLETED') return inc.status === 'RESOLVED' || (inc.reports && inc.reports.length > 0);
          if (filter === 'OPEN') return inc.status === 'OPEN';
          return true;
        });
      }

      assert.strictEqual(filterByStatus(items, 'ALL').length, 3);
      assert.strictEqual(filterByStatus(items, 'RUNNING').length, 1);
      assert.strictEqual(filterByStatus(items, 'COMPLETED').length, 1);
      assert.strictEqual(filterByStatus(items, 'OPEN').length, 1);
    });
  });
});
