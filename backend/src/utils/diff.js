/**
 * Structured Text Diff Utility
 * 
 * Provides structured line-by-line comparison between two text contents
 * without external dependencies.
 */

/**
 * Computes a structured delta between two versions of text
 * 
 * @param {string} [oldText=''] - Previous text content
 * @param {string} [newText=''] - Updated text content
 * @returns {object} Structured diff object
 */
function computeTextDiff(oldText = '', newText = '') {
  const oldLines = (oldText || '').split(/\r?\n/);
  const newLines = (newText || '').split(/\r?\n/);

  const changes = [];
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  // Simple and robust LCS / line-matching algorithm
  const maxLines = Math.max(oldLines.length, newLines.length);
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);

  let i = 0;
  let j = 0;

  while (i < oldLines.length || j < newLines.length) {
    if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
      changes.push({
        type: 'unchanged',
        line: oldLines[i],
        oldLineNumber: i + 1,
        newLineNumber: j + 1
      });
      unchangedCount++;
      i++;
      j++;
    } else if (j < newLines.length && (!oldSet.has(newLines[j]) || i >= oldLines.length)) {
      changes.push({
        type: 'added',
        line: newLines[j],
        newLineNumber: j + 1
      });
      addedCount++;
      j++;
    } else if (i < oldLines.length && (!newSet.has(oldLines[i]) || j >= newLines.length)) {
      changes.push({
        type: 'removed',
        line: oldLines[i],
        oldLineNumber: i + 1
      });
      removedCount++;
      i++;
    } else {
      // Both lines modified
      if (i < oldLines.length) {
        changes.push({
          type: 'removed',
          line: oldLines[i],
          oldLineNumber: i + 1
        });
        removedCount++;
        i++;
      }
      if (j < newLines.length) {
        changes.push({
          type: 'added',
          line: newLines[j],
          newLineNumber: j + 1
        });
        addedCount++;
        j++;
      }
    }
  }

  return {
    isIdentical: oldText === newText,
    stats: {
      addedLines: addedCount,
      removedLines: removedCount,
      unchangedLines: unchangedCount,
      totalChanges: addedCount + removedCount
    },
    changes
  };
}

module.exports = {
  computeTextDiff
};
