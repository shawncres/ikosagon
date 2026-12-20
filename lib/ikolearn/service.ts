/**
 * IkoLearn server logic: request checks, per-IP rate limits, a daily call budget, and the handlers
 * (streamed chat/notice and lesson, card, adjacent, path, test). Every handler is one model call (provider chosen in llm.ts) and counts against the budget. Nothing about the learner is stored server-side: every request carries
 * the few recent messages and a compact cloud summary from the browser, and the response is not cached.
 * The one exception is the examples set (examplesFor): generic, the same for everyone, cached for the day.
 */
import { createRateLimiter } from "../ikoreadtube/service";
import { originOk } from "../ikoreadtube/summarize";
import { byokLimiter, readByok, withByok } from "./byok";
import { MODEL_LIMITS, callModel, generateJson, llmReady, streamJson, streamText, type Content, type Env, type FailCode } from "./llm";
import {
  ADJACENT_SCHEMA,
  CARD_SCHEMA,
  LEARN_LIMITS,
  PATH_CLOSE,
  PATH_OPEN,
  PATH_SCHEMA,
  TEST_SCHEMA,
  CREATE_SCHEMA,
  EXAMPLES_SCHEMA,
  examplesSystem,
  parseExampleSet,
  type ExampleSet,
  createSystem,
  parseCreate,
  createItems,
  completeItems,
  type CreateItem,
  type CreateResult,
  adjacentSystem,
  describeSystem,
  restructureSystem,
  RESTRUCTURE_SCHEMA,
  parseRestructure,
  type RestructureProposal,
  DESCRIBE_SCHEMA,
  parseDescribe,
  parseTest,
  testSystem,
  type TestQuestion,
  lessonContents,
  lessonSystem,
  parsePath,
  parseLessonBlock,
  checkSystem,
  CHECK_SCHEMA,
  parseCheck,
  type CheckBlock,
  pathSystem,
  type LearnPath,
  type LessonBlock,
  buildContents,
  cardSystem,
  companionSystem,
  createBlockSplitter,
  noticeSystem,
  clarifySystem,
  activeSystem,
  parseAdjacent,
  parseCard,
  parseCloudBlock,
  parseLearnInput,
  lessonLooksComplete,
  replyLooksComplete,
  type Card,
  type CloudBlock,
  type Ghost,
  type LearnInput,
} from "./prompts";

export type Out = { status: number; body: unknown; headers: Record<string, string> };
export const NO_STORE = { "Cache-Control": "no-store" };
const json = (status: number, body: unknown, extra: Record<string, string> = {}): Out => ({ status, body, headers: { ...NO_STORE, ...extra } });

export const LEARN_GUARDS = {
  perIpPerMinute: 8,
  perIpPerHour: 90,
  globalPerMinute: 30,
  dailyCalls: 400, // our own cap (all IkoLearn calls, per server instance), well under the free-tier daily request limit
  examplesPerDay: 3, // model calls for the examples set, per server instance per day (normally 1; retries after a failure)
};

/**
 * Examples: browsers keep them an hour; Vercel's CDN shares one successful list for a day across every instance and
 * region, and serves it stale while it refreshes, so new instances rarely call the model. Vercel-CDN-Cache-Control has
 * top priority on Vercel's CDN (and isn't passed on); Cache-Control keeps s-maxage for any other cache in between.
 * Failures are never cached (EXAMPLES_NO_STORE).
 */
export const EXAMPLES_CACHE = {
  "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
  "Vercel-CDN-Cache-Control": "max-age=86400, stale-while-revalidate=86400",
};
/** An older list served after a failed refresh: a short cache, so the next good list replaces it soon. */
export const EXAMPLES_STALE = { "Cache-Control": "public, max-age=600, s-maxage=600", "Vercel-CDN-Cache-Control": "max-age=600" };
/** A failure: never kept by the browser or any CDN. */
export const EXAMPLES_NO_STORE = { "Cache-Control": "no-store", "Vercel-CDN-Cache-Control": "no-store", "CDN-Cache-Control": "no-store" };
/**
 * One retry for the examples call, on a 5xx or a network error only (never a 4xx, a 429, a timeout or an unusable
 * reply), after a jittered 400-800 ms, and only while the instance's daily attempt cap allows and enough of the
 * route's 30 s limit is left (budgetMs from the first request, minCallMs for the retry itself).
 */
