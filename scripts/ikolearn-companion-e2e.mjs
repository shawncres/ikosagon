// End-to-end checks for PR 103, in a real browser, every /api/ikolearn call mocked (no model calls): Iko at the bottom of
// every screen (clear of the inputs, chips, fine print, deck and safe areas), its bubbles (one a screen, rotating, never
// repeated) and reactions (less often over time); the lesson's read -> check -> earn loop (a missed check: a clearer telling,
// fresh questions, no card; a pass: the next paths and the card); the deck (suggestions only new or sketched, the album only
// earned cards, the cloud's deck icon and count); the onboarding (several learners at once, ideas that cycle, a rotating
// placeholder, the reassurance); and the cloud (quiet fading, vividness). Dark mode contrast and reduced motion too.
// DOM and geometry assertions only.
// Run: IKOLEARN_PW=<path to node_modules/playwright-core> node scripts/ikolearn-companion-e2e.mjs [--root public]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg("--root", "public"));
if (!process.env.IKOLEARN_PW) { console.log("ikolearn companion e2e: skipped (set IKOLEARN_PW to a playwright-core folder)"); process.exit(0); }
const PW = await import(pathToFileURL(path.join(process.env.IKOLEARN_PW, "index.mjs")).href), { chromium } = PW; /* IKOLEARN_BROWSER=webkit|firefox runs the same checks in that engine */
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/ikolearn" || p === "/ikolearn/") p = "/ikolearn/index.html";
  if (p === "/ikolearn/learners") p = "/ikolearn/learners.html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = process.env.LIVE_BASE || `http://127.0.0.1:${server.address().port}`;
let pass = 0;
const fails = [];
const ok = (c, name, d = "") => (c ? (pass += 1) : fails.push(`${name}${d ? ` -> ${d}` : ""}`));
/* PR 108: Iko's first step at the opening asks the optional age range; most checks skip it (the adapt suite covers it) */
const skipAge = async (p) => { try { await p.waitForSelector("#cs-age-skip", { timeout: 4000 }); await p.click("#cs-age-skip"); await p.waitForTimeout(150); } catch { /* no age step here */ } };
const browser = await (process.env.IKOLEARN_BROWSER ? PW[process.env.IKOLEARN_BROWSER].launch() : chromium.launch({ executablePath: process.env.IKOLEARN_CHROME || "/usr/bin/google-chrome" }));
const HOOK = () => { let real; Object.defineProperty(window, "IkoCloudView", { configurable: true, get: () => real, set: (v) => { real = Object.assign({}, v, { create: (c, o) => { const view = v.create(c, o); (window.__views = window.__views || []).push({ id: c.id, view }); return view; } }); } }); };


const nd = (rows) => rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
const Q = (k) => [
  { q: k + ": what is magma?", options: ["Melted rock underground", "A kind of cloud", "Cold ice"], answer: 0 },
  { q: k + ": what is it called above ground?", options: ["Sand", "Lava", "Steam"], answer: 1 },
  { q: k + ": someone says magma is cold ice. What went wrong?", options: ["Magma is hot melted rock", "Ice melts into magma", "Magma is a kind of cloud"], answer: 0 },
].map((q, i) => ({ ...q, kind: ["recall", "apply", "mistake"][i] }));
const TRICKY = "Think of the ground as a thick warm quilt over a stove: deep down rock gets so hot it turns runny. That runny rock is magma.";
const lessonBody = (b) => nd([{ t: "start", model: "m" }, { t: "delta", text: "INTRO: " + (b.again ? "Again, more simply: " : "") + "Magma is hot melted rock deep underground.\nEXPLAIN: When it comes out of a volcano, we call it lava.\nEXAMPLE: Like honey warming in a pan.\nCHECK: What is magma?\nANSWER: Melted rock.\nNEXT: Look at eruptions next." },
  { t: "path", steps: [], next: "", choices: [{ name: "Eruptions", kind: "deeper", why: "" }, { name: "Lava Types", kind: "side", why: "" }], questions: Q(b.again ? "Retold" : "First"), retry: Q("Fresh"), tricky: TRICKY }, { t: "done" }]);
const EX = ["Birdsong", "Baking bread", "How bridges stand", "Old maps", "Card tricks", "Rain", "Knots", "Chess openings", "Tide pools"];
const kids = (n) => n.map((x, i) => ({ name: x, order: i + 1, score: 0.9 - i * 0.1, why: "A good first step", role: "core", blurb: x + " in plain words, one step at a time, for anyone." }));
const ITEMS = [
  { node: { name: "Ocean Life", chain: ["Nature"] }, card: { title: "Ocean Life", blurb: "Living things of the sea.", goal: "" }, children: kids(["Coral Reefs", "Whales", "Tides"]) },
  { node: { name: "Drawing", chain: ["Art"] }, card: { title: "Drawing", blurb: "Making pictures with lines.", goal: "" }, children: kids(["Shapes", "Shading", "Perspective"]) },
];
async function open(width, o = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 860 }, timezoneId: "America/Toronto", reducedMotion: o.reduce ? "reduce" : "no-preference", colorScheme: o.dark ? "dark" : "light" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  const errs = [], calls = [], bodies = [];
  p.on("pageerror", (e) => errs.push("pageerror " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(HOOK);
  await p.route("**/api/ikolearn/**", async (r) => {
    const at = new URL(r.request().url()).pathname.replace("/api/ikolearn", "");
    let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch { b = {}; }
    calls.push(at); bodies.push({ at, b });
    if (at === "/examples") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, examples: EX, growth: ["Patience", "Listening", "Courage"] }) });
    if (at === "/lesson") return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: lessonBody(b) });
    if (at === "/create") { await new Promise((ok) => setTimeout(ok, 300)); return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: nd([...ITEMS.map((item) => ({ t: "item", item })), { t: "done", items: ITEMS }]) }); }
    return r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"off"}' });
  });
  return { ctx, p, errs, calls, bodies };
}
/* a returning learner: three subjects; two sketched cards and one inked card in the deck; Stargazing untouched for 100 days */
const SEED = () => {
  const C = window.IkoCloud, now = Date.now(), T = now - 3 * 864e5, OLD = now - 100 * 864e5, c = C.create("Maya", OLD);
  const kids = (n) => n.map((x, i) => ({ name: x, order: i + 1, score: 0.9 - i * 0.1, why: "", role: "core", blurb: x + " explained in plain words, step by step, for anyone." }));
  C.applyCreate(c, { items: [
    { node: { name: "Volcanoes", chain: ["Earth Science"] }, card: { title: "Volcanoes", blurb: "Mountains that let out melted rock.", goal: "" }, children: kids(["Magma", "Eruptions", "Lava Types"]) },
    { node: { name: "Sourdough Bread", chain: ["Baking"] }, card: { title: "Sourdough Bread", blurb: "Bread raised by a living starter.", goal: "" }, children: kids(["Starter Basics", "Kneading", "Proofing"]) }] }, { t: T });
  C.applyCreate(c, { items: [{ node: { name: "Stargazing", chain: ["Astronomy"] }, card: { title: "Stargazing", blurb: "The night sky.", goal: "" }, children: kids(["Constellations", "Planets"]) }] }, { t: OLD });
  const id = (l) => c.order.find((x) => c.nodes[x].label === l);
  const touch = (l, at, extra) => { const n = c.nodes[id(l)]; n.ghost = false; n.opened = true; n.engaged = 2; n.touched = at; n.mastery = Math.max(n.mastery, 0.2); Object.assign(n, extra || {}); };
  touch("Kneading", T + 1000); touch("Proofing", T + 1500, { correct: 1 }); touch("Constellations", OLD + 1000);
  c.order.forEach((x) => { const n = c.nodes[x]; if (n.born > OLD && (x === id("Stargazing") || n.parent === id("Stargazing"))) n.born = OLD; });
  C.joinDeck(c, T + 4000);
  c.active = id("Magma");
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, chat: 1, draw: 1, iko: 1 } }));
  localStorage.setItem("ikolearn.v1.thread", JSON.stringify([{ id: "m1", at: T, role: "model", local: true, text: "Welcome back, Maya." }]));
};
const rect = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e || e.closest("[hidden]") || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
const hit = (a, b) => Boolean(a && b && a.x < b.r - 0.5 && b.x < a.r - 0.5 && a.y < b.b - 0.5 && b.y < a.b - 0.5);
/* Iko (pebble and bubble) against every visible element matching sels */
const clear = (p, sels) => p.evaluate((sels) => {
  const vis = (e) => e && !e.closest("[hidden]") && getComputedStyle(e).visibility !== "hidden" && e.getClientRects().length;
  const mine = [document.querySelector("#iko"), document.querySelector("#iko-line")].filter(vis).map((e) => e.getBoundingClientRect());
  const hits = [], wrap = document.querySelector("#iko-wrap"), ln = document.querySelector("#iko-line"), was = [wrap.style.visibility, ln.style.visibility];
  wrap.style.visibility = "hidden"; ln.style.visibility = "hidden"; /* so what lies under Iko can be read (elementFromPoint) */
  for (const s of sels) for (const e of document.querySelectorAll(s)) {
    if (!vis(e) || e.closest("#iko-wrap") || e.contains(wrap)) continue; /* Iko himself, and the header slot he sits in */
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
    /* under another layer (the chat's dock below the cloud): not on screen; only Iko itself may be over it */
    const cx = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), cy = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), top = document.elementFromPoint(cx, cy);
    if (top && !e.contains(top) && !top.contains(e)) continue;
    if (mine.some((m) => m.left < r.right - 0.5 && r.left < m.right - 0.5 && m.top < r.bottom - 0.5 && r.top < m.bottom - 0.5)) hits.push(s + ":" + (e.id || e.className || e.textContent.slice(0, 20)));
  }
  wrap.style.visibility = was[0]; ln.style.visibility = was[1];
  return { hits, shown: mine.length };
}, sels);
const line = (p) => p.evaluate(() => { const l = document.querySelector("#iko-line"); return l.hidden ? null : { text: l.textContent, tip: l.getAttribute("data-tip"), react: l.getAttribute("data-react") }; });
const waitLine = (p, f, ms = 4000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false);
const seeded = async (width, o = {}) => { const s = await open(width, o); await s.p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await s.p.evaluate(SEED); if (o.before) await s.p.evaluate(o.before); await s.p.reload({ waitUntil: "networkidle" }); await s.p.waitForSelector("#cloud:not([hidden])"); await s.p.waitForTimeout(700); return s; };
const CLOUD_PARTS = [".cloud-flow > *", "#cloud-start", "#panel", ".cloud-foot a", ".cloud-top button", ".cloud-top a", ".home-nav > *", "#cloud-deck", ".theme-tg"];

