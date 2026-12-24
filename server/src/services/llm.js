import { config } from '../config.js';

export const llmEnabled = () => Boolean(config.llm.apiKey);

export async function complete({ system, user, maxTokens = 200, temperature = 0, timeoutMs = 8000 }) {
  const res = await fetch(`${config.llm.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.llm.apiKey}` },
    body: JSON.stringify({
      model: config.llm.model,
      temperature,
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`LLM request failed (${res.status})`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() ?? '';
}
