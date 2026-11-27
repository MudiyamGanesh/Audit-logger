import { apiRequest } from '../../../api/client';

/**
 * Maps Kokonut UI model display names to Groq model IDs
 */
export const MODEL_MAP = {
  'GPT OSS 120B': 'openai/gpt-oss-120b',
  'GPT OSS 20B': 'openai/gpt-oss-20b',
  'Qwen 3.8 27B': 'qwen/qwen3.8-27b',
  'openai/gpt-oss-120b': 'openai/gpt-oss-120b',
  'openai/gpt-oss-20b': 'openai/gpt-oss-20b',
  'qwen/qwen3.8-27b': 'qwen/qwen3.8-27b'
};

/**
 * Checks AI Agent backend status and available models
 */
export async function getAgentStatus() {
  try {
    return await apiRequest('/agent/status');
  } catch (err) {
    return {
      status: 'offline',
      provider: 'Backend Proxy',
      defaultModel: 'openai/gpt-oss-120b'
    };
  }
}

/**
 * Sends conversation messages to Groq AI Agent strictly via authenticated backend proxy
 * @param {Object} params
 * @param {Array<{role: string, content: string}>} params.messages
 * @param {string} [params.model]
 * @param {boolean} [params.includeContext=true]
 * @param {string|null} [params.effort]
 * @param {AbortSignal} [params.signal]
 */
export async function sendAgentChat({ messages, model = 'openai/gpt-oss-120b', includeContext = true, effort = null, signal }) {
  const targetModel = MODEL_MAP[model] || model;

  const data = await apiRequest('/agent/chat', {
    method: 'POST',
    body: JSON.stringify({
      messages,
      model: targetModel,
      includeContext,
      effort
    }),
    signal
  });

  return {
    message: data.message,
    model: data.model,
    contextIncluded: data.contextIncluded,
    toolCalls: data.toolCalls || [],
    provider: 'Backend Telemetry Proxy (Groq)'
  };
}