for (const width of [390, 1280]) {
  const tag = String(width);
  /* 1. Iko top left on the cloud (#104): in the header row, his bubble under him, clear of everything; one bubble a screen */
  {
    const { ctx, p, errs } = await seeded(width);
    try {
      await waitLine(p, () => !document.querySelector("#iko-line").hidden);
      const pb = await rect(p, "#iko"), vh = await p.evaluate(() => innerHeight), l1 = await line(p);
      ok(pb && pb.x < 30 && pb.y < 24 && pb.w >= 44 && pb.h >= 44 && vh > 0, `${tag}: Iko sits at the top left, a 44px+ target`, JSON.stringify({ pb, vh }));
      ok(await p.evaluate(() => Boolean(document.querySelector(".home-nav #iko")) && document.querySelectorAll("#iko, .iko").length === 1 && !document.querySelector("#iko-cue") && /^(none|normal)$/.test(getComputedStyle(document.body, "::after").content)), `${tag}: one Iko, in the header row; no strip at the bottom`);
      const c1 = await clear(p, CLOUD_PARTS);
      ok(c1.shown === 2 && !c1.hits.length, `${tag}: cloud: Iko and its bubble clear of the Pick up row, the deck, the fine print and the controls`, JSON.stringify(c1));
      ok(l1 && /^cloud\d$/.test(l1.tip) && /^((Click|Tap) a node to start, or pick up where you left off\.|Pick any node to begin\.|I like your cloud, it's growing!|I can add new topics anytime\.|\d+ subjects? and \d+ cards? so far\.)/.test(l1.text), `${tag}: cloud: a short context bubble (local, the screen's own)`, JSON.stringify(l1));
      const lane = await p.evaluate(() => { const f = document.querySelector(".cloud-flow:not([hidden])"), fr = f && f.getBoundingClientRect(), ft = document.querySelector(".cloud-foot").getBoundingClientRect(); return { flowB: fr ? fr.bottom : 0, footB: ft.bottom, vh: innerHeight, lane: getComputedStyle(document.documentElement).getPropertyValue("--iko-lane") }; });
      ok(lane.footB > lane.vh - 8 && lane.flowB > lane.vh - 120 && !lane.lane, `${tag}: cloud: the Pick up row and the fine print sit at the foot again (no room kept for Iko)`, JSON.stringify(lane));
      /* the hello no longer meets "Your deck" (the header's or the cloud's) */
      const dk = await p.evaluate(() => [...document.querySelectorAll("#cloud-deck, #deck-btn, .minideck")].filter((e) => e.getClientRects().length && !e.closest("[hidden]")).map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; }));
      const lr = await rect(p, "#iko-line");
      ok(dk.length >= 1 && dk.every((d) => !hit(lr, d)), `${tag}: the hello bubble no longer overlaps "Your deck"`, JSON.stringify({ lr, dk }));
      /* PR 106: tapping the bubble dismisses it; tapping Iko opens the chat with the text field focused (the PR 98 focus) */
      await p.click("#iko-line"); await p.waitForTimeout(250);
      const gone = await p.evaluate(() => ({ line: !document.querySelector("#iko-line").hidden, sheet: !document.querySelector("#iko-sheet").hidden }));
      ok(!gone.line && !gone.sheet, `${tag}: tapping the bubble dismisses it (the chat stays closed)`, JSON.stringify(gone));
      await p.click("#iko"); await p.waitForTimeout(250);
      const sh = await p.evaluate(() => ({ sheet: !document.querySelector("#iko-sheet").hidden, active: document.activeElement && document.activeElement.id }));
      ok(sh.sheet && sh.active === "iko-in", `${tag}: tapping Iko opens his chat, its field focused`, JSON.stringify(sh));
      await p.keyboard.press("Escape"); await p.waitForTimeout(200);
      /* no repeats: a new visit shows another variant; once each has been shown, the screen stays quiet */
      const seen = [l1.tip];
      for (let i = 0; i < 6; i++) { /* PR 106: guidance on every visit to the screen, rotating */
        await p.evaluate(() => sessionStorage.removeItem("ikolearn.v1.cues")); await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("#cloud:not([hidden])");
        const got = await waitLine(p, () => !document.querySelector("#iko-line").hidden, 2500);
        const l = got ? await line(p) : null;
        seen.push(l ? l.tip : null);
      }
      const said = seen.filter(Boolean);
      ok(said.length === seen.length && seen.every((x, i) => !i || x !== seen[i - 1]) && new Set(said).size >= 3, `${tag}: a line on every visit, rotating, never the same one twice in a row`, JSON.stringify(seen));
      const mem = await p.evaluate(() => JSON.parse(localStorage.getItem("ikolearn-iko") || "{}"));
      const own = Object.values(mem)[0], cloudRaw = await p.evaluate(() => localStorage.getItem("ikolearn.v1.cloud"));
      ok(Object.keys(mem).length === 1 && own && Object.values(own.t).reduce((a, n) => a + n, 0) === said.length && own.last === said[said.length - 1] && !/cloud0/.test(cloudRaw), `${tag}: what Iko has said lives in its own key per learner, outside the cloud`, JSON.stringify(mem));
      ok(errs.length === 0, `${tag}: cloud: no console errors`, errs.join(" | "));
    } catch (e) { fails.push(`${tag}: bottom threw -> ${String(e.message || e).split("\n")[0]}`); }
    await ctx.close();
  }
  /* 2. the lesson: read -> Continue -> check in its own pane; a miss: a clearer telling, a fresh set, no card; a pass: Where next and the card */
  {
    const { ctx, p, errs, calls, bodies } = await seeded(width);
    try {
      const deck0 = await p.evaluate(() => window.IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")).deck.length);
      await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); window.__magma = c.order.find((x) => c.nodes[x].label === "Magma"); });
      await p.locator(".cloud-flow > .chip", { hasText: "Magma" }).first().click();
      await p.waitForSelector("#l-done:not([hidden])");
      await p.waitForTimeout(300);
      const r0 = await p.evaluate(() => ({ quiz: !document.querySelector("#l-quiz").hidden, cont: !document.querySelector("#l-cont").hidden, got: !document.querySelector("#l-got").hidden, next: document.querySelectorAll("#l-next .wn-opt:not([data-kind=progress])").length, grow: document.querySelectorAll("#l-next .wn-grow:not([hidden])").length, phase: document.querySelector(".l-main").getAttribute("data-phase"), on: document.querySelector("#ph-learn").className }));
      ok(!r0.quiz && r0.cont && !r0.got && r0.phase === "learn" && r0.on === "on", `${tag}: lesson: reading first; Continue, no questions yet, no card`, JSON.stringify(r0));
      const c0 = await clear(p, ["#l-done button", "#l-cont", ".l-text", "#l-card"]);
      ok(!c0.hits.length, `${tag}: lesson: Iko clear of the reading and its buttons`, JSON.stringify(c0));
      await p.click("#l-cont"); await p.waitForTimeout(250);
      const r1 = await p.evaluate(() => { const qz = document.querySelector("#l-quiz"); return { quiz: !qz.hidden, pane: qz.classList.contains("l-pane-on"), legends: [...qz.querySelectorAll("legend")].map((l) => l.textContent), cont: !document.querySelector("#l-cont").hidden, got: !document.querySelector("#l-got").hidden, focus: Boolean(document.activeElement && document.activeElement.closest("#l-quiz")), phase: document.querySelector(".l-main").getAttribute("data-phase"), check: document.querySelector("#ph-check").className }; });
      ok(r1.quiz && r1.pane && r1.legends.length === (width >= 1024 ? 1 : 3) && /^First/.test(r1.legends[0]) && !r1.cont && !r1.got && r1.focus && r1.phase === "check" && r1.check === "on", `${tag}: Continue: the check in its own pane, focused`, JSON.stringify(r1));
      const order = await p.evaluate(() => { const a = document.querySelector("#l-quiz").getBoundingClientRect(), t = document.querySelector("#l-text, .l-text, #l-body"); return t ? t.getBoundingClientRect().bottom <= a.top + 1 : true; });
      ok(order, `${tag}: the check comes after the reading`);
      const wide = () => p.evaluate(() => innerWidth >= 1024 && Boolean(document.querySelector("#l-quiz .qf")));
      /* options are shuffled, so choose by correctness, not position: want "right" or "wrong" */
      const pick = async (qi, want) => {
        const one = await wide();
        const oi = await p.evaluate(({ qi, want, one }) => {
          const C = window.IkoCloud, L = JSON.parse(localStorage.getItem("ikolearn.v1.lessons") || "{}"), les = L[window.__magma] || L[window.__er] || {};
          const sets = document.querySelectorAll(one ? "#l-quiz .qf .q" : "#l-quiz .q"), fs = sets[one ? 0 : qi];
          const legend = fs.querySelector("legend").textContent.trim();
          const all = [].concat(les.cur || [], les.qs || [], les.rq || []);
          const q = all.find((x) => x && x.q.trim() === legend);
          const opts = [...fs.querySelectorAll(".opt-t")].map((o) => o.textContent.replace(/^[A-D]\.\s*/, "").trim());
          if (!q) return -1;
          const right = opts.indexOf(String(q.options[q.answer]).trim());
          if (want === "right") return right;
          return opts.findIndex((_, i) => i !== right);
        }, { qi, want, one });
        if (oi < 0) throw new Error("question not found for pick " + qi);
        if (!one) return p.locator("#l-quiz .q").nth(qi).locator("input").nth(oi).check();
        await p.locator("#l-quiz .q input").nth(oi).check();
        await p.locator("#l-quiz .qf .tf-acts .btn", { hasText: "Check answer" }).click(); await p.waitForTimeout(150);
        const btn = p.locator("#l-quiz .qf .tf-acts .btn");
        if (await btn.count()) { await btn.click(); await p.waitForTimeout(200); }
      };
      await pick(0, "wrong"); await p.waitForTimeout(150); await pick(1, "wrong"); await p.waitForTimeout(150); await pick(2, "wrong"); await p.waitForTimeout(300);
      const m1 = await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")), n = c.nodes[window.__magma]; return { miss: Boolean(document.querySelector("#l-quiz .q-miss")), text: (document.querySelector("#l-quiz .q-miss") || {}).innerText || "", fresh: Boolean(document.querySelector("#l-quiz .q-refresh")), got: !document.querySelector("#l-got").hidden, next: document.querySelectorAll("#l-next .wn-opt:not([data-kind=progress])").length, deck: c.deck.length, inDeck: C.inDeck(c, window.__magma), correct: n.correct || 0, ez: (JSON.parse(localStorage.getItem("ikolearn.v1.cloud")).ez || {}) }; });
      ok(m1.miss && /Refresh for a new attempt: another way to see/.test(m1.text) && m1.fresh && !m1.got, `${tag}: a miss: a quiet Refresh for a new attempt (no Still tricky); no card`, JSON.stringify(m1));
      ok(m1.deck === deck0 && !m1.inDeck && m1.correct === 0, `${tag}: a miss earns nothing (no deck, no credit)`, JSON.stringify({ deck0, m1 }));
      ok(Object.values(m1.ez).some((v) => v < 0), `${tag}: a miss is noted as this branch's difficulty (ez, additive)`, JSON.stringify(m1.ez));
      const lessonCalls = calls.filter((c) => c === "/lesson").length;
      await p.click("#l-quiz .q-refresh"); await p.waitForTimeout(300);
      const rf = await p.evaluate(() => ({ again: (document.querySelector("#l-body .q-again") || {}).innerText || "", quiz: Boolean(document.querySelector("#l-quiz").getClientRects().length) && !document.querySelector("#l-quiz").hidden, cont: !document.querySelector("#l-cont").hidden, phase: document.querySelector(".l-main").getAttribute("data-phase") }));
      ok(/quilt over a stove/.test(rf.again) && !rf.quiz && rf.cont && rf.phase === "learn", `${tag}: Refresh: the new attempt starts on the reading (the prepared clearer telling first, 0 calls), the check behind Continue`, JSON.stringify(rf));
      await p.click("#l-cont"); await p.waitForTimeout(250);
      const f1 = await p.evaluate(() => [...document.querySelectorAll("#l-quiz legend")].map((l) => l.textContent));
      ok(f1.length === (width >= 1024 ? 1 : 3) && f1.every((t) => /^Fresh/.test(t)) && calls.filter((c) => c === "/lesson").length === lessonCalls, `${tag}: fresh questions (the lesson's spare set, 0 calls)`, JSON.stringify(f1));
      /* a pass */
      await pick(0, "right"); await p.waitForTimeout(150); await pick(1, "right"); await p.waitForTimeout(150); await pick(2, "right"); await p.waitForTimeout(400);
      const p1 = await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); return { got: !document.querySelector("#l-got").hidden, conf: document.querySelector("#l-conf").hidden ? "" : document.querySelector("#l-conf").innerText, body: Boolean(document.querySelector("#l-body").getClientRects().length), next: document.querySelectorAll("#l-next .wn-opt:not([data-kind=progress])").length, phase: document.querySelector(".l-main").getAttribute("data-phase"), earn: document.querySelector("#ph-earn").className, correct: c.nodes[window.__magma].correct || 0, react: document.querySelector("#iko-line").getAttribute("data-react") }; });
      ok(!p1.got && /Card earned/i.test(p1.conf) && !p1.body && p1.next >= 1 && p1.phase === "passed" && p1.earn === "on" && p1.correct >= 2, `${tag}: a pass earns the card: the confirmation, the next paths open (no "I've got it", no lesson)`, JSON.stringify(p1));
      ok(p1.react === "earn", `${tag}: Iko reacts to the card earned`, JSON.stringify(p1));
      await p.waitForTimeout(1300);
      const e1 = await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); return { inDeck: C.inDeck(c, window.__magma), deck: c.deck.length, mini: (document.querySelector(".minideck .md-n") || {}).textContent }; });
      ok(e1.inDeck && e1.deck === deck0 + 1 && e1.mini === String(deck0 + 1), `${tag}: earned: the card joins the deck (the count follows)`, JSON.stringify(e1));
      ok(errs.length === 0, `${tag}: lesson: no console errors`, errs.join(" | "));
      /* two misses on another lesson: a clearer version is written (1 call, gentle, "again"), with its own fresh questions */
      await (await p.isVisible("#l-back") ? p.click("#l-back") : p.evaluate(() => document.querySelector("#l-back").click())); await p.waitForTimeout(800);
      if (!(await p.isHidden("#panel"))) { await p.click("#p-close"); await p.waitForTimeout(200); }
      await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); window.__er = c.order.find((x) => c.nodes[x].label === "Eruptions"); });
      await p.evaluate(() => { document.querySelector("#iko-line").hidden = true; });
      await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForSelector("#cloud:not([hidden])"); await p.waitForTimeout(500);
      const chip = p.locator(".cloud-flow > .chip", { hasText: "Eruptions" });
      /* PR 107: the Pick up row's deck draw changes by the day, so Eruptions may not be offered there today: then from its node's card */
      const openEr = async () => {
        if (await chip.count()) { await chip.first().click(); return true; }
        await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); window.__er = c.order.find((x) => c.nodes[x].label === "Eruptions"); }); /* the reload cleared it */
        await p.evaluate(() => { const v = window.__views.filter((x) => x.id === "cloud-canvas").pop().view; v.focusNode(window.__er); });
        await p.waitForTimeout(900);
        const xy = await p.evaluate(() => { const v = window.__views.filter((x) => x.id === "cloud-canvas").pop().view, q = v.project(window.__er), r = document.querySelector("#cloud-canvas").getBoundingClientRect(); return { x: r.left + q.x, y: r.top + q.y }; });
        await p.mouse.click(xy.x, xy.y); await p.waitForTimeout(900);
        if ((await p.textContent("#p-title").catch(() => "")) !== "Eruptions") return false;
        await p.click("#p-lesson"); return true;
      };
      if (await openEr()) {
        await p.waitForSelector("#l-cont:not([hidden])");
        await p.click("#l-cont"); await p.waitForTimeout(200);
        await pick(0, "wrong"); await p.waitForTimeout(100); await pick(1, "wrong"); await p.waitForTimeout(100); await pick(2, "wrong"); await p.waitForTimeout(300);
        await p.click("#l-quiz .q-refresh"); await p.waitForTimeout(250); await p.click("#l-cont"); await p.waitForTimeout(250);
        await pick(0, "wrong"); await p.waitForTimeout(100); await pick(1, "wrong"); await p.waitForTimeout(100); await pick(2, "wrong"); await p.waitForTimeout(300);
        const m2 = await p.evaluate(() => ({ retell: /write .* again/.test((document.querySelector("#l-quiz .q-miss") || {}).innerText || "") && Boolean(document.querySelector("#l-quiz .q-refresh")), got: !document.querySelector("#l-got").hidden }));
        ok(m2.retell && !m2.got, `${tag}: a second miss: Refresh writes a clearer version of the lesson (still no card)`, JSON.stringify(m2));
        const n0 = calls.filter((c) => c === "/lesson").length;
        await p.click("#l-quiz .q-refresh"); await p.waitForSelector("#l-cont:not([hidden])"); await p.waitForTimeout(300);
        const last = bodies.filter((x) => x.at === "/lesson").pop().b;
        ok(calls.filter((c) => c === "/lesson").length === n0 + 1 && last.again === true && last.pace === "gentle", `${tag}: the clearer version: one lesson call, gentle, marked again`, JSON.stringify({ again: last.again, pace: last.pace }));
        await p.click("#l-cont"); await p.waitForTimeout(200);
        const f2 = await p.evaluate(() => [...document.querySelectorAll("#l-quiz legend")].map((l) => l.textContent));
        ok(f2.length === (width >= 1024 && f2.length === 1 ? 1 : 3) && f2.every((t) => /^Retold/.test(t)), `${tag}: ...then its own fresh questions`, JSON.stringify(f2));
      } else ok(false, `${tag}: Eruptions offered to pick up`);
    } catch (e) { fails.push(`${tag}: lesson threw -> ${String(e.message || e).split("\n")[0]}`); }
    await ctx.close();
  }
  /* 3. the deck: suggestions only new or sketched; the album only earned cards; the cloud's deck icon and count */
  {
    const { ctx, p, errs } = await seeded(width);
    try {
      const home = await p.evaluate(() => { const b = document.querySelector("#cloud-deck"), n = b && b.querySelector(".md-n"), C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); return { shown: Boolean(b && !b.hidden && b.getClientRects().length), fan: Boolean(b && b.querySelector(".md-fan .md-card")), n: n && n.textContent, deck: c.deck.length, head: (document.querySelector(".minideck:not(.home-deck) .md-n") || {}).textContent }; });
      ok(home.shown && home.fan && home.n === String(home.deck) && home.head === home.n, `${tag}: the cloud shows the same deck icon with its count`, JSON.stringify(home));
      const sugg = await p.evaluate(() => { const C = window.IkoCloud, P = window.IkoPlan, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); const items = P.suggest(c).filter((x) => x.kind === "new" || x.kind === "path" || x.kind === "topic" || !x.kind); return { ranks: items.map((x) => { const t = C.tierOf(c, x.id); return t ? t.rank : 0; }), labels: items.map((x) => c.nodes[x.id] && c.nodes[x.id].label), inked: c.order.filter((x) => { const t = c.nodes[x].parent && C.tierOf(c, x); return t && t.rank >= 1; }).map((x) => c.nodes[x].label) }; });
      const chips = await p.evaluate(() => [...document.querySelectorAll(".cloud-flow > .chip")].map((c) => c.textContent));
      ok(sugg.inked.includes("Proofing") && sugg.ranks.every((r) => r === 0) && !chips.some((t) => sugg.inked.includes(t)), `${tag}: Pick up offers only new or sketched cards (never Inked or further)`, JSON.stringify({ sugg, chips }));
      await p.click("#cloud-deck"); await p.waitForSelector("#deck:not([hidden])"); await p.waitForTimeout(300);
      const d = await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); const album = [...document.querySelectorAll("#d-album [data-card]")].map((e) => e.dataset.card), collect = [...document.querySelectorAll("#d-collect [data-card]")].map((e) => e.dataset.card); const nx = document.querySelector("#d-next").hidden ? document.querySelector("#d-collect").getBoundingClientRect() : document.querySelector("#d-next").getBoundingClientRect(), al = document.querySelector("#d-album").getBoundingClientRect(); return { album, allIn: album.length > 0 && album.every((id) => C.inDeck(c, id)), collect: collect.length, collectOut: collect.every((id) => !C.inDeck(c, id)), collectShown: !document.querySelector("#d-collect").hidden, nextBelow: nx.top >= al.bottom - 1, deck: c.deck.length, lede: document.querySelector("#d-lede").textContent, sugg: [...document.querySelectorAll("#d-suggest .chip")].map((x) => x.textContent) }; });
      ok(d.allIn && d.album.length === d.deck, `${tag}: Your deck shows the earned cards only`, JSON.stringify(d));
      ok(d.collectShown && d.collect > 0 && d.collectOut && d.nextBelow, `${tag}: suggestions and uncollected topics sit apart, below the album`, JSON.stringify(d));
      ok(/^\d+ cards? you've earned/.test(d.lede), `${tag}: the deck's lede counts earned cards`, d.lede);
      ok(!d.sugg.some((t) => t === "Proofing"), `${tag}: the deck's Pick up never offers an Inked card`, JSON.stringify(d.sugg));
      await waitLine(p, () => !document.querySelector("#iko-line").hidden, 2500);
      const dc = await clear(p, ["#d-title", "#d-lede", "#d-back"]);
      ok(!dc.hits.length, `${tag}: deck: Iko clear of the title and the lede`, JSON.stringify(dc));
      /* #104: no strip at the bottom; Iko top left in the header (PR 106: no "< Your cloud" beside him); the page has its space back */
      const strip = await p.evaluate(() => { const a = getComputedStyle(document.body, "::after"), w = document.querySelector("#iko").getBoundingClientRect(); return { content: a.content, pad: parseFloat(getComputedStyle(document.querySelector("#chat")).paddingBottom), inBar: Boolean(document.querySelector("#chat .bar #iko")), x: w.left, y: w.top, beside: !document.querySelector("#to-cloud"), name: getComputedStyle(document.querySelector(".chat-name")).display }; });
      ok(/^(none|normal)$/.test(strip.content) && strip.pad === 0 && strip.inBar && strip.x < 24 && strip.y < 24 && strip.beside && strip.name === "none", `${tag}: deck: no strip at the bottom; Iko top left in the header, no "< Your cloud" link (no second "Iko")`, JSON.stringify(strip));
      const lr = await rect(p, "#iko-line"), tt = await rect(p, "#d-title");
      ok(!hit(lr, tt), `${tag}: deck: the bubble never covers "Your deck"`, JSON.stringify({ lr, tt }));
      await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(250);
      const end = await clear(p, ["#d-tools *", "#d-collect .gslot", "#top li", ".theme-tg", "#d-next .chip", "#d-next .btn"]);
      ok(!end.hits.length, `${tag}: deck: at the end of the page nothing covers the last links`, JSON.stringify(end));
      ok(errs.length === 0, `${tag}: deck: no console errors`, errs.join(" | "));
    } catch (e) { fails.push(`${tag}: deck threw -> ${String(e.message || e).split("\n")[0]}`); }
    await ctx.close();
  }
  /* 4. the cloud: a branch left alone fades (never removed); more life as topics are finished */
  {
    const { ctx, p } = await seeded(width);
    try {
      const st = await p.evaluate(() => { const v = window.__views.filter((x) => x.id === "cloud-canvas").pop().view, C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")), s = v.state(), id = (l) => c.order.find((x) => c.nodes[x].label === l); return { star: s.fade[id("Stargazing")], kid: s.fade[id("Constellations")], vol: s.fade[id("Volcanoes")], vivid: s.vivid, fill: s.fill, n: c.order.length, all: c.order.filter((x) => c.nodes[x].label === "Stargazing").length }; });
      ok(st.star < 1 && st.star >= 0.55 && st.kid === st.star && st.vol === 1 && st.all === 1, `${tag}: a branch untouched for months is drawn quieter (to no less than 55%), never removed`, JSON.stringify(st));
      ok(typeof st.vivid === "number" && st.vivid >= 0 && st.vivid <= 1 && Object.keys(st.fill).length === 3, `${tag}: the cloud's vividness and each subject's fill are known to the drawing`, JSON.stringify(st));
      await p.evaluate(() => { const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); c.order.forEach((x) => { const n = c.nodes[x]; if (n.parent && n.parent !== c.order.find((y) => c.nodes[y].label === "Stargazing")) { n.ghost = false; n.opened = true; n.correct = 2; n.mastery = 0.7; } }); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c)); });
      await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("#cloud:not([hidden])"); await p.waitForTimeout(500);
      const st2 = await p.evaluate(() => { const v = window.__views.filter((x) => x.id === "cloud-canvas").pop().view, s = v.state(); return { vivid: s.vivid, fills: Object.values(s.fill) }; });
      ok(st2.vivid > st.vivid && st2.fills.filter((f) => f === 1).length === 2, `${tag}: finishing topics makes the cloud more vivid and fills its branches`, JSON.stringify({ before: st.vivid, st2 }));
    } catch (e) { fails.push(`${tag}: cloud threw -> ${String(e.message || e).split("\n")[0]}`); }
    await ctx.close();
  }
  /* 5. onboarding: since #147 a first visit starts on the cloud as "You", with Iko's start card; several learners live on the
     Learners page; ideas cycle on the start card; after Begin, Iko's reassurance */
  {
    const { ctx, p, errs, calls } = await open(width);
    const tag = width + ": onboarding";
    try {
      await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" });
      await p.waitForSelector("#start-layer:not([hidden])"); await p.waitForTimeout(300);
      const wel = await p.evaluate(() => { const k = document.querySelector("#start-layer .iko-still"), q = document.querySelector("#sl-hi"), kr = k && k.getBoundingClientRect(), qr = q.getBoundingClientRect(); return { k: Boolean(kr && kr.width >= 30), say: Boolean(q.closest(".say")), beside: Boolean(kr) && kr.right <= qr.left + 1 && kr.bottom >= qr.top, hi: q.textContent, ask: document.querySelector("#sl-q").textContent }; });
      ok(wel.k && wel.say && wel.beside && /^Hi\. I'm Iko/.test(wel.hi) && /curious/.test(wel.ask), `${tag}: the very first screen: Iko greets and asks what you're curious about (his speech beside him)`, JSON.stringify(wel));
      const ch0 = await p.evaluate(() => [...document.querySelectorAll("#sl-ex .ex-chip")].map((c) => c.textContent));
      await p.waitForTimeout(4500);
      const ch1 = await p.evaluate(() => [...document.querySelectorAll("#sl-ex .ex-chip")].map((c) => c.textContent));
      ok(ch0.length >= 2 && ch0.length <= 3 && ch1.length >= 2 && ch1.length <= 3 && ch0.join() !== ch1.join(), `${tag}: 2-3 idea chips that cycle on their own`, JSON.stringify([ch0, ch1]));
      for (let i = 0; i < 3; i++) { await p.locator("#sl-ex .ex-chip").first().click(); await p.waitForTimeout(150); }
      const ch = await p.evaluate(() => ({ v: document.querySelector("#sl-in").value, chips: [...document.querySelectorAll("#sl-ex .ex-chip")].map((c) => c.textContent) }));
      ok(ch.chips.length >= 2 && ch.chips.length <= 3 && ch.v.split(",").length === 3 && ch.chips.every((c) => !ch.v.toLowerCase().includes(c.toLowerCase())), `${tag}: tapped ideas go into the field; the chips cycle (no pile-up, none repeated)`, JSON.stringify(ch));
      await p.click("#sl-begin");
      const re = await waitLine(p, () => !document.querySelector("#iko-line").hidden && /your cloud/.test(document.querySelector("#iko-line").textContent), 8000);
      const rl = await line(p);
      ok(re && /your cloud/.test(rl.text), `${tag}: after Begin, a reassurance from Iko about the new cloud`, JSON.stringify(rl));
      ok(await p.evaluate(() => document.querySelector("#start-layer").hidden), `${tag}: Begin puts the start card away`);
      ok(calls.filter((c) => c === "/create").length >= 1 && calls.every((c) => ["/examples", "/usage", "/create", "/lesson"].includes(c)), `${tag}: onboarding: the creation call (plus the shared cached ideas)`, calls.join());
      await p.waitForTimeout(800);
      const c5 = await clear(p, CLOUD_PARTS);
      ok(!c5.hits.length, `${tag}: the reassurance sits clear of the new cloud's controls`, JSON.stringify(c5));
      /* several learners: the Learners page adds them one by one, each with their own cloud */
      await p.goto(BASE + "/ikolearn/learners", { waitUntil: "networkidle" }); await p.waitForTimeout(300);
      for (const nm of ["Maya", "Leo", "Sam"]) { if (!/\/learners/.test(p.url())) { await p.goto(BASE + "/ikolearn/learners", { waitUntil: "networkidle" }); await p.waitForTimeout(300); } await p.fill("#lrn-name", nm); await p.click("button.btn:has-text('Add')"); await p.waitForTimeout(300); }
      const ix = await p.evaluate(() => { const PR = window.IkoProfiles, x = PR.current(localStorage); return { names: x.list.map((l) => l.name), mode: x.mode, text: document.body.innerText.slice(0, 400) }; });
      ok(["Maya", "Leo", "Sam"].every((n) => ix.names.includes(n)), `${tag}: several learners can be added, each kept on this device`, JSON.stringify(ix));
      ok(errs.length === 0, `${tag}: onboarding: no console errors`, errs.join(" | "));
    } catch (e) { fails.push(`${tag}: onboarding threw -> ${String(e.message || e).split("\n")[0]}`); }
    await ctx.close();
  }
}
/* 9. #104: Iko top left in the header at 320, 390, 768 and 1280, in the same place on every screen (no drift); his bubble
   never covers the header's controls or the page; the chat a sheet from below on a phone or tablet, a panel from him on a
   wide screen that sits clear of the deck and the reading */
