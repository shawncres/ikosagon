// IkoLearn background sound (public/ikolearn/ambient.js): theme-driven ambient drone, track library with fallback.
// Run: IKOLEARN_PW=<dir> node scripts/ikolearn-ambient-e2e.mjs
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
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--autoplay-policy=no-user-gesture-required"] });

// stub AudioContext: counts creations, oscillators, buffer sources and gain ramps (crossfades)
const STUB = () => {
  window.__ac = { made: 0, osc: 0, bufsrc: 0, loops: 0, ramps: 0, suspended: 0, resumed: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() { window.__ac.ramps++; }, linearRampToValueAtTime() { window.__ac.ramps++; }, setTargetAtTime() { window.__ac.ramps++; }, cancelScheduledValues() {} });
  const node = (extra) => Object.assign({ connect(d) { return d; }, disconnect() {} }, extra || {});
  function Fake() {
    window.__ac.made++; this.state = "running"; this.sampleRate = 8000; this.currentTime = 0; this.destination = node();
    window.__fakeCtx = this;
  }
  Fake.prototype.createGain = () => node({ gain: param() });
  Fake.prototype.createOscillator = () => { window.__ac.osc++; return node({ type: "sine", frequency: param(), detune: param(), start() {}, stop() {} }); };
  Fake.prototype.createBiquadFilter = () => node({ type: "", frequency: param(), Q: param() });
  Fake.prototype.createBuffer = (ch, len) => ({ getChannelData: () => new Float32Array(len) });
  Fake.prototype.createBufferSource = () => { window.__ac.bufsrc++; const s = node({ buffer: null, loop: false, start() { if (s.loop && s.buffer && s.buffer.track) window.__ac.loops++; }, stop() {} }); return s; };
  Fake.prototype.decodeAudioData = (b, res) => { const v = { track: true }; if (res) res(v); return Promise.resolve(v); };
  Fake.prototype.suspend = function () { window.__ac.suspended++; this.state = "suspended"; return Promise.resolve(); };
  Fake.prototype.resume = function () { window.__ac.resumed++; this.state = "running"; return Promise.resolve(); };
  window.AudioContext = Fake; window.webkitAudioContext = Fake;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => Boolean(window.__hidden) });
};
const SEED = () => {
  const C = window.IkoCloud, T = Date.now() - 3 * 864e5, c = C.create("Maya", T);
  C.applyCreate(c, { items: [{ node: { name: "Volcanoes", chain: ["Earth Science"] }, card: { title: "Volcanoes", blurb: "Mountains.", goal: "" }, children: ["Magma", "Eruptions"].map((x, i) => ({ name: x, order: i + 1, score: 0.8, why: "", role: "core" })) }] }, { t: T });
  c.profile.onboarded = T;
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, chat: 1, draw: 1 } }));
};
const MOODS = JSON.parse(fs.readFileSync(path.join(ROOT, "ikolearn/ambient/manifest.json"), "utf8")).moods;
const open = async ({ saved = null, present = null, theme = "light" } = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: "America/Toronto" });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = [], reqs = [];
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("request", (r) => { const u = new URL(r.url()); if (u.origin !== BASE && !u.protocol.startsWith("data")) reqs.push(r.url()); if (/\/ambient\/.*\.mp3$/.test(u.pathname)) reqs.push("MP3 " + u.pathname); });
  await p.addInitScript(STUB);
  await p.route("**/api/ikolearn/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  if (present) await p.route("**/ikolearn/ambient/manifest.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ present, moods: MOODS }) }));
  await p.route("**/ikolearn/ambient/*.mp3", (r) => r.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.alloc(64) }));
  await p.goto(BASE + "/ikolearn"); await p.evaluate(SEED);
  await p.evaluate(([s, t]) => { if (s) localStorage.setItem("ikolearn.ambient.v1", JSON.stringify(s)); localStorage.setItem("ikolearn-theme", t); }, [saved, theme]);
  await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  return { ctx, p, errs, reqs };
};
const ac = (p) => p.evaluate(() => window.__ac);
const ast = (p) => p.evaluate(() => (window.IkoAmbient ? IkoAmbient.state() : null));
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("ikolearn.ambient.v1") || "null"));
const openSettings = async (p) => { await p.click("#settings-btn"); await p.waitForSelector("#settings-menu:not([hidden])"); await p.waitForFunction(() => window.IkoAmbient, null, { timeout: 6000 }).catch(() => {}); await p.waitForSelector(".amb-panel", { timeout: 6000 }).catch(() => {}); };
const closeSettings = async (p) => { await p.keyboard.press("Escape"); await p.waitForTimeout(300); };

