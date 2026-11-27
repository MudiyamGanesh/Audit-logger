const { computeTextDiff } = require('../../src/utils/diff');

describe('Utils: computeTextDiff', () => {
  it('detects identical text content with zero changes', () => {
    const text = 'Line 1\nLine 2\nLine 3';
    const diff = computeTextDiff(text, text);

    expect(diff.isIdentical).toBe(true);
    expect(diff.stats.addedLines).toBe(0);
    expect(diff.stats.removedLines).toBe(0);
    expect(diff.stats.unchangedLines).toBe(3);
    expect(diff.stats.totalChanges).toBe(0);
  });

  it('detects line additions correctly', () => {
    const oldText = 'Line 1\nLine 2';
    const newText = 'Line 1\nLine 2\nLine 3\nLine 4';
    const diff = computeTextDiff(oldText, newText);

    expect(diff.isIdentical).toBe(false);
    expect(diff.stats.addedLines).toBe(2);
    expect(diff.stats.removedLines).toBe(0);
    expect(diff.stats.unchangedLines).toBe(2);
  });

  it('detects line removals correctly', () => {
    const oldText = 'Line 1\nLine 2\nLine 3';
    const newText = 'Line 1';
    const diff = computeTextDiff(oldText, newText);

    expect(diff.isIdentical).toBe(false);
    expect(diff.stats.removedLines).toBe(2);
    expect(diff.stats.unchangedLines).toBe(1);
  });

  it('detects line modifications correctly', () => {
    const oldText = 'Title: Old\nBody: Hello';
    const newText = 'Title: New\nBody: Hello';
    const diff = computeTextDiff(oldText, newText);

    expect(diff.isIdentical).toBe(false);
    expect(diff.stats.totalChanges).toBeGreaterThan(0);
    const hasAdded = diff.changes.some(c => c.type === 'added' && c.line === 'Title: New');
    const hasRemoved = diff.changes.some(c => c.type === 'removed' && c.line === 'Title: Old');
    expect(hasAdded).toBe(true);
    expect(hasRemoved).toBe(true);
  });

  it('handles empty strings gracefully', () => {
    const diff = computeTextDiff('', '');
    expect(diff.isIdentical).toBe(true);
    expect(diff.stats.totalChanges).toBe(0);
  });
});
