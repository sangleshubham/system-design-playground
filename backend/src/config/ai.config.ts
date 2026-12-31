/**
 * Typed AI config read once from env. Absence of `DEEPSEEK_API_KEY` disables the
 * feature (`enabled: false`) rather than throwing — the playground must stay fully
 * usable without it (FR-009). The key itself is never re-exported in serialized form.
 */
export interface AiConfig {
  enabled: boolean;
  apiKey: string | undefined;
  model: string;
  deepModel: string;
  baseUrl: string;
  reasoningEffort: 'low' | 'high' | 'max';
  timeoutMs: number;
}

function readReasoningEffort(raw: string | undefined): 'low' | 'high' | 'max' {
  return raw === 'max' || raw === 'high' ? raw : 'low';
}

export function loadAiConfig(): AiConfig {
  const apiKey = process.env.DEEPSEEK_API_KEY || undefined;
  const model = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
  return {
    enabled: Boolean(apiKey),
    apiKey,
    model,
    deepModel: process.env.DEEPSEEK_DEEP_MODEL || model,
    baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
    reasoningEffort: readReasoningEffort(process.env.DEEPSEEK_REASONING_EFFORT),
    timeoutMs: Number(process.env.DEEPSEEK_TIMEOUT_MS) || 45000,
  };
}
