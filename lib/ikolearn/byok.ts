/* eslint-disable @typescript-eslint/no-explicit-any -- parses untyped third-party JSON defensively */
/**
 * Bring your own key (BYOK): a learner's own provider and key, sent per request in headers and passed through to that
 * provider. Stateless: the key is never stored, never logged, never read from the query string, never echoed back.
 *
 *   x-ikolearn-provider   openrouter | openai | xai | groq | gemini | anthropic (anything else: 400)
 *   x-ikolearn-key        the learner's key
 *   x-ikolearn-model      optional model id (bad format: the provider's default)
 *
 * SSRF: the client never picks a URL. Each provider maps to one hardcoded HTTPS endpoint below.
 * The request's BYOK config rides on a per-request copy of env (a symbol property), so llm.ts can see it without
 * changing every call signature, and nothing is ever written to process.env.
 */
import { originOk } from "../ikoreadtube/summarize";
import { createRateLimiter } from "../ikoreadtube/service";
import { DEFAULT_MODEL, GEMINI_BASE, geminiJson, geminiStream } from "./gemini";
import { openaiJson, openaiStream } from "./openai-compatible";
import { MODEL_LIMITS, errorFail, failFromResponse, logFail, readSseWith, statusFail, timedFetch, type Content, type Env, type Fail, type JsonResult, type LlmConfig, type StreamOptions, type StreamStart } from "./llm-types";

export const BYOK_PROVIDERS = ["openrouter", "openai", "xai", "groq", "gemini", "anthropic"] as const;
export type ByokProvider = (typeof BYOK_PROVIDERS)[number];
export type Byok = { provider: ByokProvider; key: string; model: string };

/** Hardcoded endpoints (base URL; the adapters add /chat/completions or /models/...). */
export const BYOK_BASE: Record<ByokProvider, string> = {
  openrouter: "https://openrouter.ai/api/v1",
  openai: "https://api.openai.com/v1",
  xai: "https://api.x.ai/v1",
  groq: "https://api.groq.com/openai/v1",
  gemini: GEMINI_BASE,
  anthropic: "https://api.anthropic.com/v1",
};
export const BYOK_DEFAULT_MODEL: Record<ByokProvider, string> = {
  openrouter: "openai/gpt-4o-mini",
  openai: "gpt-4o-mini",
  xai: "grok-3-mini",
  groq: "llama-3.3-70b-versatile",
  gemini: DEFAULT_MODEL,
  anthropic: "claude-3-5-haiku-latest",
};
export const MODEL_RE = /^[a-zA-Z0-9._:/-]{1,120}$/;
const KEY_RE = /^[\x21-\x7e]{8,400}$/;

const SLOT = Symbol.for("ikolearn.byok");
type Slotted = { [SLOT]?: Byok };
export function byokOf(env: Env): Byok | null {
  return (env as unknown as Slotted)[SLOT] || null;
}
export function withByok(env: Env, b: Byok): Env {
  const copy: Env = { ...env };
  Object.defineProperty(copy, SLOT, { value: b, enumerable: false });
  return copy;
}

export type ByokRead = { kind: "none" } | { kind: "bad"; out: Out } | { kind: "ok"; byok: Byok };
export type Out = { status: number; body: unknown; headers: Record<string, string> };
const NO_STORE = { "Cache-Control": "no-store" };
const bad = (error: string): ByokRead => ({ kind: "bad", out: { status: 400, body: { ok: false, error }, headers: NO_STORE } });

/** Reads the BYOK headers. No provider and no key: not a BYOK request. */
export function readByok(headers: Headers): ByokRead {
  const p = (headers.get("x-ikolearn-provider") || "").trim().toLowerCase();
  const k = (headers.get("x-ikolearn-key") || "").trim();
  const m = (headers.get("x-ikolearn-model") || "").trim();
  if (!p && !k) return { kind: "none" };
  if (!(BYOK_PROVIDERS as readonly string[]).includes(p)) return bad("unknown_provider");
  if (!k) return bad("missing_key");
  if (!KEY_RE.test(k)) return bad("bad_key");
  const provider = p as ByokProvider;
  return { kind: "ok", byok: { provider, key: k, model: m && MODEL_RE.test(m) ? m : BYOK_DEFAULT_MODEL[provider] } };
}

