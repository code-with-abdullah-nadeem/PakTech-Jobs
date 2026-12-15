/**
 * Groq chat completions with two-key failover.
 *
 * Every AI feature goes through here. Keys come from GROQ_API_KEY and
 * GROQ_API_KEY_2. Calls alternate which key goes first so both share the load;
 * if one is rate-limited, out of quota, revoked or Groq errors, the next key is
 * tried, then the smaller model. Only a request Groq rejects as malformed stops
 * early, since retrying it elsewhere can't help.
 */

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

/** Production models on Groq's self-serve plan, best first. */
export const GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"] as const;

const TIMEOUT_MS = 25_000;

export class AiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "AiError";
  }
}

export function groqKeys(env: NodeJS.ProcessEnv = process.env): string[] {
  return [env.GROQ_API_KEY, env.GROQ_API_KEY_2]
    .map((k) => k?.trim())
    .filter((k): k is string => !!k);
}

let turn = 0;

/** Keys in the order to try them: rotate the starting key each call. */
export function keyOrder<T>(keys: T[], start: number): T[] {
  if (keys.length === 0) return keys;
  const s = ((start % keys.length) + keys.length) % keys.length;
  return [...keys.slice(s), ...keys.slice(0, s)];
}

/** Worth trying another key or model after this HTTP status? */
export function isRetryable(status: number): boolean {
  // 401/403: key revoked or wrong; 404: model gone; 408/409: transient;
  // 413: too large for this model's limits; 429: rate or quota; 5xx: Groq.
  return [401, 403, 404, 408, 409, 413, 429].includes(status) || status >= 500;
}

export interface JsonSchema {
  type: "object";
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
}

interface ChatOptions {
  system: string;
  user: string;
  /** Strict JSON schema; omit for plain text. */
  schema?: { name: string; schema: JsonSchema };
  maxTokens?: number;
  temperature?: number;
}

type Fetch = typeof fetch;

async function callOnce(key: string, model: string, opts: ChatOptions, doFetch: Fetch): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await doFetch(ENDPOINT, {
      method: "POST",
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
        temperature: opts.temperature ?? 0.4,
        max_completion_tokens: opts.maxTokens ?? 2048,
        // gpt-oss reasons before answering; low keeps replies fast.
        reasoning_effort: "low",
        ...(opts.schema
          ? { response_format: { type: "json_schema", json_schema: { name: opts.schema.name, strict: true, schema: opts.schema.schema } } }
          : {}),
      }),
    });
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      throw new AiError(`Groq ${res.status} on ${model}: ${detail}`, res.status);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new AiError(`Groq returned an empty reply on ${model}`, 502);
    return content;
  } catch (e) {
    if (e instanceof AiError) throw e;
    const aborted = e instanceof Error && e.name === "AbortError";
    throw new AiError(aborted ? `Groq timed out on ${model}` : `Groq unreachable: ${(e as Error).message}`, aborted ? 504 : 502);
  } finally {
    clearTimeout(timer);
  }
}

/** Runs a chat completion, failing over across keys and models. */
export async function groqChat(opts: ChatOptions, doFetch: Fetch = fetch, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const keys = groqKeys(env);
  if (keys.length === 0) throw new AiError("AI is not configured: set GROQ_API_KEY", 503);

  const order = keyOrder(keys, turn++);
  let last: AiError | null = null;
  for (const model of GROQ_MODELS) {
    for (const key of order) {
      try {
        return await callOnce(key, model, opts, doFetch);
      } catch (e) {
        last = e instanceof AiError ? e : new AiError(String(e), 502);
        console.warn(`[ai] ${last.message}`);
        if (!isRetryable(last.status) && last.status < 500) throw last;
      }
    }
  }
  // Every key and model failed: report rate limiting distinctly so the UI can say "try again shortly".
  throw new AiError(last?.message ?? "AI failed", last?.status === 429 ? 429 : 503);
}

/** Chat completion parsed as JSON against a strict schema. */
export async function groqJson<T>(opts: ChatOptions & { schema: { name: string; schema: JsonSchema } }, doFetch?: Fetch, env?: NodeJS.ProcessEnv): Promise<T> {
  const text = await groqChat(opts, doFetch, env);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiError("AI returned malformed JSON", 502);
  }
}

/** The response every AI route returns when the model call fails. */
export function aiErrorBody(e: unknown): { body: { error: string }; status: number } {
  const status = e instanceof AiError ? e.status : 500;
  if (status === 429) return { body: { error: "The AI is busy right now. Try again in a minute." }, status: 429 };
  if (status === 503 && e instanceof AiError && e.message.startsWith("AI is not configured")) {
    return { body: { error: "AI features are switched off on this site right now." }, status: 503 };
  }
  return { body: { error: "The AI couldn't finish that request. Try again in a moment." }, status: 502 };
}
