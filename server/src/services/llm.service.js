// Gateway to free LLM providers for Schedule Copilot. Every provider speaks the OpenAI chat-completions
// format, so plain fetch is enough (no SDK). Providers are tried in LLM_PROVIDER_ORDER; one that times out,
// errors, rate-limits or returns unusable JSON hands over to the next. A provider without a key is skipped.
// Never log keys or prompt text: prompts may contain a student's own words.
import { AppError } from '../utils/errors.js';

const PROVIDERS = {
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    keyVar: 'GROQ_API_KEY', modelVar: 'GROQ_MODEL', defaultModel: 'openai/gpt-oss-20b',
    extra: { reasoning_effort: 'low' },
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyVar: 'GEMINI_API_KEY', modelVar: 'GEMINI_MODEL', defaultModel: 'gemini-2.5-flash',
    extra: { reasoning_effort: 'low' },
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    keyVar: 'OPENROUTER_API_KEY', modelVar: 'OPENROUTER_MODEL', defaultModel: 'openrouter/free',
    headers: { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'GUC Scheduling' },
    extra: { reasoning: { effort: 'low', exclude: true } },
  },
};
const DEFAULT_ORDER = ['groq', 'gemini', 'openrouter'];
const DEFAULT_TIMEOUT_MS = 15000;
// The default models think before answering, and that hidden reasoning counts against max_tokens. Reasoning
// is asked to stay low, and this headroom stops it from using up the budget meant for the JSON answer.
const REASONING_HEADROOM_TOKENS = 1536;

export const UNAVAILABLE_MESSAGE = 'The AI assistant is unavailable right now. You can continue without it.';

// Configured providers in the order they should be tried.
export function configuredProviders(env = process.env) {
  const order = (env.LLM_PROVIDER_ORDER || DEFAULT_ORDER.join(','))
    .split(',').map((name) => name.trim().toLowerCase()).filter((name) => PROVIDERS[name]);
  return [...new Set(order)].filter((name) => env[PROVIDERS[name].keyVar]?.trim()).map((name) => ({
    name,
    ...PROVIDERS[name],
    apiKey: env[PROVIDERS[name].keyVar].trim(),
    model: env[PROVIDERS[name].modelVar]?.trim() || PROVIDERS[name].defaultModel,
  }));
}

// Parses a model's reply as one JSON object; falls back to the outermost {...} when the model wrapped it in text.
export function parseJsonReply(content) {
  if (typeof content !== 'string' || !content.trim()) return null;
  const attempt = (text) => {
    try {
      const value = JSON.parse(text);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch { return null; }
  };
  const direct = attempt(content.trim());
  if (direct) return direct;
  const start = content.indexOf('{');
  const end = content.lastIndexOf('}');
  return start >= 0 && end > start ? attempt(content.slice(start, end + 1)) : null;
}

class ProviderFailure extends Error {}

async function callProvider(provider, { system, user, maxTokens, temperature }) {
  const timeoutMs = Number(process.env.LLM_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  let response;
  try {
    response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provider.apiKey}`, ...provider.headers },
      body: JSON.stringify({
        model: provider.model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        temperature,
        max_tokens: maxTokens + REASONING_HEADROOM_TOKENS,
        response_format: { type: 'json_object' },
        ...provider.extra,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new ProviderFailure(error?.name === 'TimeoutError' ? `timed out after ${timeoutMs} ms` : 'network error');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    // The provider's error code only (never its message, which can echo the prompt).
    const code = body?.error?.code ?? body?.[0]?.error?.status ?? body?.error?.status;
    throw new ProviderFailure(`HTTP ${response.status}${typeof code === 'string' ? ` (${code})` : ''}`);
  }
  const choice = body?.choices?.[0];
  const data = parseJsonReply(choice?.message?.content);
  if (!data) throw new ProviderFailure(choice?.finish_reason === 'length' ? 'ran out of tokens before answering' : 'reply was not a JSON object');
  return data;
}

// `validate(data)` may return a checked value or throw; a reply that fails it hands over to the next provider.
async function tryProviders(providers, { validate, ...request }) {
  for (const provider of providers) {
    const started = Date.now();
    try {
      const raw = await callProvider(provider, request);
      let data = raw;
      if (validate) {
        try { data = validate(raw); } catch { throw new ProviderFailure('reply failed the server checks'); }
      }
      return { data, provider: provider.name, model: provider.model, latencyMs: Date.now() - started };
    } catch (error) {
      if (!(error instanceof ProviderFailure)) throw error;
      console.warn(`[llm] ${provider.name} failed: ${error.message}`);
    }
  }
  throw new AppError(UNAVAILABLE_MESSAGE, 503);
}

// Sends one system + user prompt and returns { data, provider, model, latencyMs }, where data is the parsed
// JSON object (or what `validate` returned for it). Throws a 503 AppError when no provider is configured or
// every provider failed or gave a reply that `validate` rejected.
export async function completeJson({ system, user, maxTokens = 900, temperature = 0.2, validate }) {
  return tryProviders(configuredProviders(), { system, user, maxTokens, temperature, validate });
}

// The same call against one named provider (used by scripts/checkLlm.js to test each key).
export async function completeJsonWith(name, { system, user, maxTokens = 200, temperature = 0 }) {
  const provider = configuredProviders().find((item) => item.name === name);
  if (!provider) throw new AppError(`${name} is not configured.`, 503);
  return tryProviders([provider], { system, user, maxTokens, temperature });
}

// In-memory sliding-window limit per user and bucket, so a free quota cannot be burnt by one person.
const usage = new Map();
export function rateLimit(userId, bucket, perHour, now = Date.now()) {
  const key = `${bucket}:${userId}`;
  const recent = (usage.get(key) ?? []).filter((time) => now - time < 60 * 60 * 1000);
  if (recent.length >= perHour) {
    usage.set(key, recent);
    throw new AppError('You have used the AI assistant a lot in the last hour. Try again in a few minutes.', 429);
  }
  recent.push(now);
  usage.set(key, recent);
}

export function resetRateLimits() {
  usage.clear();
}