/** Generous separate per-IP ceiling for BYOK requests (they skip the free-tier limits, not all limits). */
export const BYOK_LIMITS = { perIpPerMinute: 60, perIpPerHour: 1_200, globalPerMinute: 600 };
const g = globalThis as typeof globalThis & { __ikoLearnByokLimiter?: ReturnType<typeof createRateLimiter> };
export const byokLimiter = () => (g.__ikoLearnByokLimiter ??= createRateLimiter(BYOK_LIMITS));

export type ByokError = "invalid_key" | "insufficient_credits" | "provider_rate_limit" | "model_not_found" | "provider_error";
export function byokErrorOf(status: number | undefined): ByokError {
  if (status === 401 || status === 403) return "invalid_key";
  if (status === 402) return "insufficient_credits";
  if (status === 429) return "provider_rate_limit";
  if (status === 404) return "model_not_found";
  return "provider_error";
}
/** The safe HTTP status for a BYOK error returned before any reply started (400: the request reached us fine, the provider refused it). */
export const byokStatus = (e: ByokError) => (e === "provider_rate_limit" ? 429 : e === "provider_error" ? 502 : 400);

function cfgOf(b: Byok): LlmConfig {
  const provider = b.provider === "gemini" ? "gemini" : b.provider === "anthropic" ? "anthropic" : "openai-compatible";
  return { provider, key: b.key, model: b.model, base: BYOK_BASE[b.provider] };
}
/** OpenRouter asks apps to identify themselves; harmless elsewhere. */
function fetchFor(b: Byok, fetchImpl: typeof fetch): typeof fetch {
  if (b.provider !== "openrouter") return fetchImpl;
  return ((url: any, init: RequestInit = {}) => {
    const h = new Headers(init.headers);
    h.set("HTTP-Referer", "https://ikosagon.com");
    h.set("X-Title", "IkoLearn");
    return fetchImpl(url, { ...init, headers: h });
  }) as typeof fetch;
}
const logOpts = (b: Byok, opts: StreamOptions): StreamOptions => ({ ...opts, route: "byok:" + b.provider + (opts.route ? ":" + opts.route : "") });

/** A failed BYOK call as a Fail whose code is the safe BYOK error; the provider's own text is dropped. */
function safe(f: Fail): Fail {
  return { ok: false, code: byokErrorOf(f.status) as unknown as Fail["code"], status: f.status };
}

/* ---------- Anthropic Messages API ---------- */

