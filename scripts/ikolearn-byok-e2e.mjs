// IkoLearn bring your own key (public/ikolearn/byok.js + lib/ikolearn/byok.ts): OpenRouter PKCE, manual keys, header pass-through.
// All API and OpenRouter calls are mocked: no real LLM calls.
// Run: IKOLEARN_PW=<dir> node scripts/ikolearn-byok-e2e.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
if (!process.env.IKOLEARN_PW) { console.log("skipped"); process.exit(0); }
const { chromium } = await import(pathToFileURL(path.join(process.env.IKOLEARN_PW, "index.mjs")).href);
const ROOT = path.resolve("public");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/ikolearn" || p === "/ikolearn/") p = "/ikolearn/index.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = "http://127.0.0.1:" + server.address().port;
let pass = 0; const fails = [];
const ok = (c, name, d = "") => (c ? (pass += 1) : fails.push(name + (d ? " -> " + d : "")));
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const SEED = () => {
  const C = window.IkoCloud, T = Date.now() - 3 * 864e5, c = C.create("Maya", T);
  C.applyCreate(c, { items: [{ node: { name: "Volcanoes", chain: ["Earth Science"] }, card: { title: "Volcanoes", blurb: "Mountains.", goal: "" }, children: ["Magma", "Eruptions"].map((x, i) => ({ name: x, order: i + 1, score: 0.8, why: "", role: "core" })) }] }, { t: T });
  c.profile.onboarded = T;
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, chat: 1, draw: 1 } }));
};
const KEY = "ikolearn.byok.v1";
/* api: (pathname) => { status, body, type } for mocked /api/ikolearn calls */
const open = async ({ saved = null, session = null, query = "", api = null, ctx = null } = {}) => {
  ctx = ctx || (await browser.newContext({ viewport: { width: 1280, height: 860 } }));
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = [], calls = [], exchanged = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.route("**/api/ikolearn/**", (r) => {
    const req = r.request(), u = new URL(req.url());
    calls.push({ path: u.pathname, method: req.method(), h: req.headers() });
    const a = (api && api(u.pathname, req)) || { status: 503, body: "{}" };
    r.fulfill({ status: a.status, contentType: a.type || "application/json", body: a.body });
  });
  await p.route("https://openrouter.ai/**", (r) => {
    const req = r.request();
    if (req.url().includes("/api/v1/auth/keys")) { exchanged.push(JSON.parse(req.postData() || "{}")); return r.fulfill({ status: 200, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ key: "sk-or-v1-testkey123" }) }); }
    return r.fulfill({ status: 200, contentType: "text/html", body: "<p>mock openrouter</p>" });
  });
  await p.goto(BASE + "/ikolearn"); await p.evaluate(SEED);
  await p.evaluate(([s, ss]) => { localStorage.removeItem("ikolearn.byok.v1"); sessionStorage.removeItem("ikolearn.byok.v1"); if (s) localStorage.setItem("ikolearn.byok.v1", JSON.stringify(s)); if (ss) sessionStorage.setItem("ikolearn.byok.v1", JSON.stringify(ss)); }, [saved, session]);
  await p.goto(BASE + "/ikolearn" + query, { waitUntil: "networkidle" }); await p.waitForTimeout(600);
  return { ctx, p, errs, calls, exchanged };
};
const openSettings = async (p) => { await p.click("#settings-btn"); await p.waitForSelector("#settings-menu:not([hidden])"); await p.waitForSelector(".byok-panel", { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(300); };
const store = (p, which) => p.evaluate(([w, k]) => JSON.parse((w === "l" ? localStorage : sessionStorage).getItem(k) || "null"), [which, KEY]);
const chat = (p) => p.evaluate(() => fetch("/api/ikolearn/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then((r) => r.status));
const byokH = (c) => [c.h["x-ikolearn-provider"] ?? null, c.h["x-ikolearn-key"] ?? null, c.h["x-ikolearn-model"] ?? null];
const noH = (c) => byokH(c).every((x) => x === null);

// 1. off by default: not loaded until Settings, no BYOK headers; Settings shows it beside Books and Background sound
{
  const { ctx, p, errs, calls } = await open();
  ok(await p.evaluate(() => !window.IkoByok), "off by default: byok.js not loaded at once");
  await chat(p);
  ok(calls.length >= 1 && calls.every(noH), "off by default: no BYOK headers", JSON.stringify(calls.map((c) => c.path + " " + c.method)));
  await p.waitForTimeout(3000);
  await openSettings(p);
  ok(await p.evaluate(() => Boolean(window.IkoByok)), "opening Settings loads byok.js");
  ok((await p.locator(".byok-panel").count()) === 1, "AI Provider panel rendered once");
  ok((await p.locator(".amb-panel").count()) === 1, "Background sound panel still rendered");
  ok((await p.locator(".bk-toggle").count()) === 1, "Book suggestions toggle still rendered");
  ok((await p.getAttribute('.byok-panel .place-opts button[data-v="off"]', "aria-pressed")) === "true", "toggle shows Off by default");
  ok(/never stored or logged on our server/.test(await p.textContent(".byok-panel")), "privacy note shown");
  ok((await p.getAttribute(".byok-key", "type")) === "password", "key field is a password input");
  ok((await store(p, "l")) === null, "nothing stored until used");
  await p.waitForTimeout(1500);
  ok((await p.locator(".byok-panel").count()) === 1 && (await p.locator(".amb-panel").count()) === 1 && (await p.locator(".bk-toggle").count()) === 1, "no duplicate panels after observer ticks");
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}

// 2. manual key: saved, enabled, persists across reload, headers attached; toggle off removes them
{
  const { ctx, p, errs, calls } = await open();
  await openSettings(p);
  await p.selectOption(".byok-provider", "groq");
  await p.fill(".byok-key", "gsk_testkey_123456");
  await p.fill(".byok-model", "llama-3.1-8b-instant");
  await p.click(".byok-save");
  await p.click('.byok-panel .place-opts button[data-v="on"]'); await p.waitForTimeout(200);
  let l = await store(p, "l");
  ok(l && l.enabled && l.provider === "groq" && l.key === "gsk_testkey_123456" && l.model === "llama-3.1-8b-instant" && !l.sessionOnly, "manual key saved in localStorage", JSON.stringify(l));
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(600);
  ok(await p.evaluate(() => Boolean(window.IkoByok)), "enabled BYOK loads byok.js on page load");
  calls.length = 0; await chat(p);
  ok(JSON.stringify(byokH(calls[0])) === JSON.stringify(["groq", "gsk_testkey_123456", "llama-3.1-8b-instant"]), "enabled: BYOK headers attached after reload", JSON.stringify(byokH(calls[0])));
  await openSettings(p);
  ok((await p.getAttribute('.byok-panel .place-opts button[data-v="on"]', "aria-pressed")) === "true", "toggle shows On");
  ok((await p.inputValue(".byok-key")) !== "gsk_testkey_123456", "saved key shown masked");
  await p.click('.byok-panel .place-opts button[data-v="off"]'); await p.waitForTimeout(200);
  calls.length = 0; await chat(p);
  ok(noH(calls[0]), "toggled off: no BYOK headers (free tier)", JSON.stringify(byokH(calls[0])));
  l = await store(p, "l");
  ok(l && l.enabled === false && l.key === "gsk_testkey_123456", "off keeps the key but disables it", JSON.stringify(l));
  await p.click('.byok-panel .place-opts button[data-v="on"]'); await p.waitForTimeout(200);
  // session only
  await p.check(".byok-session input"); await p.waitForTimeout(200);
  l = await store(p, "l"); const ss = await store(p, "s");
  ok(l && l.sessionOnly === true && !l.key, "session only: key not in localStorage", JSON.stringify(l));
  ok(ss && ss.key === "gsk_testkey_123456", "session only: key in sessionStorage", JSON.stringify(ss));
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(600);
  calls.length = 0; await chat(p);
  ok(byokH(calls[0])[1] === "gsk_testkey_123456", "session only: reload in the same tab keeps the key", JSON.stringify(byokH(calls[0])));
  await openSettings(p);
  await p.uncheck(".byok-session input"); await p.waitForTimeout(200);
  l = await store(p, "l");
  ok(l && l.key === "gsk_testkey_123456" && !l.sessionOnly && (await store(p, "s")) === null, "back to remembered: key in localStorage, sessionStorage cleared", JSON.stringify(l));
  await p.check(".byok-session input"); await p.waitForTimeout(200);
  await p.click(".byok-clear"); await p.waitForTimeout(200);
  l = await store(p, "l");
  ok((await store(p, "s")) === null && (!l || !l.key) && (!l || !l.enabled), "Clear key removes it from both storages", JSON.stringify(l));
  calls.length = 0; await chat(p);
  ok(noH(calls[0]), "after clear: no BYOK headers");
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}

// 3. session-only key is gone in a new tab session (sessionStorage cleared)
{
  const { ctx, p, calls } = await open({ saved: { v: 1, enabled: true, provider: "openai", model: "", sessionOnly: true } });
  calls.length = 0; await chat(p);
  ok(noH(calls[0]), "session only without a session key: free tier");
  await ctx.close();
}

// 4. Test connection: success and error states
{
  let mode = "ok";
  const { ctx, p, calls, errs } = await open({ api: (pth) => (pth === "/api/ikolearn/byok/test" ? (mode === "ok" ? { status: 200, body: JSON.stringify({ ok: true, provider: "openai", model: "gpt-4o-mini" }) } : { status: 400, body: JSON.stringify({ ok: false, error: "invalid_key" }) }) : null) });
  await openSettings(p);
  await p.selectOption(".byok-provider", "openai");
  await p.fill(".byok-key", "sk-test-abcdefgh");
  calls.length = 0;
  await p.click(".byok-test"); await p.waitForTimeout(500);
  const t = calls.find((c) => c.path === "/api/ikolearn/byok/test");
  ok(t && JSON.stringify(byokH(t)) === JSON.stringify(["openai", "sk-test-abcdefgh", "gpt-4o-mini"]), "Test connection calls /api/ikolearn/byok/test with the headers", JSON.stringify(t && byokH(t)));
  ok(/Connected to OpenAI \(gpt-4o-mini\)/.test(await p.textContent(".byok-status")), "success state shown", await p.textContent(".byok-status"));
  mode = "bad";
  await p.click(".byok-test"); await p.waitForTimeout(500);
  ok(/not accepted/.test(await p.textContent(".byok-status")), "error state shown", await p.textContent(".byok-status"));
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}

// 5. OpenRouter PKCE callback
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem("pkce-seeded")) { sessionStorage.setItem("pkce-seeded", "1"); sessionStorage.setItem("ikolearn.or.pkce.v1", "verifier-abc"); } });
  const { p, exchanged, calls, errs } = await open({ ctx, query: "?code=test_code" });
  await p.waitForTimeout(1500);
  ok(exchanged.length === 1 && exchanged[0].code === "test_code" && exchanged[0].code_verifier === "verifier-abc" && exchanged[0].code_challenge_method === "S256", "code exchanged with the PKCE verifier", JSON.stringify(exchanged));
  ok(!/[?&]code=/.test(p.url()), "?code= stripped from the URL", p.url());
  const l = await store(p, "l");
  ok(l && l.key === "sk-or-v1-testkey123" && l.provider === "openrouter" && l.enabled === true, "OpenRouter key stored and enabled", JSON.stringify(l));
  ok((await p.evaluate(() => sessionStorage.getItem("ikolearn.or.pkce.v1"))) === null, "verifier removed after use");
  calls.length = 0; await chat(p);
  ok(JSON.stringify(byokH(calls[0])) === JSON.stringify(["openrouter", "sk-or-v1-testkey123", "openai/gpt-4o-mini"]), "OpenRouter headers attached, default model", JSON.stringify(byokH(calls[0])));
  await openSettings(p);
  ok(/Connected to OpenRouter/.test(await p.textContent(".byok-status")), "confirmation in Settings", await p.textContent(".byok-status"));
  ok(await p.isVisible(".byok-disconnect") && !(await p.isVisible(".byok-connect")), "Disconnect shown when connected");
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}

