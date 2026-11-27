/**
 * Safely parses and normalizes any message content into a Generative UI payload
 */
export function resolveGenUiPayload(content, genUiProp) {
  let payload = null;

  if (genUiProp && typeof genUiProp === 'object') {
    payload = { ...genUiProp };
  } else if (!content) {
    return { type: 'text', content: '' };
  } else if (typeof content === 'object') {
    payload = { ...content };
  } else {
    const trimmed = String(content).trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('```json')) {
      try {
        let jsonStr = trimmed;
        if (trimmed.startsWith('```json')) {
          jsonStr = trimmed.replace(/^```json\s*/, '').replace(/\s*```$/, '');
        } else if (trimmed.startsWith('```')) {
          jsonStr = trimmed.replace(/^```\s*/, '').replace(/\s*```$/, '');
        }

        const parsed = JSON.parse(jsonStr);
        if (parsed && typeof parsed === 'object') {
          payload = parsed;
        }
      } catch (e) {
        // Fall through to text
      }
    }
    if (!payload) {
      return {
        type: 'text',
        content: trimmed.replace(/\\n/g, '\n').replace(/\r\n/g, '\n')
      };
    }
  }

  // Normalize literal \n across text fields
  if (typeof payload.content === 'string') {
    payload.content = payload.content.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
  }
  if (typeof payload.summary === 'string') {
    payload.summary = payload.summary.replace(/\\n/g, '\n').replace(/\r\n/g, '\n');
  }

  return payload;
}