/* the header's cloud circle: drawn pixels (alpha) and their centre, in canvas pixels */
const thumbInk = (p) => p.evaluate(() => { const cv = document.querySelector("#thumb-canvas"), b = document.querySelector("#thumb"), g = cv.getContext("2d"), W = cv.width, H = cv.height, d = g.getImageData(0, 0, W, H).data; let ink = 0, cx = 0, cy = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 40) { ink++; cx += x; cy += y; } return { W, H, ink, c: ink ? [cx / ink, cy / ink] : [0, 0], round: Boolean(b && b.getClientRects().length) && getComputedStyle(b).borderRadius === "50%", badge: Boolean(document.querySelector(".bar .minideck .md-n")) }; });
const boxOf = (p, sels) => p.evaluate((sels) => { const out = {}; for (const s of sels) { const e = document.querySelector(s); if (e && !e.closest("[hidden]") && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden") { const r = e.getBoundingClientRect(); if (r.width && r.height) out[s] = { x: r.left, y: r.top, r: r.right, b: r.bottom }; } } return out; }, sels);
const overl = (a, list) => Object.entries(list).filter(([, b]) => hit(a, b)).map(([k]) => k);
for (const width of [320, 390, 768, 1280]) {
  const tag = "header " + width;
  const { ctx, p, errs } = await seeded(width);
  try {
    await waitLine(p, () => !document.querySelector("#iko-line").hidden, 2500);
    const c = await boxOf(p, ["#iko", "#iko-line", "#cloud-deck", ".zoom", ".home-brand", "#cloud-who", ".cloud-flow", "#panel"]);
    const vw = await p.evaluate(() => innerWidth);
    ok(c["#iko"] && c["#iko"].x < 24 && c["#iko"].y < 24 && c["#iko"].r - c["#iko"].x >= 44, `${tag}: cloud: Iko top left`, JSON.stringify(c["#iko"]));
    const cl = c["#iko-line"];
    ok(cl && cl.y >= c["#iko"].b - 8 && cl.x >= 0 && cl.r <= vw + 0.5 && !overl(cl, { d: c["#cloud-deck"], z: c[".zoom"], b: c[".home-brand"], w: c["#cloud-who"], f: c[".cloud-flow"] }).length, `${tag}: cloud: his bubble under him, clear of the header's controls and the Pick up row`, JSON.stringify(c));
    await p.click("#cloud-deck"); await p.waitForSelector("#deck:not([hidden])"); await p.waitForTimeout(700);
    const HEAD = ["#thumb", ".bar .minideck", "#deck-btn", "#who-now"], PAGE = ["#d-back", "#d-title", "#d-lede", "#d-album", "#d-next"];
    const d = await boxOf(p, ["#iko", "#iko-line", ".bar", ...HEAD, ...PAGE]);
    ok(d["#iko"] && (width < 700 ? d["#iko"].x < 24 && d["#iko"].y < 24 : Math.abs(d["#iko"].x - c["#iko"].x) <= 1 && Math.abs(d["#iko"].y - c["#iko"].y) <= 1), `${tag}: deck: Iko in the same top-left place as on the cloud (no drift)`, JSON.stringify([c["#iko"], d["#iko"]]));
    const hd = Object.fromEntries(HEAD.map((k) => [k, d[k]]).filter(([, v]) => v)), pg = Object.fromEntries(PAGE.map((k) => [k, d[k]]).filter(([, v]) => v));
    ok(!d["#iko-line"] || (!overl(d["#iko-line"], hd).length && !overl(d["#iko-line"], pg).length && d["#iko-line"].r <= vw + 0.5), `${tag}: deck: his bubble covers neither the header's controls nor the page`, JSON.stringify(d));
    ok(!overl(d["#iko"], hd).length && !overl(d["#iko"], pg).length, `${tag}: deck: Iko covers nothing`, JSON.stringify(d));
    const strip = await p.evaluate(() => ({ after: getComputedStyle(document.body, "::after").content, pad: parseFloat(getComputedStyle(document.querySelector("#chat")).paddingBottom) }));
    ok(/^(none|normal)$/.test(strip.after) && strip.pad === 0, `${tag}: deck: no strip or room kept at the bottom`, JSON.stringify(strip));
    const th = await thumbInk(p);
    ok(th.round && th.ink > 80 && Math.abs(th.c[0] - th.W / 2) <= 4 && Math.abs(th.c[1] - th.H / 2) <= 4 && th.badge, `${tag}: the header's cloud circle shows the learner's name at its centre (not empty), the deck's count beside it`, JSON.stringify(th));
    await p.click("#iko"); await p.waitForTimeout(400);
    const s = await boxOf(p, ["#iko-sheet", "#iko", ".bar", "#d-title", "#d-album", "#d-lede", "#d-back"]), ih = await p.evaluate(() => innerHeight);
    const sh = s["#iko-sheet"];
    if (width < 1100) ok(sh && Math.abs(sh.b - ih) < 1 && (width < 600 ? sh.x === 0 && Math.abs(sh.r - vw) < 1 : Math.abs((sh.x + sh.r) / 2 - vw / 2) < 2), `${tag}: the chat rises from below as a sheet`, JSON.stringify({ sh, ih, vw }));
    else ok(sh && sh.x < 24 && sh.y >= Math.min(s[".bar"].b, s["#iko"].b + 16) - 1 && !overl(sh, { t: s["#d-title"], a: s["#d-album"], l: s["#d-lede"], b: s["#d-back"] }).length, `${tag}: the chat hangs from Iko as a panel at the left, clear of the deck`, JSON.stringify(s));
    ok(await p.evaluate(() => document.activeElement && document.activeElement.id === "iko-in"), `${tag}: the chat's field is focused once it's open (mouse and keyboard)`);
    await p.keyboard.press("Escape"); await p.waitForTimeout(250);
    ok(await p.evaluate(() => !document.body.classList.contains("iko-side") && document.querySelector("#iko-sheet").hidden), `${tag}: closing it gives the page its room back`);
    /* the lesson: the same place; the reading's own bubble; the panel clear of the reading and the card */
    await p.click("#thumb"); await p.waitForTimeout(500); /* the cloud preview is the way home (PR 106) */
    if (!(await p.isHidden("#panel"))) { await p.click("#p-close"); await p.waitForTimeout(200); }
    await p.locator(".cloud-flow > .chip", { hasText: "Magma" }).first().click(); await p.waitForSelector("#l-cont:not([hidden])");
    await waitLine(p, () => !document.querySelector("#iko-line").hidden, 2500);
    const LP = ["#l-back", "#l-title", "#l-body", ".holder", "#l-phase"];
    const l = await boxOf(p, ["#iko", "#iko-line", "#thumb", ".bar .minideck", ...LP]), lt = await line(p);
    ok(l["#iko"] && (width < 700 ? d["#iko"] && Math.abs(l["#iko"].x - d["#iko"].x) <= 1 && Math.abs(l["#iko"].y - d["#iko"].y) <= 1 : Math.abs(l["#iko"].x - c["#iko"].x) <= 1 && Math.abs(l["#iko"].y - c["#iko"].y) <= 1), `${tag}: lesson: Iko in the same top-left place`, JSON.stringify(l["#iko"]));
    const ltQuiet = !lt && width >= 1024 && await p.evaluate(() => document.body.classList.contains("fm") && document.querySelector("#iko-line").hidden);
    ok(ltQuiet || lt && (/^Read along and (click|tap) me if you have questions\.$/.test(lt.text) || /^Take your time with .+\. (Click|Tap) me if a part feels unclear\.$/.test(lt.text)) && !overl(l["#iko-line"], Object.fromEntries(["#thumb", ".bar .minideck", ...LP].map((k) => [k, l[k]]).filter(([, v]) => v))).length, `${tag}: lesson: a short local tip about the reading, clear of the header and the reading`, JSON.stringify({ lt, l }));
    await p.click("#iko"); await p.waitForTimeout(400);
    const ls = await boxOf(p, ["#iko-sheet", ".l-main", ".holder", "#l-body"]);
    if (width >= 1100) ok(!overl(ls["#iko-sheet"], { m: ls[".l-main"], h: ls[".holder"], b: ls["#l-body"] }).length, `${tag}: lesson: the panel sits clear of the reading and the card`, JSON.stringify(ls));
    await p.keyboard.press("Escape");
    ok(errs.length === 0, `${tag}: no console errors`, errs.join(" | "));
  } catch (e) { fails.push(`${tag}: threw -> ${String(e.message || e).split("\n")[0]}`); }
  await ctx.close();
}
/* options are shuffled: answer every question of the check on screen correctly (or wrongly), by option text; desktop shows one at a time */
async function answerAll(p, want) {
  for (let k = 0; k < 4; k++) {
    const r = await p.evaluate((want) => {
      const L = JSON.parse(localStorage.getItem("ikolearn.v1.lessons") || "{}"), one = Boolean(document.querySelector("#l-quiz .qf"));
      const sets = [...document.querySelectorAll("#l-quiz .q")];
      const fs = one ? sets[0] : sets.find((f) => !f.querySelector("input:checked") && !f.querySelector("input:disabled"));
      if (!fs) return "done";
      if (one && fs.querySelector("input:disabled")) { const b = document.querySelector("#l-quiz .qf .tf-acts .btn"); if (b) { b.click(); return "next"; } return "done"; }
      const legend = fs.querySelector("legend").textContent.trim(), all = Object.values(L).flatMap((l) => [].concat(l.cur || [], l.qs || [], l.rq || []));
      const q = all.find((x) => x && x.q.trim() === legend); if (!q) return "done";
      const opts = [...fs.querySelectorAll(".opt-t")].map((o) => o.textContent.replace(/^[A-D]\.\s*/, "").trim());
      const right = opts.indexOf(String(q.options[q.answer]).trim());
      const oi = want === "right" ? right : opts.findIndex((_, i) => i !== right);
      return { oi, one };
      return "answered";
    }, want);
    await p.waitForTimeout(200);
    if (typeof r === "object") {
      const fs = r.one ? p.locator("#l-quiz .qf .q").first() : p.locator("#l-quiz .q").filter({ has: p.locator("input:not(:disabled)") }).first();
      /* click in the page: Playwright's check() re-resolves the locator after the answer re-renders the quiz and can land on the next question */
      await fs.locator("input").nth(r.oi).evaluate((el) => el.click()); await p.waitForTimeout(150);
      if (r.one) { const b = p.locator("#l-quiz .qf .tf-acts .btn"); if (await b.count()) { await b.click(); await p.waitForTimeout(150); } if (await b.count() && /^(Next|Finish check|Earn card)$/.test((await b.textContent()).trim())) { await b.click(); await p.waitForTimeout(150); } }
    }
    if (r === "done") break;
  }
}
/* 6. reactions grow quieter: the 4th pass says nothing (shown the first 3 times, then every 3rd to 12, then every 8th) */
{
  const { ctx, p } = await seeded(390);
  try {
    await p.evaluate(() => { const PR = window.IkoProfiles, who = (PR && PR.current(localStorage) || {}).active || "me"; localStorage.setItem("ikolearn-iko", JSON.stringify({ [who]: { t: { cloud0: 1, cloud1: 1, cloud2: 1, learn0: 1, learn1: 1, check0: 1, check1: 1 }, r: { pass: 3, earn: 9 }, last: "" } })); });
    await p.reload({ waitUntil: "networkidle" }); await p.waitForSelector("#cloud:not([hidden])"); await p.waitForTimeout(400);
    await p.locator(".cloud-flow > .chip", { hasText: "Magma" }).first().click(); await p.waitForSelector("#l-cont:not([hidden])");
    await p.click("#l-cont"); await p.waitForTimeout(200);
    await answerAll(p, "right"); await p.waitForTimeout(400);
    /* PR 109: the pass earns the card, and a first earn has its own word (the pass's own line is folded into it) */
    const e = await waitLine(p, () => document.querySelector("#iko-line").getAttribute("data-react") === "earn", 6000);
    const r = await p.evaluate(() => ({ got: Boolean(document.querySelector("#l-got").getClientRects().length), r: Object.values(JSON.parse(localStorage.getItem("ikolearn-iko")))[0].r }));
    ok(e && !r.got && r.r.earn === 10 && r.r.pass === 3, "reactions: a card earned is always acknowledged, even the 10th (PR 106); the pass that earned it adds no second line", JSON.stringify({ e, r }));
  } catch (e) { fails.push(`reactions threw -> ${String(e.message || e).split("\n")[0]}`); }
  await ctx.close();
}
/* 7. reduced motion: no breathing, bobbing or blinking */
{
  const { ctx, p } = await seeded(390, { reduce: true });
  try {
    const a = await p.evaluate(() => ({ pebble: getComputedStyle(document.querySelector(".iko-pebble")).animationName, eye: getComputedStyle(document.querySelector(".iko-eye")).animationName, line: getComputedStyle(document.querySelector("#iko-line")).animationName }));
    ok(a.pebble === "none" && a.eye === "none" && a.line === "none", "reduced motion: Iko is still", JSON.stringify(a));
  } catch (e) { fails.push(`reduced threw -> ${String(e.message || e).split("\n")[0]}`); }
  await ctx.close();
  const m = await seeded(390);
  try {
    const a = await m.p.evaluate(() => ({ pebble: getComputedStyle(document.querySelector(".iko-pebble")).animationName, eye: getComputedStyle(document.querySelector(".iko-eye")).animationName }));
    ok(/iko-breathe/.test(a.pebble) && /iko-bob/.test(a.pebble) && /iko-blink/.test(a.eye), "motion: Iko breathes, bobs and blinks", JSON.stringify(a));
  } catch (e) { fails.push(`motion threw -> ${String(e.message || e).split("\n")[0]}`); }
  await m.ctx.close();
}
/* 8. dark mode: the new pieces use the palette and read at AA */
{
  const { ctx, p } = await seeded(390, { dark: true, before: () => localStorage.setItem("ikolearn-theme", "dark") });
  try {
    await waitLine(p, () => !document.querySelector("#iko-line").hidden, 2500);
    const contrast = () => p.evaluate(() => {
      const rgb = (s) => (s.match(/[\d.]+/g) || []).map(Number);
      const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const bgOf = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
      const out = {};
      for (const s of ["#iko-line", "#l-cont", "#l-quiz .q-lede", "#l-quiz legend", "#l-quiz .q-miss .l-head", "#l-quiz .q-miss p:not(.l-head)", ".d-sec:not([hidden])", "#d-collect .fine", "#cloud-deck .md-n"]) {
        const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (!e) continue;
        const a = lum(rgb(getComputedStyle(e).color)), b = lum(bgOf(e));
        out[s] = Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
      }
      return { out, theme: document.documentElement.getAttribute("data-theme") };
    });
    const a = await contrast();
    await p.locator(".cloud-flow > .chip", { hasText: "Magma" }).first().click(); await p.waitForSelector("#l-cont:not([hidden])"); await p.waitForTimeout(200);
    const b = await contrast();
    await p.click("#l-cont"); await p.waitForTimeout(200);
    /* a missed round, so the missed-check box is on screen for the contrast check (options are shuffled: pick a wrong one by text) */
    for (let qi = 0; qi < 3; qi++) {
      const oi = await p.evaluate(() => {
        const L = JSON.parse(localStorage.getItem("ikolearn.v1.lessons") || "{}");
        const fs = [...document.querySelectorAll("#l-quiz .q")].find((f) => !f.querySelector("input:checked") && !f.querySelector("input:disabled"));
        if (!fs) return -1;
        const legend = fs.querySelector("legend").textContent.trim(), all = Object.values(L).flatMap((l) => [].concat(l.cur || [], l.qs || [], l.rq || []));
        const q = all.find((x) => x && x.q.trim() === legend); if (!q) return -1;
        const opts = [...fs.querySelectorAll(".opt-t")].map((o) => o.textContent.replace(/^[A-D]\.\s*/, "").trim());
        return opts.findIndex((o) => o !== String(q.options[q.answer]).trim());
      });
      if (oi < 0) break;
      const target = p.locator("#l-quiz .q").filter({ has: p.locator("input:not(:disabled)") }).first();
      await target.locator("input").nth(oi).evaluate((el) => el.click()); await p.waitForTimeout(150);
    }
    await p.waitForTimeout(300);
    const c = await contrast();
    await (await p.isVisible("#l-back") ? p.click("#l-back") : p.evaluate(() => document.querySelector("#l-back").click())); await p.waitForTimeout(700); if (!(await p.isHidden("#panel"))) { await p.click("#p-close"); await p.waitForTimeout(200); }
    await p.click("#cloud-deck"); await p.waitForSelector("#deck:not([hidden])"); await p.waitForTimeout(200);
    const d = await contrast();
    const th = await thumbInk(p);
    ok(th.round && th.ink > 80 && Math.abs(th.c[0] - th.W / 2) <= 4 && Math.abs(th.c[1] - th.H / 2) <= 4, "dark mode: the header's cloud circle shows the name at its centre", JSON.stringify(th));
    const all = Object.assign({}, a.out, b.out, c.out, d.out);
    const need = ["#iko-line", "#l-cont", "#l-quiz .q-miss .l-head", "#l-quiz .q-miss p:not(.l-head)", ".d-sec:not([hidden])", "#d-collect .fine"];
    ok(a.theme === "dark" && need.every((k) => all[k] >= 4.5) && Object.values(all).every((v) => v >= 4.5), "dark mode: Iko's bubble, Continue, the missed-check box and the deck's sections read at AA", JSON.stringify(all));
  } catch (e) { fails.push(`dark threw -> ${String(e.message || e).split("\n")[0]}`); }
  await ctx.close();
}
await browser.close();
server.close();
if (fails.length) { console.error(`ikolearn companion e2e: ${pass} passed, ${fails.length} FAILED`); for (const f of fails) console.error("  x " + f); process.exit(1); }
console.log(`ikolearn companion e2e: ${pass} passed`);
