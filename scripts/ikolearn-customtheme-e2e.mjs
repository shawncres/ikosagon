// Custom colours (public/ikolearn/theme-custom.js): Iko palettes from /api/ikolearn/theme (mocked), validation, contrast
// guardrails, accent picker, Reset to theme, persistence with no flash, cloud and EPUB colours, across the 3 base themes at 1280 and 390x700.
// Run: IKOLEARN_PW=<dir with playwright-core> node scripts/ikolearn-customtheme-e2e.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
if (!process.env.IKOLEARN_PW) { console.log("skipped"); process.exit(0); }
const { chromium } = await import(pathToFileURL(path.join(process.env.IKOLEARN_PW, "index.mjs")).href);
const ROOT = path.resolve("public");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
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
const KEY = "ikolearn.theme.custom.v1";

const lum = (h) => { h = h.trim(); let c; if (h.startsWith("#")) c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); else c = h.match(/[\d.]+/g).slice(0, 3).map(Number); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const SEED = () => {
  const C = window.IkoCloud, now = Date.now(), c = C.create("Maya", now - 9 * 864e5);
  C.applyCreate(c, { items: [{ node: { name: "Photosynthesis", chain: ["Plants"] }, card: { title: "Photosynthesis", blurb: "Plants in plain words.", goal: "" }, children: ["Growing Seeds", "Seed Parts"].map((n, j) => ({ name: n, order: j + 1, score: 0.8, why: "", role: "core", blurb: n })) }] });
  c.profile.onboarded = now - 8 * 864e5;
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.lessons", JSON.stringify({}));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, deck: 1, iko: 1, grow: 1 } }));
};
const EARLY = () => {
  window.__early = [];
  const tick = () => { if (document.documentElement && document.body) { const s = getComputedStyle(document.documentElement); window.__early.push((document.documentElement.style.getPropertyValue("--paper").trim() || s.getPropertyValue("--paper").trim()) + "|" + document.documentElement.getAttribute("data-theme")); return; } requestAnimationFrame(tick); };
  new MutationObserver(() => { if (document.body && !window.__early.length) { const s = getComputedStyle(document.documentElement); window.__early.push((document.documentElement.style.getPropertyValue("--paper").trim() || s.getPropertyValue("--paper").trim()) + "|" + document.documentElement.getAttribute("data-theme")); } }).observe(document, { childList: true, subtree: true });
  window.__fills = [];
  const f = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t) { if (window.__fills.length < 20000) window.__fills.push(String(this.fillStyle)); return f.apply(this, arguments); };
};

let reply = null;
const open = async ({ width, height, theme }) => {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500, timezoneId: "America/Toronto" });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = [], calls = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(EARLY);
  await p.route("**/api/ikolearn/**", (r) => {
    const u = new URL(r.request().url()).pathname; calls.push(u);
    if (u === "/api/ikolearn/theme" && reply) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reply) });
    return r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' });
  });
  await p.goto(BASE + "/ikolearn");
  await p.evaluate(SEED);
  await p.evaluate((t) => localStorage.setItem("ikolearn-theme", t), theme);
  await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" });
  await p.waitForTimeout(700);
  return { ctx, p, errs, calls };
};
const vars = (p) => p.evaluate(() => { const s = getComputedStyle(document.documentElement), o = {}; ["--paper", "--sheet", "--ink", "--soft", "--accent", "--accent-ink", "--glow-a", "--rule", "--pebble"].forEach((k) => (o[k] = s.getPropertyValue(k).trim())); o.theme = document.documentElement.getAttribute("data-theme"); return o; });
const stored = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), KEY);
const loadModule = async (p) => { await p.evaluate(() => { const s = document.getElementById("settings-menu"); if (!s || s.hidden) document.getElementById("settings-btn").click(); }); await p.waitForFunction(() => window.IkoCustomTheme, null, { timeout: 8000 }); await p.waitForSelector("#settings-menu .ct-panel", { state: "attached" }); };
const askIko = async (p, text) => {
  await p.evaluate(() => { const s = document.getElementById("settings-menu"); if (s && !s.hidden) document.getElementById("settings-btn").click(); });
  await p.click("#iko"); await p.waitForTimeout(400);
  await p.fill("#iko-in", text);
  await p.$eval("#iko-form", (f) => f.requestSubmit());
};

const PAL = { light: { background: "#e8f0e0", surface: "#f4f8ee", text: "#1f2d1a", muted: "#4a5a42", accent: "#2f6b3a", rule: "#b8ccb0", glow: "#6aa86a" },
  dark: { background: "#14201a", surface: "#1d2c24", text: "#e3efe4", muted: "#a9bfae", accent: "#8fd19e", rule: "#3a5244", glow: "#7fcf95" },
  ikosagon: { background: "#020a14", surface: "#071422", text: "#e8f4ff", muted: "#a8c4dc", accent: "#4db8ff", rule: "#1f4a70", glow: "#4db8ff" } };

