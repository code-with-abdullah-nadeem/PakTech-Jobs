import { describe, it, expect, vi } from "vitest";
import { AiError, aiErrorBody, groqChat, groqJson, groqKeys, isRetryable, keyOrder } from "@/lib/ai/groq";

const env = (k1?: string, k2?: string) => ({ GROQ_API_KEY: k1, GROQ_API_KEY_2: k2 }) as unknown as NodeJS.ProcessEnv;
const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const fail = (status: number) => new Response("{}", { status });
const authOf = (init?: RequestInit) => (init?.headers as Record<string, string>).Authorization;
const modelOf = (init?: RequestInit) => JSON.parse(String(init?.body)).model as string;
const opts = { system: "s", user: "u" };

describe("groq keys", () => {
  it("reads both keys and ignores blanks", () => {
    expect(groqKeys(env("a", "b"))).toEqual(["a", "b"]);
    expect(groqKeys(env(" a ", ""))).toEqual(["a"]);
    expect(groqKeys(env())).toEqual([]);
  });

  it("rotates the starting key", () => {
    expect(keyOrder(["a", "b"], 0)).toEqual(["a", "b"]);
    expect(keyOrder(["a", "b"], 1)).toEqual(["b", "a"]);
    expect(keyOrder(["a"], 5)).toEqual(["a"]);
  });

  it("classifies statuses", () => {
    for (const s of [401, 404, 429, 500, 503]) expect(isRetryable(s)).toBe(true);
    for (const s of [400, 422]) expect(isRetryable(s)).toBe(false);
  });
});

describe("groqChat failover", () => {
  it("fails with 503 when no key is set", async () => {
    await expect(groqChat(opts, vi.fn(), env())).rejects.toMatchObject({ status: 503 });
  });

  it("moves to the second key when the first is rate-limited", async () => {
    const seen: string[] = [];
    const f = vi.fn(async (_u: unknown, init?: RequestInit) => {
      seen.push(authOf(init));
      return seen.length === 1 ? fail(429) : ok("hi");
    });
    expect(await groqChat(opts, f as never, env("k1", "k2"))).toBe("hi");
    expect(new Set(seen).size).toBe(2);
  });

  it("falls back to the smaller model when both keys fail on the large one", async () => {
    const models: string[] = [];
    const f = vi.fn(async (_u: unknown, init?: RequestInit) => {
      models.push(modelOf(init));
      return modelOf(init) === "openai/gpt-oss-120b" ? fail(503) : ok("small");
    });
    expect(await groqChat(opts, f as never, env("k1", "k2"))).toBe("small");
    expect(models).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
  });

  it("stops at once on a malformed request", async () => {
    const f = vi.fn(async () => fail(400));
    await expect(groqChat(opts, f as never, env("k1", "k2"))).rejects.toMatchObject({ status: 400 });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("reports 429 when every key and model is rate-limited", async () => {
    const f = vi.fn(async () => fail(429));
    await expect(groqChat(opts, f as never, env("k1", "k2"))).rejects.toMatchObject({ status: 429 });
    expect(f).toHaveBeenCalledTimes(4);
  });

  it("parses JSON replies and rejects malformed ones", async () => {
    const schema = { name: "x", schema: { type: "object" as const, properties: {}, required: [], additionalProperties: false as const } };
    expect(await groqJson({ ...opts, schema }, (async () => ok('{"a":1}')) as never, env("k"))).toEqual({ a: 1 });
    await expect(groqJson({ ...opts, schema }, (async () => ok("not json")) as never, env("k"))).rejects.toMatchObject({ status: 502 });
  });
});

describe("aiErrorBody", () => {
  it("maps errors to friendly messages", () => {
    expect(aiErrorBody(new AiError("x", 429)).status).toBe(429);
    expect(aiErrorBody(new AiError("AI is not configured: set GROQ_API_KEY", 503)).status).toBe(503);
    expect(aiErrorBody(new Error("boom")).status).toBe(502);
  });
});