// 6. Connect button starts PKCE (verifier saved, redirect to openrouter with S256 challenge)
{
  const { ctx, p } = await open();
  await openSettings(p);
  await Promise.all([p.waitForURL(/openrouter\.ai\/auth/, { timeout: 8000 }).catch(() => {}), p.click(".byok-connect")]);
  const u = new URL(p.url());
  ok(u.host === "openrouter.ai" && u.searchParams.get("code_challenge_method") === "S256" && (u.searchParams.get("code_challenge") || "").length >= 43 && /\/ikolearn$/.test(u.searchParams.get("callback_url") || ""), "Connect redirects to OpenRouter with a S256 challenge", p.url());
  await ctx.close();
}

// 7. free-tier 429 shows the gentle nudge
{
  const { ctx, p } = await open({ api: () => ({ status: 429, body: JSON.stringify({ ok: false, error: "ip_rate" }) }) });
  await p.waitForFunction(() => window.IkoByok, null, { timeout: 6000 });
  await p.evaluate(() => { const d = document.createElement("p"); d.className = "l-intro"; d.textContent = "breather"; document.body.appendChild(d); });
  await chat(p); await p.waitForTimeout(800);
  ok((await p.locator(".byok-nudge").count()) === 1, "429 on the free tier shows the Settings hint");
  await ctx.close();
}
await browser.close(); server.close();