// 1. off by default, no AudioContext, no ambient.js loaded
{
  const { ctx, p, errs, reqs } = await open();
  ok(await p.evaluate(() => !window.IkoAmbient), "off by default: ambient.js not loaded until needed");
  await p.mouse.click(400, 400); await p.waitForTimeout(300);
  ok((await ac(p)).made === 0, "off by default: no AudioContext created");
  ok((await p.locator(".amb-mute").count()) === 0, "off by default: no mute control");
  await openSettings(p);
  ok(await p.evaluate(() => Boolean(window.IkoAmbient)), "opening Settings loads ambient.js");
  const place = await p.evaluate(() => [...document.querySelectorAll("#settings-menu .hc-ph")].map((x) => x.textContent));
  ok(place.indexOf("Background sound") > place.indexOf("Theme") && place.indexOf("Background sound") < place.indexOf("Font"), "Background sound sits near Theme", place.join("|"));
  ok((await p.getAttribute('.amb-panel button[data-v="off"]', "aria-pressed")) === "true", "toggle shows Off by default");
  ok((await ac(p)).made === 0, "Settings opened, still off: no AudioContext");
  ok(!reqs.some((u) => /MP3/.test(u)), "no mp3 requested while nothing is present");
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}
// 2. toggle starts after a gesture; volume persists; mute
{
  const { ctx, p, errs } = await open();
  await openSettings(p);
  await p.click('.amb-panel button[data-v="on"]'); await p.waitForTimeout(700);
  const a = await ac(p);
  ok(a.made === 1 && a.osc >= 4, "toggle On (a click) creates the AudioContext and starts the drone", JSON.stringify(a));
  const s1 = await saved(p);
  ok(s1 && s1.on === true, "on stored under ikolearn.ambient.v1", JSON.stringify(s1));
  ok((await ast(p)).kind === "drone", "with no tracks present, the generative drone plays", JSON.stringify(await ast(p)));
  ok((await p.locator(".amb-mute").count()) === 1, "mute control appears in the main UI when sound is on");
  await p.locator(".amb-slider").fill("30"); await p.waitForTimeout(200);
  const s2 = await saved(p);
  ok(s2 && Math.abs(s2.vol - 0.3) < 0.001, "volume saved", JSON.stringify(s2));
  await closeSettings(p);
  await p.reload({ waitUntil: "networkidle" }); await p.waitForFunction(() => window.IkoAmbient, null, { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(500);
  ok(Math.abs((await ast(p)).vol - 0.3) < 0.001, "volume persists after reload");
  ok((await ast(p)).on === true, "on persists after reload");
  ok((await ac(p)).made === 0, "after reload, saved on waits for a gesture: no AudioContext yet", JSON.stringify(await ac(p)));
  await p.mouse.click(500, 500); await p.waitForTimeout(700);
  ok((await ac(p)).made === 1, "after the first gesture it starts", JSON.stringify(await ac(p)));
  // mute
  await p.click(".amb-mute"); await p.waitForTimeout(200);
  ok((await saved(p)).muted === true && (await p.getAttribute(".amb-mute", "aria-pressed")) === "true", "mute button mutes and saves");
  await p.click(".amb-mute"); await p.waitForTimeout(200);
  ok((await saved(p)).muted === false, "mute button unmutes");
  // tab hidden
  const before = await ac(p);
  await p.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForTimeout(1000);
  ok((await ac(p)).suspended > before.suspended, "tab hidden: audio suspended", JSON.stringify(await ac(p)));
  await p.evaluate(() => { window.__hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
  await p.waitForTimeout(500);
  ok((await ast(p)).ctx === "running", "tab visible again: resumes");
  // turn off removes mute control
  await openSettings(p); await p.click('.amb-panel button[data-v="off"]'); await p.waitForTimeout(300);
  ok((await saved(p)).on === false && (await p.locator(".amb-mute").count()) === 0, "Off: saved and mute control removed");
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}
// 3. palette change -> different synth params and a crossfade
{
  const { ctx, p, errs } = await open({ saved: { v: 1, on: true, vol: 0.5, muted: false } });
  await p.waitForFunction(() => window.IkoAmbient, null, { timeout: 6000 }).catch(() => {});
  await p.mouse.click(500, 500); await p.waitForTimeout(800);
  const p1 = (await ast(p)).params;
  const r1 = (await ac(p)).ramps;
  await p.evaluate(() => { document.documentElement.setAttribute("data-theme", "dark"); localStorage.setItem("ikolearn-theme", "dark"); window.dispatchEvent(new CustomEvent("ikotheme", { detail: { theme: "dark" } })); });
  await p.waitForTimeout(900);
  const p2 = (await ast(p)).params;
  const r2 = (await ac(p)).ramps;
  ok(p1 && p2 && (p1.root !== p2.root || p1.cutoff !== p2.cutoff || p1.key !== p2.key), "palette change yields different synth params", JSON.stringify([p1 && [p1.root, p1.cutoff, p1.key, p1.mode], p2 && [p2.root, p2.cutoff, p2.key, p2.mode]]));
  ok(p1 && p2 && p2.light < p1.light && p2.cutoff < p1.cutoff, "dark theme: deeper and less bright", JSON.stringify([p1 && p1.light, p2 && p2.light]));
  ok(r2 > r1 + 1, "theme change crossfades (gain ramps scheduled)", r1 + " -> " + r2);
  // custom colours
  await p.evaluate(() => { document.documentElement.style.setProperty("--accent", "#2a6fd6"); document.documentElement.style.setProperty("--paper", "#e8f0ff"); });
  await p.waitForTimeout(900);
  const p3 = (await ast(p)).params;
  ok(p3 && p2 && p3.key !== p2.key, "custom accent colour changes the key", JSON.stringify([p2 && p2.key, p3 && p3.key]));
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}
// 4. manifest: track when present, fallback otherwise
{
  const files = MOODS.map((m) => m.file);
  const { ctx, p, errs, reqs } = await open({ saved: { v: 1, on: true, vol: 0.5, muted: false }, present: files });
  await p.waitForFunction(() => window.IkoAmbient, null, { timeout: 6000 }).catch(() => {});
  await p.mouse.click(500, 500); await p.waitForTimeout(1200);
  const s = await ast(p);
  ok(s && s.kind === "track", "manifest lists the mood's file as present: the track plays", JSON.stringify(s && [s.kind, s.mood]));
  ok((await ac(p)).loops >= 1, "the mp3 loop is set to loop");
  ok(s && s.mood && files.includes(s.mood.file), "a mood was chosen from the manifest", JSON.stringify(s && s.mood));
  ok(reqs.filter((u) => /^MP3/.test(u)).length === 1, "only the chosen track is fetched (no probing)", reqs.filter((u) => /^MP3/.test(u)).join(","));
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}
{
  const { ctx, p, errs, reqs } = await open({ saved: { v: 1, on: true, vol: 0.5, muted: false }, present: [] });
  await p.waitForFunction(() => window.IkoAmbient, null, { timeout: 6000 }).catch(() => {});
  await p.mouse.click(500, 500); await p.waitForTimeout(1200);
  const s = await ast(p);
  ok(s && s.kind === "drone" && s.mood && s.mood.track === false, "no file present: falls back to the drone", JSON.stringify(s && [s.kind, s.mood]));
  ok(!reqs.some((u) => /^MP3/.test(u)), "fallback fetches no mp3");
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}
await browser.close(); server.close();
console.log("ambient e2e: " + pass + " passed" + (fails.length ? ", " + fails.length + " FAILED" : ""));
fails.forEach((f) => console.log("  x " + f));
process.exit(fails.length ? 1 : 0);
