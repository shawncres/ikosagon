/**
 * IkoLearn's model interface. prompts.ts and service.ts only use this file: one streamed text call and one JSON call,
 * whatever the provider. The provider is chosen by env vars alone, so swapping is a key swap:
 *
 *   IKOLEARN_LLM_PROVIDER   "gemini" (default when unset) or "openai-compatible"
 *   IKOLEARN_LLM_API_KEY    the provider's key (for gemini, GEMINI_API_KEY is used when this is unset)
 *   IKOLEARN_LLM_BASE_URL   API base, e.g. https://api.groq.com/openai/v1 (required for openai-compatible)
 *   IKOLEARN_LLM_MODEL      model name (required for openai-compatible; for gemini, IKOLEARN_GEMINI_MODEL still works)
 *
 * With none of these set, IkoLearn behaves exactly as before: Gemini, GEMINI_API_KEY, the default and fallback models.
 */
import { DEFAULT_MODEL, FALLBACK_MODEL, GEMINI_BASE, geminiJson, geminiJsonStream, geminiStream } from "./gemini";
import { openaiJson, openaiStream } from "./openai-compatible";
import type { Content, Env, Fail, JsonResult, LlmConfig, StreamOptions, StreamStart } from "./llm-types";
import { byokJson, byokOf, byokStream } from "./byok";

export { MODEL_LIMITS, LOG_DETAIL_CHARS, redact, setLlmLogSink } from "./llm-types";
export type { Content, Env, Fail, FailCode, JsonResult, LlmConfig, LlmFailLog, StreamOptions, StreamStart } from "./llm-types";

export const PROVIDERS = ["gemini", "openai-compatible"] as const;
export type ConfigError = "unknown_provider" | "no_key" | "no_base" | "no_model";

const val = (v: string | undefined) => (v || "").trim();
const cleanBase = (v: string) => v.replace(/\/+$/, "");
const safeBase = (v: string) => /^https:\/\/[^\s/]+/i.test(v) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(v);