export const EXAMPLES_RETRY = { backoffMinMs: 400, backoffMaxMs: 800, budgetMs: 26_000, minCallMs: 6_000 };

export type ExamplesState = { day: string; list: string[]; growth: string[]; tries: { day: string; n: number }; pending: Promise<Out> | null };

export type LearnState = {
  limiter: ReturnType<typeof createRateLimiter>;
  budget: { day: string; calls: number };
  examples: ExamplesState;
  now: () => number;
  /** waits ms (the examples retry backoff); injectable so the checks don't sleep */
  sleep: (ms: number) => Promise<void>;
  /** 0..1, for the backoff jitter */
  random: () => number;
};

export function createLearnState(now: () => number = () => Date.now(), sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), random: () => number = Math.random): LearnState {
  return {
    limiter: createRateLimiter({ perIpPerMinute: LEARN_GUARDS.perIpPerMinute, perIpPerHour: LEARN_GUARDS.perIpPerHour, globalPerMinute: LEARN_GUARDS.globalPerMinute }, now),
    budget: { day: "", calls: 0 },
    examples: { day: "", list: [], growth: [], tries: { day: "", n: 0 }, pending: null },
    now,
    sleep,
    random,
  };
}

const ptDay = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });

function dailyCap(env: Env) {
  const n = Number(env.IKOLEARN_DAILY_CALLS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 1_000) : LEARN_GUARDS.dailyCalls;
}

/** Streams' options from the route: spend reserves one extra call (a hedged fallback) from the day's budget. */
export type StreamRun = { spend?: () => boolean };

/** One call from the instance's daily budget, for a hedged fallback; false when the day's budget is spent. */
/** byok: a BYOK request never spends the free daily budget (no hedge is skipped for it either). */
export function budgetSpend(state: LearnState, env: Env, byok = false): () => boolean {
  return () => {
    if (byok) return true;
    const day = ptDay(state.now());
    if (state.budget.day !== day) state.budget = { day, calls: 0 };
    if (state.budget.calls >= dailyCap(env)) return false;
    state.budget.calls += 1;
    return true;
  };
}

export type Prepared = { ok: true; input: LearnInput; env: Env; byok: boolean } | { ok: false; out: Out };

/** Shared checks for every route: origin, size, JSON, input, key, rate limit, daily budget (reserves one call). */
export function prepare(opts: { rawBody: string; origin: string | null; host: string | null; ip: string; env: Env; state: LearnState; requireFocus?: boolean; headers?: Headers }): Prepared {
  const { env, state } = opts;
  if (!originOk(opts.origin, opts.host, env)) return { ok: false, out: json(403, { error: "origin" }) };
  if (Buffer.byteLength(opts.rawBody || "", "utf8") > LEARN_LIMITS.bodyBytes) return { ok: false, out: json(413, { error: "too_large" }) };
  let raw: unknown;
  try {
    raw = JSON.parse(opts.rawBody || "");
  } catch {
    return { ok: false, out: json(400, { error: "bad_json" }) };
  }
  // card / adjacent requests may end on a model turn; validate them like a notice
  const input = parseLearnInput(opts.requireFocus && raw && typeof raw === "object" ? { ...(raw as object), mode: "notice" } : raw);
  if ("error" in input) return { ok: false, out: json(422, { error: input.error }) };
  if (opts.requireFocus && !input.focus) return { ok: false, out: json(422, { error: "focus" }) };
  /* BYOK: the learner's own provider and key (headers only). Bad headers are refused; valid ones skip the free-tier
     rate limit and daily budget, and use a generous separate per-IP ceiling instead. */
  const b = opts.headers ? readByok(opts.headers) : ({ kind: "none" } as const);
  if (b.kind === "bad") return { ok: false, out: b.out };
  if (b.kind === "ok") {
    const bl = byokLimiter().check(opts.ip);
    if (!bl.ok) return { ok: false, out: json(429, { error: bl.code, retryAfter: bl.retryAfter }, { "Retry-After": String(bl.retryAfter) }) };
    return { ok: true, input, env: withByok(env, b.byok), byok: true };
  }
  if (!llmReady(env)) return { ok: false, out: json(503, { error: "off" }) };
  const rl = state.limiter.check(opts.ip);
  if (!rl.ok) return { ok: false, out: json(429, { error: rl.code, retryAfter: rl.retryAfter }, { "Retry-After": String(rl.retryAfter) }) };
  const day = ptDay(state.now());
  if (state.budget.day !== day) state.budget = { day, calls: 0 };
  if (state.budget.calls >= dailyCap(env)) return { ok: false, out: json(429, { error: "budget" }) };
  state.budget.calls += 1;
  return { ok: true, input, env, byok: false };
}

