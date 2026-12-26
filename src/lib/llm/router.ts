import { TwiggyError } from "@/lib/errors";

export type LlmProvider = "gemini" | "groq";

export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LlmToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
  /** Preserved for Gemini 3.x multi-turn function calling */
  thoughtSignature?: string;
}

export type LlmMessage =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: LlmToolCall[] }
  | { role: "tool"; toolCallId: string; name: string; content: string };

export interface LlmCallResult {
  content: string;
  toolCalls: LlmToolCall[];
  provider: LlmProvider;
  model: string;
  keyLabel: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  estimatedCostUsd: number;
}

interface PoolKey {
  provider: LlmProvider;
  key: string;
  label: string;
  cooldownUntil: number;
  requestsServed: number;
  failureCount: number;
}

interface ProviderPool {
  provider: LlmProvider;
  keys: PoolKey[];
  cursor: number;
  model: string;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

// Approximate public token pricing per 1M tokens (USD) for honest eval cost reporting
const PRICING_PER_M: Record<LlmProvider, { input: number; output: number }> = {
  gemini: { input: 0.3, output: 2.5 },
  groq: { input: 0.59, output: 0.79 },
};

function parseKeyList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\n,;]+/)
    .map((k) => k.trim().replace(/^["']|["']$/g, ""))
    .filter((k) => k.length > 0 && !k.startsWith("your_"));
}

function resolveProviderOrder(): LlmProvider[] {
  // User preference: Gemini first (better tool-calling & reasoning), Groq fallback.
  // If LLM_PROVIDERS explicitly lists both, honor that order; if only "groq" is set
  // in an old .env while GEMINI_API_KEY is also present, put gemini first so we
  // prefer Gemini as requested.
  const raw = (process.env.LLM_PROVIDERS ?? "").toLowerCase();
  const parsed = raw
    .split(/[\s,]+/)
    .map((p) => p.trim())
    .filter((p): p is LlmProvider => p === "gemini" || p === "groq");

  const hasGeminiKeys =
    parseKeyList(process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY).length > 0;
  const hasGroqKeys =
    parseKeyList(process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY).length > 0;

  if (parsed.length >= 2) {
    return [...new Set(parsed)];
  }
  const order: LlmProvider[] = [];
  if (hasGeminiKeys) order.push("gemini");
  if (hasGroqKeys) order.push("groq");
  if (order.length === 0) return parsed.length ? parsed : ["gemini", "groq"];
  return order;
}

class CircularLlmRouter {
  private pools = new Map<LlmProvider, ProviderPool>();
  private initialized = false;

  private ensureInitialized() {
    if (this.initialized) return;
    this.initialized = true;

    const geminiKeys = parseKeyList(
      process.env.GEMINI_API_KEYS || process.env.GEMINI_API_KEY
    );
    const groqKeys = parseKeyList(
      process.env.GROQ_API_KEYS || process.env.GROQ_API_KEY
    );

    const startOffset = Math.floor(Date.now() / 1000);

    this.pools.set("gemini", {
      provider: "gemini",
      model: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
      cursor: geminiKeys.length > 0 ? startOffset % geminiKeys.length : 0,
      keys: geminiKeys.map((key, idx) => ({
        provider: "gemini",
        key,
        label: `gemini#${idx + 1}`,
        cooldownUntil: 0,
        requestsServed: 0,
        failureCount: 0,
      })),
    });

    this.pools.set("groq", {
      provider: "groq",
      model: process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL,
      cursor: groqKeys.length > 0 ? startOffset % groqKeys.length : 0,
      keys: groqKeys.map((key, idx) => ({
        provider: "groq",
        key,
        label: `groq#${idx + 1}`,
        cooldownUntil: 0,
        requestsServed: 0,
        failureCount: 0,
      })),
    });
  }

  /** Reset internal pools (useful for unit tests). */
  resetForTests(config?: {
    geminiKeys?: string[];
    groqKeys?: string[];
    geminiModel?: string;
    groqModel?: string;
  }) {
    this.initialized = true;
    this.pools.set("gemini", {
      provider: "gemini",
      model: config?.geminiModel ?? DEFAULT_GEMINI_MODEL,
      cursor: 0,
      keys: (config?.geminiKeys ?? []).map((key, idx) => ({
        provider: "gemini",
        key,
        label: `gemini#${idx + 1}`,
        cooldownUntil: 0,
        requestsServed: 0,
        failureCount: 0,
      })),
    });
    this.pools.set("groq", {
      provider: "groq",
      model: config?.groqModel ?? DEFAULT_GROQ_MODEL,
      cursor: 0,
      keys: (config?.groqKeys ?? []).map((key, idx) => ({
        provider: "groq",
        key,
        label: `groq#${idx + 1}`,
        cooldownUntil: 0,
        requestsServed: 0,
        failureCount: 0,
      })),
    });
  }

  getPoolStatus() {
    this.ensureInitialized();
    const now = Date.now();
    return {
      order: resolveProviderOrder(),
      providers: [...this.pools.values()].map((pool) => ({
        provider: pool.provider,
        model: pool.model,
        keyCount: pool.keys.length,
        availableKeys: pool.keys.filter((k) => k.cooldownUntil <= now).length,
        keys: pool.keys.map((k) => ({
          label: k.label,
          coolingDown: k.cooldownUntil > now,
          requestsServed: k.requestsServed,
          failureCount: k.failureCount,
        })),
      })),
    };
  }

  private getOrderedCandidates(): PoolKey[] {
    this.ensureInitialized();
    const now = Date.now();
    const candidates: PoolKey[] = [];

    for (const provider of resolveProviderOrder()) {
      const pool = this.pools.get(provider);
      if (!pool || pool.keys.length === 0) continue;

      const total = pool.keys.length;
      const start = pool.cursor % total;
      // Advance cursor once per request so consecutive requests distribute circularly
      pool.cursor = (pool.cursor + 1) % total;

      for (let i = 0; i < total; i++) {
        const key = pool.keys[(start + i) % total];
        if (key.cooldownUntil <= now) {
          candidates.push(key);
        }
      }
    }

    return candidates;
  }

  private markCooldown(key: PoolKey, retryAfterHeader: string | null, status: number) {
    key.failureCount += 1;
    let cooldownMs = status === 429 ? 60_000 : 30_000;
    if (retryAfterHeader) {
      const seconds = Number(retryAfterHeader);
      if (Number.isFinite(seconds) && seconds > 0) {
        cooldownMs = Math.min(seconds * 1000, 300_000);
      }
    }
    key.cooldownUntil = Date.now() + cooldownMs;
  }

  async chat(input: {
    messages: LlmMessage[];
    tools?: LlmToolDefinition[];
    temperature?: number;
    maxTokens?: number;
    fetchImpl?: typeof fetch;
  }): Promise<LlmCallResult> {
    const fetchFn = input.fetchImpl ?? fetch;
    const candidates = this.getOrderedCandidates();

    if (candidates.length === 0) {
      throw new TwiggyError(
        "LLM_UNAVAILABLE",
        "No healthy LLM API keys available right now. Please try again shortly.",
        503
      );
    }

    const errors: string[] = [];

    for (const candidate of candidates) {
      const pool = this.pools.get(candidate.provider)!;
      const started = Date.now();

      try {
        const result =
          candidate.provider === "gemini"
            ? await callGemini(fetchFn, candidate, pool.model, input)
            : await callGroq(fetchFn, candidate, pool.model, input);

        candidate.requestsServed += 1;
        const latencyMs = Date.now() - started;
        const rates = PRICING_PER_M[candidate.provider];
        const estimatedCostUsd =
          (result.inputTokens * rates.input + result.outputTokens * rates.output) /
          1_000_000;

        return {
          ...result,
          provider: candidate.provider,
          model: pool.model,
          keyLabel: candidate.label,
          latencyMs,
          estimatedCostUsd,
        };
      } catch (err) {
        const status =
          typeof (err as { status?: number })?.status === "number"
            ? (err as { status: number }).status
            : 500;
        const retryAfter = (err as { retryAfter?: string | null })?.retryAfter ?? null;
        this.markCooldown(candidate, retryAfter, status);
        errors.push(`${candidate.label}: ${(err as Error).message}`);
      }
    }

    throw new TwiggyError(
      "LLM_UNAVAILABLE",
      `All LLM providers failed (${errors.join(" | ")})`,
      503
    );
  }
}

async function callGemini(
  fetchFn: typeof fetch,
  candidate: PoolKey,
  model: string,
  input: {
    messages: LlmMessage[];
    tools?: LlmToolDefinition[];
    temperature?: number;
    maxTokens?: number;
  }
) {
  const systemText = input.messages
    .filter((m): m is Extract<LlmMessage, { role: "system" }> => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");

  const contents: Record<string, unknown>[] = [];
  for (const m of input.messages) {
    if (m.role === "system") continue;
    if (m.role === "user") {
      contents.push({ role: "user", parts: [{ text: m.content }] });
    } else if (m.role === "assistant") {
      const parts: Record<string, unknown>[] = [];
      if (m.content) parts.push({ text: m.content });
      for (const tc of m.toolCalls ?? []) {
        parts.push({
          functionCall: {
            name: tc.name,
            args: tc.args,
          },
          ...(tc.thoughtSignature ? { thoughtSignature: tc.thoughtSignature } : {}),
        });
      }
      if (parts.length > 0) {
        contents.push({ role: "model", parts });
      }
    } else if (m.role === "tool") {
      let parsed: unknown;
      try {
        parsed = JSON.parse(m.content);
      } catch {
        parsed = { result: m.content };
      }
      const responsePayload =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : { result: parsed };
      contents.push({
        role: "user",
        parts: [
          {
            functionResponse: {
              name: m.name,
              response: responsePayload,
            },
          },
        ],
      });
    }
  }

  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: input.temperature ?? 0.2,
      maxOutputTokens: input.maxTokens ?? 600,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };

  if (systemText) {
    body.systemInstruction = { parts: [{ text: systemText }] };
  }

  if (input.tools && input.tools.length > 0) {
    body.tools = [
      {
        functionDeclarations: input.tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: sanitizeGeminiSchema(t.parameters),
        })),
      },
    ];
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(candidate.key)}`;

  let res = await fetchFn(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18_000),
  });

  // Fallback if a Gemini model variant rejects thinkingConfig
  if (res.status === 400) {
    const genCfg = body.generationConfig as Record<string, unknown>;
    if ("thinkingConfig" in genCfg) {
      delete genCfg.thinkingConfig;
      res = await fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(18_000),
      });
    }
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const err = new Error(`HTTP ${res.status} ${text.slice(0, 180)}`) as Error & {
      status?: number;
      retryAfter?: string | null;
    };
    err.status = res.status;
    err.retryAfter = res.headers.get("retry-after");
    throw err;
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          text?: string;
          functionCall?: { name: string; args?: Record<string, unknown> };
        }>;
      };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
  };

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const textParts: string[] = [];
  const toolCalls: LlmToolCall[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i] as {
      text?: string;
      functionCall?: { name: string; args?: Record<string, unknown> };
      thoughtSignature?: string;
    };
    if (part.text) textParts.push(part.text);
    if (part.functionCall?.name) {
      toolCalls.push({
        id: `gem_tc_${Date.now()}_${i}`,
        name: part.functionCall.name,
        args: part.functionCall.args ?? {},
        ...(part.thoughtSignature ? { thoughtSignature: part.thoughtSignature } : {}),
      });
    }
  }

  return {
    content: textParts.join("").trim(),
    toolCalls,
    inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

function sanitizeGeminiSchema(schema: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "$schema" || k === "additionalProperties") continue;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      clean[k] = sanitizeGeminiSchema(v as Record<string, unknown>);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

async function callGroq(
  fetchFn: typeof fetch,
  candidate: PoolKey,
  model: string,
  input: {
    messages: LlmMessage[];
    tools?: LlmToolDefinition[];
    temperature?: number;
    maxTokens?: number;
  }
) {
  const messages = input.messages.map((m) => {
    if (m.role === "assistant") {
      return {
        role: "assistant",
        content: m.content || null,
        ...(m.toolCalls && m.toolCalls.length > 0
          ? {
              tool_calls: m.toolCalls.map((tc) => ({
                id: tc.id,
                type: "function",
                function: {
                  name: tc.name,
                  arguments: JSON.stringify(tc.args ?? {}),
                },
              })),
            }
          : {}),
      };
    }
    if (m.role === "tool") {
      return {
        role: "tool",
        tool_call_id: m.toolCallId,
        name: m.name,
        content: m.content,
      };
    }
    return { role: m.role, content: m.content };
  });

  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: input.temperature ?? 0.2,
    max_tokens: input.maxTokens ?? 1024,
  };

  if (input.tools && input.tools.length > 0) {
    body.tools = input.tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));
    body.tool_choice = "auto";
  }

  const res = await fetchFn("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${candidate.key}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const err = new Error(`HTTP ${res.status} ${text.slice(0, 180)}`) as Error & {
      status?: number;
      retryAfter?: string | null;
    };
    err.status = res.status;
    err.retryAfter = res.headers.get("retry-after");
    throw err;
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: Array<{
          id: string;
          function: { name: string; arguments?: string };
        }>;
      };
    }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
    };
  };

  const msg = data.choices?.[0]?.message;
  const toolCalls: LlmToolCall[] = (msg?.tool_calls ?? []).map((tc) => {
    let args: Record<string, unknown> = {};
    try {
      args = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
    } catch {
      args = {};
    }
    return {
      id: tc.id,
      name: tc.function.name,
      args,
    };
  });

  return {
    content: (msg?.content ?? "").trim(),
    toolCalls,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
  };
}

export const llmRouter = new CircularLlmRouter();
