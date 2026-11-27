/**
 * AI Incident Investigation Text & Data Formatting Utilities
 *
 * Implements sanitization, UUID stripping, minimal wording,
 * and plain-English presentation rules for Section 9 & 10.
 */

/**
 * Clean summary text:
 * Extracts hypothesis, eliminates user IDs/UUIDs, strips technical metrics and spans,
 * and returns a brief, clean view of what actually happened.
 */
export function cleanSummaryText(text) {
  if (!text || typeof text !== 'string') return 'AI forensic investigation completed.';

  let cleaned = text.trim();

  // If text contains "Hypothesis:", extract what's after "Hypothesis:"
  if (/Hypothesis:\s*/i.test(cleaned)) {
    cleaned = cleaned.split(/Hypothesis:\s*/i)[1] || cleaned;
  }

  // Strip trailing metrics: "(Confidence: ...)", "Analyzed X evidence records...", "Verified X factual finding(s)..."
  cleaned = cleaned.replace(/\s*\(Confidence:?\s*[\d.]+%\s*\)/gi, '');
  cleaned = cleaned.replace(/\s*Analyzed\s+\d+\s+evidence records.*$/gi, '');
  cleaned = cleaned.replace(/\s*Verified\s+\d+\s+factual finding.*$/gi, '');

  // Strip raw UUIDs or replace them with readable phrases
  cleaned = cleaned.replace(/\(ID:\s*[0-9a-fA-F-]+\)/gi, '');
  cleaned = cleaned.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, 'user account');
  cleaned = cleaned.replace(/User\s+user account/gi, 'user account');
  cleaned = cleaned.replace(/user\s+user account/gi, 'user account');

  // Strip prefix boilerplate like "Automated AI investigation for incident '...' classified as ... with ... severity."
  cleaned = cleaned.replace(/^Automated AI investigation for incident\s+.*?classified as\s+\w+\s+with\s+\w+\s+severity\.\s*/gi, '');

  // Strip any time span mentions like "over a 111779.3s span"
  cleaned = cleaned.replace(/\s*over a \d+(\.\d+)?s span/gi, '');

  cleaned = cleaned.replace(/\s{2,}/g, ' ').trim();
  cleaned = cleaned.replace(/\s*\.+$/, '').trim();
  if (cleaned) {
    cleaned += '.';
  }

  return cleaned || 'Suspicious activity detected across audit records requiring operator review.';
}

/**
 * Clean possible cause:
 * Keeps strictly the probable cause, strips raw user IDs, UUIDs, and network loopbacks like (::1).
 */
export function cleanPossibleCause(text) {
  if (!text || typeof text !== 'string') return null;

  let cleaned = text.trim();

  // Strip prefixes like "Root Cause Analysis:", "Possible Root Cause:", "Possible Cause:"
  cleaned = cleaned.replace(/^(Root Cause Analysis|Possible Root Cause|Possible Cause|Root Cause):\s*/i, '');

  // Replace technical loopbacks / IPs
  cleaned = cleaned.replace(/loopback address\s*\([^)]*\)/gi, 'local workstation');
  cleaned = cleaned.replace(/\([^)]*::1[^)]*\)/gi, '');

  // Strip parenthetical UUIDs / truncated hashes like (ae9d7364-...) or (ae9d7364-d5fc...)
  cleaned = cleaned.replace(/\s*\([^)]*[0-9a-fA-F-]{6,}[^)]*\)/g, '');

  // Strip standalone full UUIDs
  cleaned = cleaned.replace(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g, 'user account');

  // Clean double spaces and punctuation spacing
  cleaned = cleaned.replace(/\s{2,}/g, ' ');
  cleaned = cleaned.replace(/\s+([,.])/g, '$1');
  cleaned = cleaned.replace(/-\s*either/gi, '—either');

  return cleaned.trim();
}

/**
 * Clean incident title:
 * Formats lengthy 36-character UUIDs into compact user labels.
 */
export function cleanIncidentTitle(title) {
  if (!title || typeof title !== 'string') return 'Security Incident';
  return title.replace(
    /User\s+[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/gi,
    (match) => {
      const parts = match.split(/\s+/);
      return `User (${parts[1].slice(0, 8)}...)`;
    }
  );
}

/**
 * Resolves the initiating source of an investigation (e.g. ML Anomaly Escalation or Manual Audit)
 */
export function getInvestigationSource(inc) {
  if (!inc) return 'Audit Log';
  if (inc.metadata?.source_anomaly_id) {
    return 'ML Anomaly Escalation';
  }
  if (inc.metadata?.origin === 'agent' || inc.metadata?.source === 'ai_agent') {
    return 'AI Agent';
  }
  if (inc.category) {
    const formatted = inc.category.replace(/_/g, ' ').toLowerCase();
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }
  return 'Manual Audit';
}

/**
 * Computes investigation status metrics from backend incident records
 */
export function computeInvestigationMetrics(incidents = []) {
  const total = incidents.length;
  let running = 0;
  let completed = 0;
  let open = 0;
  let failed = 0;

  for (const inc of incidents) {
    const status = inc.status?.toUpperCase();
    const hasReports = Array.isArray(inc.reports) && inc.reports.length > 0;

    if (status === 'IN_INVESTIGATION') {
      running++;
    } else if (status === 'RESOLVED' || status === 'CLOSED' || status === 'CONTAINED' || hasReports) {
      completed++;
    } else if (status === 'FAILED') {
      failed++;
    } else {
      open++;
    }
  }

  return { total, running, completed, open, failed };
}

export function filterFindingsTokens(tokens) {
  if (!Array.isArray(tokens)) return [];
  const result = [];
  let skipping = false;

  for (const token of tokens) {
    if (token.type === 'heading') {
      const text = token.text || '';
      // Exclude technical metadata sections, timelines, and uncertainties from Key Findings
      if (/Scope|Methodology|Investigation Details|Timeline|Chronological|Uncertainties|Gaps/i.test(text)) {
        skipping = true;
        continue;
      }
      // If it's a "Confirmed Findings" or "Verified Factual Findings" heading, skip redundant subhead
      if (/Verified|Confirmed|Findings/i.test(text)) {
        skipping = false;
        continue;
      }
      skipping = false;
    }

    if (!skipping) {
      result.push(token);
    }
  }
  return result;
}