export type ChatEvent =
  | { t: "start"; model: string }
  | { t: "delta"; text: string }
  | { t: "cloud"; topics: CloudBlock["topics"]; ghosts: CloudBlock["ghosts"] }
  | ({ t: "path" } & LessonBlock)
  | { t: "reset" }
  | { t: "done" }
  | { t: "error"; reason: FailCode | "cut" | "incomplete" };

type StreamSpec = {
  system: string;
  contents: Content[];
  open?: string;
  close?: string;
  maxChars: number;
  maxTokens?: number;
  /** the route name in failure log lines */
  route: string;
  /** PR 107: keep backticks (a lesson's or clarification's code); the device renders them as code, never as HTML */
  keepCode?: boolean;
  /** Turns the hidden trailing block into the event sent before "done" (or null for none). */
  tail: (block: string, found: boolean) => ChatEvent | null;
  /** Lesson retries decide "done" only after a completeness check, so it is not yielded here. */
  deferDone?: boolean;
};

/** One streamed reply as events. The trailing structured block is held back and never sent as text. */
async function* streamEvents(spec: StreamSpec, env: Env, fetchImpl: typeof fetch, run: StreamRun = {}): AsyncGenerator<ChatEvent> {
  const started = await streamText(spec.system, spec.contents, env, fetchImpl, { maxTokens: spec.maxTokens, route: spec.route, spend: run.spend });
  if (!started.ok) {
    yield { t: "error", reason: started.code };
    return;
  }
  /* the learner left (the device aborted, so the stream was cancelled): stop the model's reply too */
  try {
    yield { t: "start", model: started.model };
    yield* replyEvents(spec, started.pieces);
  } finally {
    started.abort();
  }
}

