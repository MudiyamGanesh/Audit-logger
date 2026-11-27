/**
 * Compares old_data and new_data objects to calculate field-level diffs
 * @param {Object|null} oldData 
 * @param {Object|null} newData 
 * @returns {Array<{key: string, oldValue: any, newValue: any, type: 'ADDED'|'REMOVED'|'MODIFIED'|'UNCHANGED'}>}
 */
export function computeJsonDiff(oldData, newData) {
  const oldObj = oldData && typeof oldData === 'object' ? oldData : {};
  const newObj = newData && typeof newData === 'object' ? newData : {};

  const allKeys = Array.from(new Set([...Object.keys(oldObj), ...Object.keys(newObj)]));
  const diffs = [];

  for (const key of allKeys) {
    const hasOld = Object.prototype.hasOwnProperty.call(oldObj, key);
    const hasNew = Object.prototype.hasOwnProperty.call(newObj, key);

    const valOld = oldObj[key];
    const valNew = newObj[key];

    if (!hasOld && hasNew) {
      diffs.push({
        key,
        oldValue: undefined,
        newValue: valNew,
        type: 'ADDED'
      });
    } else if (hasOld && !hasNew) {
      diffs.push({
        key,
        oldValue: valOld,
        newValue: undefined,
        type: 'REMOVED'
      });
    } else {
      const strOld = JSON.stringify(valOld);
      const strNew = JSON.stringify(valNew);

      if (strOld !== strNew) {
        diffs.push({
          key,
          oldValue: valOld,
          newValue: valNew,
          type: 'MODIFIED'
        });
      } else {
        diffs.push({
          key,
          oldValue: valOld,
          newValue: valNew,
          type: 'UNCHANGED'
        });
      }
    }
  }

  return diffs;
}

/**
 * Format timestamp to friendly readable string
 */
export function formatTimestamp(isoString) {
  if (!isoString) return 'N/A';
  const date = new Date(isoString);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Generates an accessible, human-readable audit change summary
 * @param {string} action - Audit action (CREATE, UPDATE, DELETE, etc.)
 * @param {string} entityType - Entity type (documents, profiles, attachments)
 * @param {Object|null} oldData - Pre-mutation data
 * @param {Object|null} newData - Post-mutation data
 * @returns {string} Plain language explanation of mutation
 */
export function generateHumanSummary(action, entityType, oldData, newData) {
  const entity = entityType || 'record';

  switch ((action || '').toUpperCase()) {
    case 'CREATE':
    case 'DOCUMENT_CREATE':
      return `Created new ${entity} "${newData?.title || newData?.filename || 'Untitled'}".`;
    case 'UPDATE':
    case 'DOCUMENT_UPDATE': {
      const diffs = computeJsonDiff(oldData, newData).filter(d => d.type !== 'UNCHANGED');
      if (diffs.length === 0) return `Updated ${entity} with no detectable property modifications.`;
      const changedKeys = diffs.map(d => `"${d.key}"`).slice(0, 3).join(', ');
      const extra = diffs.length > 3 ? ` and ${diffs.length - 3} other fields` : '';
      return `Modified ${changedKeys}${extra} on ${entity} (Revision v${newData?.version || 'new'}).`;
    }
    case 'DELETE':
    case 'DOCUMENT_DELETE':
      return `Deleted ${entity} "${oldData?.title || oldData?.filename || 'Untitled'}".`;
    case 'ATTACHMENT_CREATE':
    case 'ATTACHMENT_UPLOAD':
      return `Uploaded attachment "${newData?.filename || oldData?.filename || 'File'}" (${(newData?.file_size || oldData?.file_size) ? Math.round((newData?.file_size || oldData?.file_size) / 1024) + ' KB' : 'stored'}).`;
    case 'ATTACHMENT_DELETE':
      return `Deleted attachment "${oldData?.filename || 'File'}".`;
    case 'INVITE':
      return `Dispatched invitation to "${newData?.email}" with role "${newData?.role || 'USER'}".`;
    case 'ACTIVATE':
      return `Account successfully activated with status ACTIVE.`;
    case 'SUSPEND':
      return `Suspended user account "${newData?.email || oldData?.email || 'User'}".`;
    case 'REACTIVATE':
      return `Reactivated user account "${newData?.email || oldData?.email || 'User'}".`;
    default:
      return `Executed ${action} on ${entity}.`;
  }
}