for (const [width, height] of [[1280, 800], [390, 700]]) for (const theme of ["light", "dark", "ikosagon"]) {
  const tag = theme + " " + width;
  const { ctx, p, errs, calls } = await open({ width, height, theme });
  const base = await vars(p);
  await loadModule(p);
  ok(await p.$("#settings-menu .ct-panel .ct-pick") !== null && await p.$("#settings-menu .ct-reset") !== null, tag + ": Settings has the Iko colour box, accent picker and Reset to theme");
  ok((await stored(p)) === null, tag + ": nothing stored before a custom theme");

  reply = { ok: true, base: theme, colors: { ...PAL[theme], font: "Comic Sans", "--radius": "0px", layout: "wide" } };
  const before = calls.length;
  await askIko(p, "make it feel like a forest at dusk");
  await p.waitForFunction((k) => localStorage.getItem(k), KEY, { timeout: 6000 }).catch(() => {});
  await p.waitForTimeout(500);
  let v = await vars(p), st = await stored(p);
  ok(calls.slice(before).filter((u) => u === "/api/ikolearn/theme").length === 1 && !calls.slice(before).includes("/api/ikolearn/chat"), tag + ": one theme call, no chat call", calls.slice(before).join(","));
  ok(st && st.base === theme && v["--paper"] === PAL[theme].background && v["--accent"] === PAL[theme].accent && v["--ink"] === PAL[theme].text, tag + ": valid palette applies to CSS vars", JSON.stringify({ st, v }));
  ok(st && !("font" in st.req.colors) && !("--radius" in st.vars) && Object.keys(st.vars).every((k) => /^--[a-z-]+$/.test(k)), tag + ": unknown keys dropped; only colour variables overridden", JSON.stringify(st && st.vars));
  ok(v.theme === theme, tag + ": base theme kept", v.theme);
  const lines = await p.$$eval(".ct-line.model", (n) => n.map((x) => x.textContent + (x.querySelector(".ct-reset") ? " [reset]" : "")));
  ok(lines.some((t) => /^Done\./.test(t) && /\[reset\]/.test(t)), tag + ": Iko confirms with a short line and offers Reset", lines.join(" | "));
  await p.evaluate(() => window.__fills.splice(0));
  await p.waitForTimeout(1200);
  const fills = await p.evaluate(() => window.__fills.slice());
  ok(fills.some((f) => f.toLowerCase() === PAL[theme].text), tag + ": the cloud canvas draws labels in the custom ink", fills.slice(-12).join(","));

  const ep = await p.evaluate(async () => { const c = IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")); const id = c.order.find((x) => c.nodes[x].label === "Growing Seeds"); const data = { cloud: c, lessons: { [id]: { at: Date.now(), ans: [], text: "INTRO: Growing seeds.\nEXPLAIN: Seeds grow.\nNEXT: Next." } } }; const look = { theme: localStorage.getItem("ikolearn-theme") }; const r = await IkoEpub.pngs(data, {}); const b = IkoEpub.fromState(data, { png: r, look }); const k = IkoEpub.fromState(data, { png: await IkoEpub.pngs(data, { kindle: true }), look, kindle: true }); return { b: b.bytes ? Array.from(b.bytes) : null, k: k.bytes ? Array.from(k.bytes) : null, kindle: k.kindle }; });
  const txt = ep.b ? Buffer.from(ep.b).toString("latin1").toLowerCase() : "";
  const ktxt = ep.k ? Buffer.from(ep.k).toString("latin1") : "";
  const ep0 = await p.evaluate(async (saved) => { localStorage.removeItem("ikolearn.theme.custom.v1"); const c = IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")); const id = c.order.find((x) => c.nodes[x].label === "Growing Seeds"); const data = { cloud: c, lessons: { [id]: { at: 1, ans: [], text: "INTRO: Growing seeds.\nEXPLAIN: Seeds grow.\nNEXT: Next." } } }; const look = { theme: localStorage.getItem("ikolearn-theme") }; const b = IkoEpub.fromState(data, { png: await IkoEpub.pngs(data, {}), look }); localStorage.setItem("ikolearn.theme.custom.v1", saved); return Array.from(b.bytes); }, await p.evaluate((k) => localStorage.getItem(k), KEY));
  const txt0 = Buffer.from(ep0).toString("latin1").toLowerCase();
  const cols = (t) => new Set(t.match(/#[0-9a-f]{6}/g) || []);
  const added = [...cols(txt)].filter((c) => !cols(txt0).has(c));
  ok(ep.b && txt !== txt0 && added.length > 0, tag + ": EPUB uses the custom palette (colours differ from the base theme's book)", added.join(","));
  ok(ep.k && ep.kindle, tag + ": Kindle-friendly book still builds", String(ep.kindle));
  void ktxt;

  await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" });
  await p.waitForTimeout(800);
  const early = await p.evaluate(() => window.__early[0]);
  v = await vars(p);
  ok(v["--paper"] === PAL[theme].background && (await stored(p)) !== null, tag + ": custom theme persists across reload", JSON.stringify(v));
  ok(early && early.split("|")[0] === PAL[theme].background, tag + ": no flash: custom paper is set before the body appears", String(early));

  await loadModule(p);
  await p.$eval("#settings-menu .ct-reset", (b) => b.click());
  await p.waitForTimeout(200);
  v = await vars(p);
  ok((await stored(p)) === null && v["--paper"] === base["--paper"] && v["--accent"] === base["--accent"] && v.theme === theme, tag + ": Reset to theme restores the base", JSON.stringify(v));

  reply = { ok: true, base: "neon", colors: { background: "red", accent: "#12", text: "url(x)", surface: "rgb(1,2,3)", radius: "#000000" } };
  const bad = await p.evaluate(() => IkoCustomTheme.applyPalette({ base: "neon", colors: { background: "red", accent: "#12", text: "url(x)", surface: "rgb(1,2,3)", radius: "#000000", "--paper": "#000000" } }));
  v = await vars(p);
  ok(bad === null && (await stored(p)) === null && v["--paper"] === base["--paper"], tag + ": invalid keys and values rejected", JSON.stringify(v));
  const part = await p.evaluate((b) => IkoCustomTheme.applyPalette({ base: b, colors: { accent: "#3366CC", background: "blue", font: "#000000" } }), theme);
  st = await stored(p);
  ok(part && st.req.colors.accent === "#3366cc" && !("background" in st.req.colors) && !("font" in st.req.colors), tag + ": mixed palette keeps only valid known colours", JSON.stringify(st && st.req));
  await p.evaluate(() => IkoCustomTheme.reset());

  const darkBase = theme !== "light";
  const low = darkBase ? { background: "#101010", surface: "#181818", text: "#2a2a2a", muted: "#303030", accent: "#1a1a40" } : { background: "#ffffff", surface: "#f8f8f8", text: "#dddddd", muted: "#e5e5e5", accent: "#fff4a0" };
  await p.evaluate(([b, c]) => IkoCustomTheme.applyPalette({ base: b, colors: c }), [theme, low]);
  v = await vars(p);
  const rs = [ratio(v["--ink"], v["--paper"]), ratio(v["--ink"], v["--sheet"]), ratio(v["--soft"], v["--paper"]), ratio(v["--accent"], v["--paper"]), ratio(v["--accent"], v["--sheet"])];
  ok(rs[0] >= 4.5 && rs[1] >= 4.5 && rs[2] >= 4.5 && rs[3] >= 3 && rs[4] >= 3, tag + ": low-contrast palette corrected to passing ratios", rs.map((x) => x.toFixed(2)).join(" "));
  ok(darkBase ? lum(v["--paper"]) < 0.2 : lum(v["--paper"]) > 0.5, tag + ": stays dark/light like the base", v["--paper"]);
  await p.evaluate(([b, c]) => IkoCustomTheme.applyPalette({ base: b, colors: c }), [theme, darkBase ? { background: "#fdfdf0", accent: "#88cc88" } : { background: "#050505", accent: "#224422" }]);
  v = await vars(p);
  ok(darkBase ? lum(v["--paper"]) < 0.2 : lum(v["--paper"]) > 0.5, tag + ": a background that fights the base is replaced", v["--paper"]);
  await p.evaluate(() => IkoCustomTheme.reset());

  await loadModule(p);
  await p.$eval("#settings-menu .ct-pick", (i, c) => { i.value = c; i.dispatchEvent(new Event("change", { bubbles: true })); }, darkBase ? "#203060" : "#f7f2a0");
  await p.waitForTimeout(200);
  v = await vars(p); st = await stored(p);
  ok(st && st.src === "accent" && v["--paper"] === base["--paper"] && v["--accent"] !== base["--accent"], tag + ": accent picker changes the accent, keeps the paper", JSON.stringify(v));
  ok(ratio(v["--accent"], v["--paper"]) >= 3 && ratio(v["--accent"], v["--sheet"]) >= 3, tag + ": accent picker result passes 3:1", ratio(v["--accent"], v["--paper"]).toFixed(2) + " " + ratio(v["--accent"], v["--sheet"]).toFixed(2));
  ok(st && st.vars["--glow-a"] && st.vars["--glow-a"] !== base["--glow-a"], tag + ": accent derives glow tints", String(st && st.vars["--glow-a"]));

  await askIko(p, "reset theme");
  await p.waitForTimeout(300);
  v = await vars(p);
  ok((await stored(p)) === null && v["--accent"] === base["--accent"], tag + ": 'reset theme' in chat restores the base");
  const w = await p.evaluate(() => [IkoCustomTheme.wants("dark mode"), IkoCustomTheme.wants("switch to light"), IkoCustomTheme.wants("make it feel like a forest at dusk")]);
  ok(w[0] === "" && w[1] === "" && w[2] === "theme", tag + ": plain light/dark requests stay with the existing switch", JSON.stringify(w));
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + ": no horizontal overflow");
  ok(errs.length === 0, tag + ": no page errors", errs.join(" | "));
  await ctx.close();
}
await browser.close(); server.close();
console.log("custom theme e2e: " + pass + " passed, " + fails.length + " failed");
fails.forEach((f) => console.log("FAIL " + f));
process.exit(fails.length ? 1 : 0);
