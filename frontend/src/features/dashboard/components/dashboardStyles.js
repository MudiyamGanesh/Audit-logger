/**
 * Dashboard Styling Constants & Helpers
 * Adheres to 9-pass Unslopping framework & DESIGN-auditlogger.md:
 * - Status indicators use colored text without filled background or decorative border.
 *   CRITICAL: red text
 *   HIGH: orange text
 *   MEDIUM: amber text
 *   LOW: neutral/blue text
 *   OPERATIONAL: green text
 *   DEGRADED: amber text
 *   UNAVAILABLE: red text
 *   UNKNOWN: neutral text
 */

export const STATUS_TEXT_COLORS = {
  // Incident / Anomaly severities
  CRITICAL: 'text-red-600 dark:text-red-400 font-semibold',
  HIGH: 'text-orange-600 dark:text-orange-400 font-medium',
  MEDIUM: 'text-amber-600 dark:text-amber-400 font-medium',
  LOW: 'text-brand-accent dark:text-brand-accent font-medium',

  // Health statuses
  OPERATIONAL: 'text-emerald-600 dark:text-emerald-400 font-medium',
  DEGRADED: 'text-amber-600 dark:text-amber-400 font-medium',
  UNAVAILABLE: 'text-red-600 dark:text-red-400 font-semibold',
  UNKNOWN: 'text-light-text-muted dark:text-dark-text-muted font-normal',

  // Incident & workflow statuses
  OPEN: 'text-brand-accent dark:text-brand-accent font-medium',
  IN_INVESTIGATION: 'text-brand-accent dark:text-brand-accent font-medium',
  CONTAINED: 'text-amber-600 dark:text-amber-400 font-medium',
  RESOLVED: 'text-light-text-muted dark:text-dark-text-muted font-normal',
  CLOSED: 'text-light-text-muted dark:text-dark-text-muted font-normal',
  DETECTED: 'text-amber-600 dark:text-amber-400 font-medium',
  RUNNING: 'text-brand-accent font-medium',
  FAILED: 'text-red-600 dark:text-red-400 font-semibold',
  COMPLETED: 'text-emerald-600 dark:text-emerald-400 font-medium',
  SUCCESS: 'text-emerald-600 dark:text-emerald-400 font-medium',
  LOGGED: 'text-light-text-secondary dark:text-dark-text-secondary font-normal',

  // Document statuses
  DRAFT: 'text-amber-600 dark:text-amber-400 font-medium',
  IN_REVIEW: 'text-brand-accent dark:text-brand-accent font-medium',
  PUBLISHED: 'text-emerald-600 dark:text-emerald-400 font-medium',
  ARCHIVED: 'text-light-text-muted dark:text-dark-text-muted font-normal'
};

export function getStatusTextColor(status) {
  if (!status) return 'text-light-text-secondary dark:text-dark-text-secondary font-normal';
  return STATUS_TEXT_COLORS[String(status).toUpperCase()] || 'text-light-text-secondary dark:text-dark-text-secondary font-normal';
}

/**
 * Truncates raw UUIDs and cleans redundant uppercase severity keywords in titles
 * e.g. "Investigate CRITICAL Anomaly on User ae9d7364-d5fc-4224-aa8c-6258f32db61f"
 *   -> "Investigate Anomaly on User ae9d7364"
 */
export function formatContextTitle(title) {
  if (!title || typeof title !== 'string') return '';
  // 1. Truncate 36-char UUIDs to 8-char prefixes
  let clean = title.replace(
    /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    (m, p1) => p1
  );
  // 2. Remove parenthesized severity: (CRITICAL), (HIGH), etc.
  clean = clean.replace(/\s*\((?:CRITICAL|HIGH|MEDIUM|LOW)\)/gi, '');
  // 3. Remove standalone uppercase severity keywords if title has remaining context
  const withoutSeverity = clean
    .replace(/\b(?:CRITICAL|HIGH|MEDIUM|LOW)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutSeverity.length > 0) {
    clean = withoutSeverity;
  }
  return clean.replace(/\s+/g, ' ').trim();
}

/**
 * Strips duplicate trailing status strings and truncates UUIDs in descriptions
 */
export function cleanDescription(desc, status) {
  if (!desc || typeof desc !== 'string') return '';
  let clean = desc.replace(
    /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    (m, p1) => p1
  );
  if (status) {
    const rawStatus = String(status).trim();
    const spacedStatus = rawStatus.replace(/_/g, ' ');
    clean = clean.replace(new RegExp('\\s*·\\s*' + rawStatus + '\\s*$', 'i'), '');
    clean = clean.replace(new RegExp('\\s*·\\s*' + spacedStatus + '\\s*$', 'i'), '');
  }
  return clean.trim();
}

/**
 * Formats actor string, shortening raw UUIDs to 8-character identifiers
 */
export function formatActor(actor) {
  if (!actor || typeof actor !== 'string') return '';
  return actor.replace(
    /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
    (m, p1) => p1
  );
}