async function* replyEvents(spec: StreamSpec, pieces: AsyncGenerator<string>): AsyncGenerator<ChatEvent> {
  const started = { pieces };
  const split = createBlockSplitter(spec.open, spec.close);
  let shown = 0;
  let spoken = "";
  try {
    for await (const piece of started.pieces) {
      const visible = split.push(piece);
      if (visible) {
        const text = spec.keepCode ? visible.replace(/\*\*|__/g, "") : visible.replace(/\*\*|__|`+/g, "");
        shown += text.length;
        spoken += text;
        if (shown > spec.maxChars) break;
        yield { t: "delta", text };
      }
    }
  } catch (e) {
    const aborted = (e as Error)?.name === "AbortError" || /\babort/i.test(String((e as Error)?.message || e));
    if (spec.deferDone && aborted) throw e;
    const end = split.finish();
    if (end.tail) { spoken += end.tail; yield { t: "delta", text: end.tail }; }
    if (spoken.trim() && !replyLooksComplete(spoken)) console.log(JSON.stringify({ ev: "ikolearn.chat_trunc", chars: spoken.trim().length, found: end.found }));
    yield { t: shown ? "done" : "error", ...(shown ? {} : { reason: "cut" as const }) } as ChatEvent;
    return;
  }
  const end = split.finish();
  if (end.tail.trim()) { spoken += end.tail; yield { t: "delta", text: end.tail.replace(/\s+$/, "") }; }
  if (!shown && !end.tail.trim()) {
    yield { t: "error", reason: "empty" };
    return;
  }
  /* mid-sentence cut (usually maxOutputTokens): log so we can raise the cap; still deliver what we have */
  if (spoken.trim() && !replyLooksComplete(spoken)) console.log(JSON.stringify({ ev: "ikolearn.chat_trunc", chars: spoken.trim().length, found: end.found }));
  const last = spec.tail(end.block, end.found);
  if (last) yield last;
  if (!spec.deferDone) yield { t: "done" };
}

/** Streams one companion or notice reply. Ends with a "cloud" event (empty arrays when the block was missing or bad). */
export function chatEvents(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch, run: StreamRun = {}): AsyncGenerator<ChatEvent> {
  return streamEvents(
    {
      system: input.mode === "notice" ? noticeSystem(input) : input.mode === "clarify" ? clarifySystem(input) : (input.mode === "guess" || input.mode === "explain") ? activeSystem(input) : companionSystem(input),
      contents: buildContents(input),
      route: input.mode,
      maxChars: LEARN_LIMITS.replyChars,
      maxTokens: MODEL_LIMITS.chatMaxTokens,
      keepCode: input.mode === "clarify",
      tail: (block) => {
        if (input.mode === "clarify" || input.mode === "guess" || input.mode === "explain") return null; /* inline help only: nothing lands on the cloud */
        const b = parseCloudBlock(block, input.name, input.mode === "chat" ? { focusId: input.focusId, cloud: input.cloud, parents: input.parents } : undefined);
        return { t: "cloud", topics: b.topics, ghosts: b.ghosts };
      },
    },
    env,
    fetchImpl,
    run,
  );
}

const LESSON_TRIES = 3; /* the first write, plus up to 2 retries when it comes back cut off */

function lessonTail(input: LearnInput): StreamSpec["tail"] {
  return (block, found) => {
    /* one line when the block is missing or unusable (never the prompt or the block text), so the cause shows in the logs */
    if (!found) { console.log(JSON.stringify({ ev: "ikolearn.lesson_block", found: false })); return null; }
    const b = parseLessonBlock(block, input.name, input.focus, input.wantPath);
    if (!b || !b.questions.length) console.log(JSON.stringify({ ev: "ikolearn.lesson_block", found: true, parsed: Boolean(b), chars: block.length }));
    return b ? { t: "path", ...b } : null;
  };
}

/**
 * Streams one lesson (tagged lines). The hidden trailing block becomes one "path" event.
 * A cut-off lesson (token cap, missing worked example or check, a mid-sentence ending, unbalanced fences) is written
 * again, up to 2 more times, with a higher token cap and the draft so far. Only a complete lesson is finished with
 * "done". After the retries, "incomplete" is sent and nothing is left for the device to cache.
 */
export async function* lessonEvents(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch, run: StreamRun = {}): AsyncGenerator<ChatEvent> {
  const spec: StreamSpec = {
    system: "",
    contents: [],
    open: PATH_OPEN,
    close: PATH_CLOSE,
    route: "lesson",
    maxChars: LEARN_LIMITS.lessonChars,
    keepCode: true,
    deferDone: true,
    tail: lessonTail(input),
  };
  let draft = "";
  for (let attempt = 0; attempt < LESSON_TRIES; attempt++) {
    if (attempt > 0 && run.spend && !run.spend()) break;
    const strict = attempt > 0 || Boolean(input.strict);
    const maxTokens = attempt === 0 ? MODEL_LIMITS.lessonMaxTokens : MODEL_LIMITS.lessonRetryTokens;
    const started = await streamText(lessonSystem({ ...input, strict }), lessonContents(input, attempt > 0 ? draft : ""), env, fetchImpl, {
      maxTokens, route: "lesson", attempt: attempt + 1, spend: attempt === 0 ? run.spend : undefined,
    });
    if (!started.ok) {
      if (attempt === 0 || started.code === "busy" || started.code === "no_key" || started.code === "refused") {
        yield { t: "error", reason: started.code };
        return;
      }
      break;
    }
    if (attempt === 0) yield { t: "start", model: started.model };
    else yield { t: "reset" };
    let text = "";
    let pathEv: Extract<ChatEvent, { t: "path" }> | null = null;
    let failed: Extract<ChatEvent, { t: "error" }> | null = null;
    let cancelled = false;
    try {
      for await (const ev of replyEvents(spec, started.pieces)) {
        if (ev.t === "delta") { text += ev.text; yield ev; }
        else if (ev.t === "path") pathEv = ev;
        else if (ev.t === "error") failed = ev;
      }
    } catch (e) {
      cancelled = (e as Error)?.name === "AbortError" || /\babort/i.test(String((e as Error)?.message || e));
      if (!cancelled) failed = { t: "error", reason: "cut" };
    } finally {
      started.abort();
    }
    if (cancelled) return;
    const questions = pathEv ? pathEv.questions.length : 0;
    const finish = started.finishReason();
    const last = attempt === LESSON_TRIES - 1;
    if (!failed && lessonLooksComplete(text, { finishReason: finish, hasCheck: questions > 0, allowCapped: last })) {
      if (pathEv) yield pathEv;
      yield { t: "done" };
      return;
    }
    draft = text;
    console.log(JSON.stringify({ ev: "ikolearn.lesson_incomplete", attempt: attempt + 1, finish: finish || "", chars: text.trim().length, reason: failed ? failed.reason : "" }));
    if (failed && failed.reason !== "empty" && failed.reason !== "cut") {
      yield failed;
      return;
    }
  }
  yield { t: "reset" };
  yield { t: "error", reason: "incomplete" };
}

/** NDJSON stream for the route. */
export function eventStream<E = ChatEvent>(events: AsyncGenerator<E>): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await events.next();
        if (done) controller.close();
        else controller.enqueue(enc.encode(JSON.stringify(value) + "\n"));
      } catch {
        controller.enqueue(enc.encode(JSON.stringify({ t: "error", reason: "upstream" }) + "\n"));
        controller.close();
      }
    },
    async cancel() {
      await events.return(undefined);
    },
  });
}

const BYOK_STATUS: Record<string, number> = { invalid_key: 400, insufficient_credits: 400, model_not_found: 400, provider_rate_limit: 429, provider_error: 502 };
const reasonStatus = (code: FailCode | string) => (code in BYOK_STATUS ? BYOK_STATUS[code] : code === "busy" ? 429 : code === "no_key" ? 503 : 502);

export async function cardFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  const recent = input.messages.map((m) => `${m.role === "user" ? input.name : "IkoLearn"}: ${m.text}`).join("\n");
  const user = `Focus topic: ${input.focus}${input.focusParent ? ` (in ${input.focusParent})` : ""}\nRecent conversation:\n${recent || "(none)"}`;
  const r = await callModel<Card>(() => ({ system: cardSystem(input), user: user }), CARD_SCHEMA, parseCard, env, fetchImpl, { route: "card" });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, card: r.value });
}

export async function adjacentFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  const user = `Focus topic: ${input.focus}${input.focusParent ? ` (in ${input.focusParent})` : ""}`;
  const r = await callModel<Ghost[]>(() => ({ system: adjacentSystem(input), user: user }), ADJACENT_SCHEMA, (t) => {
    const g = parseAdjacent(t, input.name);
    if (input.neo && input.neo.length) { const one = g.filter((x) => x.theme && input.neo!.includes(x.theme)).slice(0, 1); return one.length ? one : null; } /* PR 119: exactly one themed branch */
    return g.length ? g : null;
  }, env, fetchImpl, { route: "adjacent" });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, ghosts: r.value });
}

/**
 * Describe (the backfill): one call for up to 8 topics that have no description yet (input.material: label + trail).
 * Nothing to describe is 422 with no call. -> { ok, items: [{ name, blurb }] } (only the asked names).
 */
export async function describeFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  const asked = input.material.map((m) => m.label);
  if (!asked.length) return json(422, { ok: false, reason: "nothing_to_describe" });
  const user = `Describe these ${asked.length} topics: ${asked.join("; ")}`;
  const r = await callModel<{ name: string; blurb: string }[]>(() => ({ system: describeSystem(input), user: user }), DESCRIBE_SCHEMA, (t) => {
    const d = parseDescribe(t, asked, input.name);
    return d.length ? d : null;
  }, env, fetchImpl, { route: "describe" });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, items: r.value });
}

/**
 * PR 120: Restructure (tidy the cloud): one structured call with the top of the learner's tree (input.tree). Fewer than 6
 * nodes is 422 with no call. -> { ok, proposal: { groups, moves } } (shape-checked; the device validates it fully).
 */
export async function restructureFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  const tree = input.tree || [];
  if (tree.length < 6) return json(422, { ok: false, reason: "nothing_to_tidy" });
  const user = `Tidy this map of ${tree.length} nodes into neat branches.`;
  const r = await callModel<RestructureProposal>((strict) => ({ system: restructureSystem(input, strict), user }), RESTRUCTURE_SCHEMA, (t) => parseRestructure(t, tree), env, fetchImpl, { route: "restructure" });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, proposal: r.value });
}

export async function pathFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  const scope = { subject: input.subject || "", interest: input.interest || "" };
  const home = scope.subject || input.focusParent || input.focus;
  const interest = scope.interest || home;
  const user = `Map the learning path for: ${input.focus}${input.trail ? ` (${input.trail})` : ""}. Stay inside the subject "${home}". The learner's original interest is "${interest}".`;
  const r = await callModel<LearnPath>((strict) => ({
    system: pathSystem({ ...input, subject: home, interest }) + (strict ? " Second try: the last path left the subject. Every step must stay inside the subject and the original interest, with breadth across siblings." : ""),
    user,
  }), PATH_SCHEMA, (t) => parsePath(t, input.name, input.focus, { subject: home, interest }), env, fetchImpl, { route: "path" });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, path: r.value });
}

/** A test for one parent: 3-5 questions from the completed material only (each names the topic it checks). One call. */
/**
 * The creation call (one structured call): new parents for a new learner (start), a new interest (more), or what comes
 * next inside one parent (next). Strictly validated (parseCreate); an unusable answer is 502 "bad_output" and the app
 * falls back locally.
 */
/** The learner's question that brought the topic up, so the bridge follows it ("sets in Python" sits under Python). Content, not instructions. */
function bridgeAsk(input: LearnInput): string {
  const q = [...input.messages].reverse().find((m) => m.role === "user");
  return q ? ` The learner asked: "${q.text.slice(0, 300)}"` : "";
}

/** A creation request that can't be made (422), or null when it can. */
export function createCheck(input: LearnInput): Out | null {
  if ((input.kind === "next" || input.kind === "bridge") && !input.focus) return json(422, { ok: false, reason: "focus" });
  /* the learner's path starts only from what they offer: a start or more with nothing in their own words makes no call */
  if ((input.kind === "start" || input.kind === "more") && !input.about && !input.interests.length && !(input.kind === "start" && input.grow)) return json(422, { ok: false, reason: "about" });
  return null;
}

function createUser(input: LearnInput): string {
  return (
    input.kind === "bridge"
      ? input.repair
        ? `Check the chain for ${input.focus}: ${input.trail || input.focusParent}. Was a level skipped? Give the corrected chain.${bridgeAsk(input)}`
        : `Where does ${input.focus} fit under ${input.focusParent || "its subject"}? Give the steps in between.${bridgeAsk(input)}`
      : input.kind === "next"
      ? `What should come next in ${input.focus}? Stay inside the subject "${input.subject || input.focusParent || input.focus}". The learner's original interest is "${input.interest || input.subject || input.focus}".`
      : `Build my ${input.kind === "start" ? "first" : "new"} learning topics.` +
        (input.about ? ` In my own words: "${input.about}"` : input.interests.length ? ` I enjoy: ${input.interests.join(", ")}.` : "") +
        (input.kind === "start" && input.grow ? ` Something I'd like to grow in myself: "${input.grow}"` : "")
  );
}

export async function createFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  const bad = createCheck(input);
  if (bad) return bad;
  const user = createUser(input);
  const scope = { subject: input.subject || "", interest: input.interest || "" };
  const r = await callModel<CreateResult>((strict) => ({
    system: createSystem(input) + (strict && input.kind === "next" ? "\n\nSecond try: discard every topic that leaves the subject. Stay inside the subject and the learner's original interest, and keep the children broad across the subject." : ""),
    user,
  }), CREATE_SCHEMA, (t) => parseCreate(t, input.kind, input.name, input.focus, input.known, scope), env, fetchImpl, { maxTokens: MODEL_LIMITS.createMaxTokens, route: "create" });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, kind: input.kind, items: r.value.items, ...(r.value.later ? { later: r.value.later } : {}) });
}