/** The provider settings from env, or what is missing. Never includes anything a client can see. */
export function llmConfig(env: Env): LlmConfig | { error: ConfigError } {
  const provider = val(env.IKOLEARN_LLM_PROVIDER).toLowerCase() || "gemini";
  if (provider === "gemini") {
    const key = val(env.IKOLEARN_LLM_API_KEY) || val(env.GEMINI_API_KEY);
    if (!key) return { error: "no_key" };
    const base = cleanBase(val(env.IKOLEARN_LLM_BASE_URL) || val(env.GEMINI_API_BASE) || GEMINI_BASE);
    if (!safeBase(base)) return { error: "no_base" };
    const model = (val(env.IKOLEARN_LLM_MODEL) || val(env.IKOLEARN_GEMINI_MODEL) || DEFAULT_MODEL).replace(/^models\//, "");
    return { provider: "gemini", key, model, base, fallback: FALLBACK_MODEL };
  }
  if (provider === "openai-compatible" || provider === "openai") {
    const key = val(env.IKOLEARN_LLM_API_KEY);
    if (!key) return { error: "no_key" };
    const base = cleanBase(val(env.IKOLEARN_LLM_BASE_URL));
    if (!base || !safeBase(base)) return { error: "no_base" };
    const model = val(env.IKOLEARN_LLM_MODEL);
    if (!model) return { error: "no_model" };
    return { provider: "openai-compatible", key, model, base };
  }
  return { error: "unknown_provider" };
}

/** True when a provider is fully configured (the routes answer 503 "off" otherwise). */
export const llmReady = (env: Env) => !("error" in llmConfig(env));

const notReady = (): Fail => ({ ok: false, code: "no_key" });

/** Opens a streamed reply from the configured provider. */
export async function streamText(system: string, contents: Content[], env: Env, fetchImpl: typeof fetch = fetch, opts: StreamOptions = {}): Promise<StreamStart> {
  const b = byokOf(env);
  if (b) return byokStream(b, system, contents, fetchImpl, opts);
  const cfg = llmConfig(env);
  if ("error" in cfg) return notReady();
  return cfg.provider === "gemini" ? geminiStream(cfg, system, contents, fetchImpl, opts) : openaiStream(cfg, system, contents, fetchImpl, opts);
}

/** One structured (JSON) call to the configured provider; `parse` validates the text, null means unusable. */
export async function generateJson<T>(system: string, user: string, schema: unknown, parse: (t: string) => T | null, env: Env, fetchImpl: typeof fetch = fetch, opts: StreamOptions = {}): Promise<JsonResult<T>> {
  const b = byokOf(env);
  if (b) return byokJson(b, system, user, schema, parse, fetchImpl, opts);
  const cfg = llmConfig(env);
  if ("error" in cfg) return notReady();
  return cfg.provider === "gemini" ? geminiJson(cfg, system, user, schema, parse, fetchImpl, opts) : openaiJson(cfg, system, user, schema, parse, fetchImpl, opts);
}

/**
 * One structured (JSON) call, streamed: the JSON text arrives in pieces so the caller can use complete parts early (the
 * creation call shows its first parents while the rest is written). Gemini streams it; an OpenAI-compatible provider
 * answers in one piece (the same JSON call), so callers work the same either way.
 */
export async function streamJson(system: string, user: string, schema: unknown, env: Env, fetchImpl: typeof fetch = fetch, opts: StreamOptions = {}): Promise<StreamStart> {
  const b = byokOf(env);
  if (b) {
    const r = await byokJson(b, system, user, schema, (t) => t || null, fetchImpl, opts);
    if (!r.ok) return r;
    return { ok: true, model: r.model, pieces: (async function* () { yield r.value; })(), abort: () => {}, finishReason: () => "" };
  }
  const cfg = llmConfig(env);
  if ("error" in cfg) return notReady();
  if (cfg.provider === "gemini") return geminiJsonStream(cfg, system, user, schema, fetchImpl, opts);
  const r = await openaiJson(cfg, system, user, schema, (t) => t || null, fetchImpl, opts);
  if (!r.ok) return r;
  return { ok: true, model: r.model, pieces: (async function* () { yield r.value; })(), abort: () => {}, finishReason: () => "" };
}

/* ---------- PR 113: one wrapper for every structured call ---------- */

/** Cuts stray markdown fences and any words around the one JSON value, so the parser sees JSON only. */
export function stripFences(t: string): string {
  let s = String(t ?? "").trim().replace(/^```[a-z]*\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const a = s.search(/[[{]/);
  if (a > 0) s = s.slice(a);
  const b = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
  if (b >= 0 && b < s.length - 1) s = s.slice(0, b + 1);
  return s;
}

export const CALL_MODEL = { timeoutMs: 20_000, strictRule: "Answer with the JSON object only: no words before or after it, no markdown fences. Keep every text field short. Fill every required field." };

/** The prompt for one attempt; strict is the shorter, stricter retry. */
export type PromptBuilder = (strict: boolean) => { system: string; user: string };

/**
 * Every structured IkoLearn call goes through here: JSON only (fences stripped), validated by `validate` (null = unusable:
 * a missing or empty field, or a field over its limit), ~20 s per attempt, and on a parse, validation or timeout
 * failure one automatic retry with a shorter, stricter prompt. A busy or unconfigured provider is not retried here.
 */
export async function callModel<T>(build: PromptBuilder, schema: unknown, validate: (t: string) => T | null, env: Env, fetchImpl: typeof fetch = fetch, opts: StreamOptions = {}): Promise<JsonResult<T>> {
  const parse = (t: string) => { try { return validate(stripFences(t)); } catch { return null; } };
  const timeoutMs = Math.min(opts.timeoutMs || CALL_MODEL.timeoutMs, CALL_MODEL.timeoutMs);
  const p1 = build(false), t0 = Date.now();
  const first = await generateJson<T>(p1.system, p1.user, schema, parse, env, fetchImpl, { ...opts, timeoutMs, attempt: opts.attempt || 1 });
  if (first.ok || !(first.code === "empty" || first.code === "timeout")) return first;
  /* the routes end at 60 s: a timeout that already used the provider's own fallback is not tried a third time */
  if (first.code === "timeout" && Date.now() - t0 >= 1.5 * timeoutMs) return first;
  const p2 = build(true);
  return generateJson<T>(`${p2.system}\n\n${CALL_MODEL.strictRule}`, p2.user, schema, parse, env, fetchImpl, { ...opts, timeoutMs, attempt: (opts.attempt || 1) + 1 });
}
