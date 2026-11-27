/**
 * Formats byte counts into human-readable strings (e.g. 52.4 MB)
 * @param {number} bytes 
 * @param {number} decimals 
 * @returns {string}
 */
export function formatBytes(bytes, decimals = 1) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Truncates UUIDs or hashes for readable table display (e.g. "9fe2e967...4ab0b")
 * @param {string} id 
 * @param {number} front 
 * @param {number} back 
 * @returns {string}
 */
export function truncateId(id, front = 8, back = 6) {
  if (!id || typeof id !== 'string') return '';
  if (id.length <= front + back + 3) return id;
  return `${id.substring(0, front)}...${id.substring(id.length - back)}`;
}

/**
 * Formats ISO date string to localized date
 * @param {string} isoString 
 * @returns {string}
 */
export function formatDate(isoString) {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return 'Invalid date';
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

/**
 * Formats relative time (e.g. "5m ago", "2d ago")
 * @param {string} isoString 
 * @returns {string}
 */
export function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  try {
    const d = new Date(isoString);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);

    if (diffSec < 60) return 'just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
    return formatDate(isoString);
  } catch {
    return '—';
  }
}