// 8. server: header parsing, allowlist, origin, test route, pass-through with mocked upstream
{
  const B = await import(pathToFileURL(path.resolve("lib/ikolearn/byok.ts")).href);
  const S = await import(pathToFileURL(path.resolve("lib/ikolearn/service.ts")).href);
  const H = (o) => new Headers(o);
  ok(B.readByok(H({})).kind === "none", "server: no headers = not BYOK");
  const r1 = B.readByok(H({ "x-ikolearn-provider": "evil", "x-ikolearn-key": "abcdefgh123" }));
  ok(r1.kind === "bad" && r1.out.status === 400, "server: unknown provider 400");
  const r2 = B.readByok(H({ "x-ikolearn-key": "abcdefgh123" }));
  ok(r2.kind === "bad" && r2.out.status === 400, "server: key without provider 400");
  const r3 = B.readByok(H({ "x-ikolearn-provider": "openai" }));
  ok(r3.kind === "bad" && r3.out.body.error === "missing_key", "server: provider without key 400");
  const r4 = B.readByok(H({ "x-ikolearn-provider": "openai", "x-ikolearn-key": "sk-abc12345", "x-ikolearn-model": "bad model!" }));
  ok(r4.kind === "ok" && r4.byok.model === B.BYOK_DEFAULT_MODEL.openai, "server: bad model format falls back to default");
  ok(Object.values(B.BYOK_BASE).every((u) => u.startsWith("https://")), "server: all endpoints hardcoded https");
  const env = { GEMINI_API_KEY: "server-key" };
  const t = (o, extra = {}) => B.byokTest({ headers: H(o), rawBody: "{}", origin: "https://ikosagon.com", host: "ikosagon.com", ip: "9.9.9." + Math.floor(Math.random() * 250), env, ...extra }, async () => { throw new Error("no call expected"); });
  ok((await t({ "x-ikolearn-provider": "openai", "x-ikolearn-key": "sk-abc12345" }, { origin: "https://evil.example" })).status === 403, "test route: bad origin 403");
  ok((await t({})).status === 400, "test route: missing key 400");
  ok((await t({ "x-ikolearn-provider": "https://evil.example", "x-ikolearn-key": "sk-abc12345" })).status === 400, "test route: arbitrary provider/baseURL 400");
  const seen = [];
  const upstream = (status, body) => async (url, init) => { seen.push({ url: String(url), h: Object.fromEntries(new Headers(init.headers).entries()), body: JSON.parse(init.body) }); return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }); };
  const tt = (o, up) => B.byokTest({ headers: H(o), rawBody: JSON.stringify({ baseURL: "http://169.254.169.254/" }), origin: "https://ikosagon.com", host: "ikosagon.com", ip: "8.8.4." + Math.floor(Math.random() * 250), env }, up);
  let o = await tt({ "x-ikolearn-provider": "openrouter", "x-ikolearn-key": "sk-or-secret-xyz" }, upstream(200, { choices: [{ message: { content: "{\"ok\":\"ok\"}" } }] }));
  ok(o.status === 200 && o.body.ok && o.body.provider === "openrouter", "test route: ok", JSON.stringify(o));
  ok(seen[0].url === "https://openrouter.ai/api/v1/chat/completions" && seen[0].h["http-referer"] === "https://ikosagon.com" && seen[0].h["x-title"] === "IkoLearn", "openrouter endpoint fixed, referer headers", seen[0].url);
  o = await tt({ "x-ikolearn-provider": "anthropic", "x-ikolearn-key": "sk-ant-secret", "x-ikolearn-model": "claude-x" }, upstream(200, { content: [{ text: "ok" }] }));
  ok(o.status === 200 && seen[1].url === "https://api.anthropic.com/v1/messages" && seen[1].h["x-api-key"] === "sk-ant-secret" && seen[1].h["anthropic-version"] === "2023-06-01" && typeof seen[1].body.system === "string" && seen[1].body.model === "claude-x", "anthropic endpoint, headers and system field", seen[1].url);
  o = await tt({ "x-ikolearn-provider": "gemini", "x-ikolearn-key": "AIzaSyTestTestTestTestTest" }, upstream(200, { candidates: [{ content: { parts: [{ text: "{\"ok\":\"ok\"}" }] } }] }));
  ok(o.status === 200 && /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\//.test(seen[2].url), "gemini native endpoint", seen[2].url);
  for (const [st, code] of [[401, "invalid_key"], [402, "insufficient_credits"], [429, "provider_rate_limit"], [404, "model_not_found"], [500, "provider_error"]]) {
    o = await tt({ "x-ikolearn-provider": "openai", "x-ikolearn-key": "sk-leak-me-please" }, upstream(st, { error: { message: "bad key sk-leak-me-please at http://internal" } }));
    ok(o.body.ok === false && o.body.error === code && !JSON.stringify(o.body).includes("sk-leak") && !JSON.stringify(o.body).includes("internal"), "test route: upstream " + st + " -> " + code + ", no leak", JSON.stringify(o));
  }
  // prepare(): BYOK skips free-tier limits, bad headers 400, env carries BYOK without touching process.env
  const state = S.createLearnState();
  const body = JSON.stringify({ mode: "chat", name: "Maya", messages: [{ role: "user", text: "hi" }], cloud: "", parents: [] });
  const base = { rawBody: body, origin: "https://ikosagon.com", host: "ikosagon.com", ip: "3.3.3.3", env: {}, state };
  ok(S.prepare({ ...base }).out?.status === 503, "prepare: free tier without server key 503");
  const pb = S.prepare({ ...base, headers: H({ "x-ikolearn-provider": "groq", "x-ikolearn-key": "gsk_abcdefgh" }) });
  ok(pb.ok && pb.byok && B.byokOf(pb.env)?.provider === "groq" && !("x" in process.env), "prepare: BYOK works without a server key, config on request env", JSON.stringify(pb.ok));
  ok(S.prepare({ ...base, headers: H({ "x-ikolearn-provider": "nope", "x-ikolearn-key": "gsk_abcdefgh" }) }).out?.status === 400, "prepare: unknown provider 400");
  ok(S.prepare({ ...base, headers: H({ "x-ikolearn-provider": "groq", "x-ikolearn-key": "gsk_abcdefgh" }), origin: "https://evil.example" }).out?.status === 403, "prepare: BYOK still needs a good origin");
  const pf = S.prepare({ ...base, env, headers: H({}) });
  ok(pf.ok && !pf.byok && B.byokOf(pf.env) === null, "prepare: no headers = free tier unchanged");
}
console.log("byok e2e: " + pass + " passed" + (fails.length ? ", " + fails.length + " FAILED\n  x " + fails.join("\n  x ") : ""));
process.exit(fails.length ? 1 : 0);