function anthropicHeaders(cfg: LlmConfig) {
  return { "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "Content-Type": "application/json" };
}
const aText = (d: any) => (d?.type === "content_block_delta" && typeof d?.delta?.text === "string" ? d.delta.text : "");

export async function anthropicStream(cfg: LlmConfig, system: string, contents: Content[], fetchImpl: typeof fetch, opts: StreamOptions = {}): Promise<StreamStart> {
  const messages = contents.map((c) => ({ role: c.role === "model" ? "assistant" : "user", content: c.parts.map((p) => p.text).join("") }));
  const body = { model: cfg.model, system, messages, max_tokens: opts.maxTokens || MODEL_LIMITS.chatMaxTokens, temperature: MODEL_LIMITS.chatTemperature, stream: true };
  try {
    const { res, done, abort } = await timedFetch(fetchImpl, cfg.base + "/messages", { method: "POST", headers: anthropicHeaders(cfg), body: JSON.stringify(body) }, MODEL_LIMITS.requestTimeoutMs, MODEL_LIMITS.streamTimeoutMs);
    if (!res.ok || !res.body) {
      done();
      return logFail(cfg, cfg.model, opts, res.ok ? { ...statusFail(502), detail: "empty stream body" } : await failFromResponse(res));
    }
    let finish = "";
    const pieces = (async function* () {
      try {
        yield* readSseWith(res.body as ReadableStream<Uint8Array>, aText, (d) => { if (typeof d?.delta?.stop_reason === "string") finish = d.delta.stop_reason; });
      } finally {
        done();
      }
    })();
    return { ok: true, model: cfg.model, pieces, abort, finishReason: () => finish };
  } catch (e) {
    return logFail(cfg, cfg.model, opts, errorFail(e));
  }
}

export async function anthropicJson<T>(cfg: LlmConfig, system: string, user: string, schema: unknown, parse: (t: string) => T | null, fetchImpl: typeof fetch, opts: StreamOptions = {}): Promise<JsonResult<T>> {
  const sys = system + "\n\nReply with one JSON object only (no code fences), matching this JSON Schema: " + JSON.stringify(schema);
  const body = { model: cfg.model, system: sys, messages: [{ role: "user", content: user }], max_tokens: opts.maxTokens || MODEL_LIMITS.jsonMaxTokens, temperature: MODEL_LIMITS.jsonTemperature };
  let done = () => {};
  try {
    const r = await timedFetch(fetchImpl, cfg.base + "/messages", { method: "POST", headers: anthropicHeaders(cfg), body: JSON.stringify(body) }, Math.min(opts.timeoutMs || MODEL_LIMITS.jsonTimeoutMs, MODEL_LIMITS.jsonTimeoutMs));
    done = r.done;
    if (!r.res.ok) return logFail(cfg, cfg.model, opts, await failFromResponse(r.res));
    const data = (await r.res.json()) as any;
    const text = Array.isArray(data?.content) ? data.content.map((p: any) => (typeof p?.text === "string" ? p.text : "")).join("") : "";
    const value = parse(text);
    return value ? { ok: true, value, model: cfg.model } : logFail(cfg, cfg.model, opts, { ok: false, code: "empty", status: r.res.status, detail: "unusable reply" });
  } catch (e) {
    return logFail(cfg, cfg.model, opts, errorFail(e));
  } finally {
    done();
  }
}

/* ---------- dispatch used by llm.ts ---------- */

export async function byokStream(b: Byok, system: string, contents: Content[], fetchImpl: typeof fetch, opts: StreamOptions): Promise<StreamStart> {
  const cfg = cfgOf(b), f = fetchFor(b, fetchImpl), o = logOpts(b, opts);
  const r = cfg.provider === "gemini" ? await geminiStream(cfg, system, contents, f, o) : cfg.provider === "anthropic" ? await anthropicStream(cfg, system, contents, f, o) : await openaiStream(cfg, system, contents, f, o);
  return r.ok ? r : safe(r);
}

export async function byokJson<T>(b: Byok, system: string, user: string, schema: unknown, parse: (t: string) => T | null, fetchImpl: typeof fetch, opts: StreamOptions): Promise<JsonResult<T>> {
  const cfg = cfgOf(b), f = fetchFor(b, fetchImpl), o = logOpts(b, opts);
  const r = cfg.provider === "gemini" ? await geminiJson(cfg, system, user, schema, parse, f, o) : cfg.provider === "anthropic" ? await anthropicJson(cfg, system, user, schema, parse, f, o) : await openaiJson(cfg, system, user, schema, parse, f, o);
  return r.ok ? r : safe(r);
}

/* ---------- POST /api/ikolearn/byok/test ---------- */

export const TEST_BODY_MAX = 2_000;

/** Same origin check, provider allowlist and per-IP ceiling as the LLM routes; one minimal completion. */
export async function byokTest(req: { headers: Headers; rawBody: string; origin: string | null; host: string | null; ip: string; env: Env }, fetchImpl: typeof fetch = fetch): Promise<Out> {
  if (!originOk(req.origin, req.host, req.env)) return { status: 403, body: { ok: false, error: "origin" }, headers: NO_STORE };
  if (Buffer.byteLength(req.rawBody || "", "utf8") > TEST_BODY_MAX) return { status: 413, body: { ok: false, error: "too_large" }, headers: NO_STORE };
  const r = readByok(req.headers);
  if (r.kind === "bad") return r.out;
  if (r.kind === "none") return { status: 400, body: { ok: false, error: "missing_key" }, headers: NO_STORE };
  const rl = byokLimiter().check(req.ip);
  if (!rl.ok) return { status: 429, body: { ok: false, error: rl.code, retryAfter: rl.retryAfter }, headers: { "Retry-After": String(rl.retryAfter) } };
  const b = r.byok;
  const res = await byokJson<string>(b, "Reply with exactly: ok", "ok", { type: "object", properties: { ok: { type: "string" } } }, (t) => (t.trim() ? t : "ok"), fetchImpl, { maxTokens: 16, timeoutMs: 15_000, route: "test" });
  /* a reply that came back but was not usable still proves the key and model work */
  if (res.ok || res.code === "empty" || res.code === "blocked") return { status: 200, body: { ok: true, provider: b.provider, model: b.model }, headers: NO_STORE };
  const e = byokErrorOf(res.status);
  const code = res.code === "timeout" ? "provider_error" : e;
  return { status: byokStatus(code), body: { ok: false, error: code }, headers: NO_STORE };
}