export type CreateEvent = { t: "item"; item: CreateItem } | { t: "done"; kind: LearnInput["kind"]; items: CreateItem[]; later?: string[] } | { t: "error"; reason: FailCode | "cut" | "bad_output" };

/**
 * The creation call, streamed (start and more): the model's JSON arrives in pieces and each item is sent ("item") as
 * soon as it is complete and valid, so the learner sees the first parent while the rest is still being written. The
 * same validation as createFor (createItems on the items so far: a prefix of the items gives a prefix of the result).
 * Ends with "done" and the full list, or "error" when nothing usable came (the app shows Try again, as before).
 * A provider that answers in one piece just sends every item at the end. Call createCheck first.
 */
export async function* createEvents(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch, run: StreamRun = {}): AsyncGenerator<CreateEvent> {
  const started = await streamJson(createSystem(input), createUser(input), CREATE_SCHEMA, env, fetchImpl, { maxTokens: MODEL_LIMITS.createMaxTokens, route: "create", spend: run.spend });
  if (!started.ok) {
    yield { t: "error", reason: started.code };
    return;
  }
  try {
    yield* createItemEvents(input, started.pieces);
  } finally {
    started.abort(); /* the learner left: stop the model too */
  }
}

async function* createItemEvents(input: LearnInput, pieces: AsyncGenerator<string>): AsyncGenerator<CreateEvent> {
  const started = { pieces };
  let text = "", sent: CreateItem[] = [], cut = false;
  const fresh = (): CreateItem[] => createItems(completeItems(text), input.kind, input.name, input.focus, input.known);
  try {
    for await (const piece of started.pieces) {
      text += piece;
      if (text.length > 40_000) break;
      const now = fresh();
      for (let i = sent.length; i < now.length; i++) yield { t: "item", item: now[i] };
      if (now.length > sent.length) sent = now;
    }
  } catch {
    cut = true;
  }
  /* the whole answer, parsed the usual way; when it ends cut short, the items already sent are what was made */
  const full = cut ? null : parseCreate(text, input.kind, input.name, input.focus, input.known);
  const items = full ? full.items : sent;
  for (let i = sent.length; i < items.length; i++) yield { t: "item", item: items[i] };
  /* start: ideas beyond the intake's caps, by name (the app offers them as directions to add later) */
  const later: string[] = [];
  if (input.kind === "start") createItems(completeItems(text), input.kind, input.name, input.focus, input.known, later);
  if (items.length && (full || sent.length)) yield { t: "done", kind: input.kind, items, ...(later.length ? { later } : {}) };
  else yield { t: "error", reason: cut ? "cut" : "bad_output" };
}

