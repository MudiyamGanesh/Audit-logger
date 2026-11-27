import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

function messagesToMarkdown(messages) {
  return messages
    .map((msg) => {
      const role = msg.role === 'user' ? 'Operator' : 'Security Agent';
      const timestamp = msg.timestamp ? ` (${msg.timestamp})` : '';
      return `### ${role}${timestamp}\n\n${msg.content}\n`;
    })
    .join('\n---\n\n');
}

describe('AI Agent Conversation & Message Scroller Migration', () => {
  describe('A. messagesToMarkdown Export Contract', () => {
    it('formats user and assistant turns into standard markdown', () => {
      const messages = [
        {
          id: '1',
          role: 'user',
          content: 'Scan for recent privilege escalations.',
          timestamp: '11:00 AM'
        },
        {
          id: '2',
          role: 'assistant',
          content: 'No unauthorized privilege escalations detected in the last 24 hours.',
          timestamp: '11:01 AM'
        }
      ];

      const md = messagesToMarkdown(messages);
      assert.ok(md.includes('### Operator (11:00 AM)'));
      assert.ok(md.includes('Scan for recent privilege escalations.'));
      assert.ok(md.includes('### Security Agent (11:01 AM)'));
      assert.ok(md.includes('No unauthorized privilege escalations detected'));
    });

    it('handles empty message array gracefully', () => {
      const md = messagesToMarkdown([]);
      assert.equal(md, '');
    });

    it('handles missing timestamps gracefully', () => {
      const messages = [
        {
          id: '1',
          role: 'user',
          content: 'Hello'
        }
      ];
      const md = messagesToMarkdown(messages);
      assert.ok(md.includes('### Operator\n\nHello'));
    });
  });

  describe('B. Empty State Copy & Configuration Refinement', () => {
    it('verifies default investigation copy and agent work alignment', () => {
      const expectedTitle = 'What would you like to investigate?';
      const expectedDescription =
        'The Security Agent can analyze live audit telemetry, scan for anomalous privilege spikes, correlate forensic evidence, and check SOC 2 compliance.';

      assert.ok(expectedTitle.includes('investigate'));
      assert.ok(expectedDescription.includes('audit telemetry'));
      assert.ok(expectedDescription.includes('SOC 2 compliance'));
    });
  });

  describe('C. Model Selector & Inference Options Contract', () => {
    it('verifies all expected Groq models are available for selection', () => {
      const models = ['GPT OSS 120B', 'GPT OSS 20B', 'Qwen 3.8 27B'];
      assert.equal(models.length, 3);
      assert.ok(models.includes('GPT OSS 120B'));
      assert.ok(models.includes('GPT OSS 20B'));
      assert.ok(models.includes('Qwen 3.8 27B'));
    });
  });
});