export async function testFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  const allowed = input.material.map((m) => m.label);
  if (allowed.length < 2) return json(422, { ok: false, reason: "material" });
  const user = `Make my test on ${input.focus}. Topics I have finished: ${allowed.join(", ")}.`;
  const r = await callModel<TestQuestion[]>((strict) => ({
    system: testSystem(input, strict),
    user: strict ? `${user} Replace every silly or literal-physical wrong option, and keep each question's options a similar length so the right one is not the longest, including across the set.` : user,
  }), TEST_SCHEMA, (t) => parseTest(t, allowed), env, fetchImpl, { route: "test" });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, questions: r.value });
}

/*
 * The easy-click examples for the first question: one generic set (nothing about any learner goes in or comes back),
 * so it is made once and shared. Per server instance it is kept for the Pacific day; the CDN keeps the answer a day
 * (EXAMPLES_CACHE), so a normal day costs about one model call. Concurrent misses share one call; at most
 * LEARN_GUARDS.examplesPerDay calls per instance per day, each one counted in the daily budget. When a new set can't be
 * made, yesterday's set is served (briefly cached); with none, the error is not cached and the app shows Try again.
 */
export async function examplesFor(env: Env, state: LearnState, fetchImpl: typeof fetch = fetch): Promise<Out> {
  if (!llmReady(env)) return json(503, { ok: false, reason: "off" }, EXAMPLES_NO_STORE);
  const ex = state.examples, day = ptDay(state.now());
  /* the first question's list and the second question's (growth), from the same call */
  const serve = (list: string[], fresh: boolean): Out => ({ status: 200, body: { ok: true, examples: list, growth: ex.growth || [] }, headers: fresh ? EXAMPLES_CACHE : EXAMPLES_STALE });
  const fail = (code: FailCode): Out => (ex.list.length ? serve(ex.list, false) : json(reasonStatus(code), { ok: false, reason: code }, EXAMPLES_NO_STORE));
  if (ex.day === day && ex.list.length) return serve(ex.list, true);
  if (ex.pending) return ex.pending;
  if (ex.tries.day !== day) ex.tries = { day, n: 0 };
  if (state.budget.day !== day) state.budget = { day, calls: 0 };
  const canTry = () => ex.tries.n < LEARN_GUARDS.examplesPerDay && state.budget.calls < dailyCap(env);
  if (!canTry()) return ex.list.length ? serve(ex.list, false) : json(429, { ok: false, reason: "busy" }, EXAMPLES_NO_STORE);
  const t0 = state.now();
  const attempt = async (n: number, timeoutMs?: number) => {
    ex.tries.n += 1;
    state.budget.calls += 1;
    return generateJson<ExampleSet>(examplesSystem(), "Today's examples, please.", EXAMPLES_SCHEMA, parseExampleSet, env, fetchImpl, { maxTokens: 900, route: "examples", attempt: n, timeoutMs });
  };
  ex.pending = (async () => {
    try {
      let r = await attempt(1, EXAMPLES_RETRY.budgetMs);
      if (!r.ok && retryable(r) && canTry()) {
        const wait = EXAMPLES_RETRY.backoffMinMs + Math.round(state.random() * (EXAMPLES_RETRY.backoffMaxMs - EXAMPLES_RETRY.backoffMinMs));
        const left = EXAMPLES_RETRY.budgetMs - (state.now() - t0) - wait;
        if (left >= EXAMPLES_RETRY.minCallMs) {
          await state.sleep(wait);
          r = await attempt(2, left);
        }
      }
      if (r.ok) {
        ex.day = day;
        ex.list = r.value.examples;
        ex.growth = r.value.growth;
        return serve(ex.list, true);
      }
      return fail(r.code);
    } finally {
      ex.pending = null;
    }
  })();
  return ex.pending;
}

/** Worth one more try: a provider 5xx or a network error. Never a 4xx (refused), a 429 (busy), a timeout or an unusable reply. */
export function retryable(f: { code: FailCode; status?: number }): boolean {
  return f.code === "upstream" && (f.status === undefined || f.status >= 500);
}

/** PR 118: the check alone (recall, apply, mistake), for a lesson whose hidden block was missing or unusable. One call (+1 stricter retry). */
export async function checkFor(input: LearnInput, env: Env, fetchImpl: typeof fetch = fetch): Promise<Out> {
  if (!input.lesson || input.lesson.length < 80) return json(422, { ok: false, reason: "lesson" });
  const r = await callModel<CheckBlock>((strict) => ({
    system: checkSystem(input, strict),
    /* A joke, a literal-physical gag, or a right option that is notably the longest makes parseCheck return null, so this strict retry runs. */
    user: strict
      ? `Write my check on ${input.focus} again. Every question has exactly 3 options and a valid kind (recall, apply, mistake), one of each. Every wrong option is a plausible near-miss of similar length, never a joke or a literal-physical gag, and the right option is not the longest, including across the set.`
      : `Write my check on ${input.focus}.`,
  }), CHECK_SCHEMA, (t) => parseCheck(t, input.name), env, fetchImpl, { route: "check", maxTokens: 1_800 });
  if (!r.ok) return json(reasonStatus(r.code), { ok: false, reason: r.code });
  return json(200, { ok: true, ...r.value });
}
