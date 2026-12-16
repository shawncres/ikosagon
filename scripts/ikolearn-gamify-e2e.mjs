// Mastery gamification: lit-up cloud, collection, review glow, small celebrations (public/ikolearn/mastery.js).
// Run: IKOLEARN_PW=<dir> node scripts/ikolearn-gamify-e2e.mjs
// The clock is faked by skewing Date.now() (sessionStorage "__skew", days in ms), so a review is "due" without waiting.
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
const STEPS = [1, 3, 7, 14, 30], KEY = "ikolearn.mastery.v1";

const INIT = () => {
  const real = Date.now.bind(Date);
  Date.now = () => real() + Number(sessionStorage.getItem("__skew") || 0);
  window.__strokes = [];
  const st = CanvasRenderingContext2D.prototype.stroke;
  CanvasRenderingContext2D.prototype.stroke = function () { if (window.__strokes.length < 6000) window.__strokes.push(this.strokeStyle + "|" + this.getLineDash().join(",")); return st.apply(this, arguments); };
  let v; Object.defineProperty(window, "IkoCloudView", { configurable: true, get: () => v, set: (x) => { v = Object.assign({}, x, { create: (c, o) => { const view = x.create(c, o); (window.__views = window.__views || []).push({ id: c.id, view }); return view; } }); } });
  window.__toasts = [];
  addEventListener("DOMContentLoaded", () => new MutationObserver(() => { const t = document.querySelector(".mc-toast"); if (t && !t.hidden) window.__toasts.push(t.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }));
};

const SEED = ({ now, level }) => {
  const C = window.IkoCloud, T = now - 9 * 864e5, c = C.create("Maya", T);
  const mk = (name, chain, children, t) => C.applyCreate(c, { items: [{ node: { name, chain }, card: { title: name, blurb: name + " in plain words.", goal: "" }, children: children.map((x, j) => ({ name: typeof x === "string" ? x : x.name, order: j + 1, score: 0.8 - j * 0.05, why: "", role: typeof x === "string" ? "core" : x.role, blurb: (typeof x === "string" ? x : x.name) + " in plain words." })) }] }, { t });
  mk("Traffic Flow", ["System Design"], ["Bottlenecks", "Queues and Buffers", "Load Balancing", { name: "Traffic Shaping", role: "optional" }], T);
  mk("Photosynthesis", ["Plants"], ["Growing Seeds", "Seed Parts"], T + 1000);
  mk("Counting", ["Math"], ["Counting Basics", "Number Lines"], T + 2000);
  const id = (l) => c.order.find((x) => c.nodes[x].label === l);
  const set = (l, o) => Object.assign(c.nodes[id(l)], { ghost: false, touched: now - 3600e3 }, o);
  const gold = { opened: true, engaged: 2, correct: 3 }, read = { opened: true, engaged: 1 };
  set("Traffic Flow", gold); set("Bottlenecks", gold); set("Queues and Buffers", gold); set("Load Balancing", {});
  set("Photosynthesis", read); set("Growing Seeds", read); set("Seed Parts", {});
  set("Counting", read); set("Counting Basics", gold);
  c.profile.onboarded = T; if (level) c.profile.level = level;
  C.joinDeck(c, now);
  const body = (t) => ["INTRO: " + t + " is a core idea.", "EXPLAIN: " + t + " depends on capacity and demand.", "STEP 1: Find the slowest part.", "EXAMPLE: A checkout line.", "CHECK: What limits flow?", "ANSWER: The bottleneck.", "NEXT: Keep going."].join("\n");
  const q = (a) => ({ q: "What limits flow in " + a + "?", options: ["The bottleneck", "The colour", "The name"], answer: 0 });
  const les = (t, ck) => ({ at: now, ans: [], text: body(t), qs: [q(t)], ck });
  const lessons = { [id("Traffic Flow")]: les("Traffic Flow", { r: 1, p: now - 3600e3, miss: 0, c: 1, set: 0 }), [id("Bottlenecks")]: les("Bottlenecks", { r: 1, p: now - 3600e3, miss: 0, c: 1, set: 0 }), [id("Load Balancing")]: les("Load Balancing"), [id("Growing Seeds")]: les("Growing Seeds") };
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(lessons));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, deck: 1, iko: 1, grow: 1 } }));
};

const open = async ({ width, height, touch, theme, motion, level, skew = 0, noModule = false }) => {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, timezoneId: "America/Toronto", reducedMotion: motion || "no-preference" });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = [], calls = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(INIT);
  if (noModule) await p.route("**/mastery.js", (r) => r.abort());
  await p.route("**/api/ikolearn/**", (r) => { calls.push(new URL(r.request().url()).pathname); return r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }); });
  await p.goto(BASE + "/ikolearn");
  await p.evaluate(SEED, { now: Date.now(), level });
  await p.evaluate(([t, s]) => { localStorage.setItem("ikolearn-theme", t); sessionStorage.setItem("__skew", String(s * 864e5)); }, [theme, skew]);
  await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" });
  await p.waitForTimeout(900);
  return { ctx, p, errs, calls };
};
const idOf = (p, label) => p.evaluate((l) => { const c = IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")); return c.order.find((x) => c.nodes[x].label === l); }, label);
const st = async (p, label) => { const id = await idOf(p, label); return p.evaluate((i) => IkoMastery.stateOf(i), id); };
const rec = (p) => p.evaluate((k) => { const o = JSON.parse(localStorage.getItem(k) || "null"); return o && o.learners && o.learners.maya; }, KEY);
const skewBy = (p, d) => p.evaluate((d) => sessionStorage.setItem("__skew", String(Number(sessionStorage.getItem("__skew") || 0) + d * 864e5)), d);
const lum = (rgb) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]); };
const contrast = (p, sel) => p.evaluate(([s, lumSrc]) => {
  const lm = new Function("rgb", "return (" + lumSrc + ")(rgb)");
  const parse = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const e = document.querySelector(s); if (!e) return null;
  let b = e; let bg = [0, 0, 0, 0];
  while (b) { const c = parse(getComputedStyle(b).backgroundColor); if (c.length >= 3 && (c[3] == null || c[3] > 0.9)) { bg = c; break; } b = b.parentElement; }
  if (bg[3] === 0) bg = [255, 255, 255];
  const fg = parse(getComputedStyle(e).color), a = lm(fg), z = lm(bg);
  return (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
}, [sel, lum.toString()]);
const toCloudDeck = async (p) => {
  if (await p.isHidden("#cloud")) { await p.evaluate(() => (document.querySelector("#l-back") || { click() {} }).click()); await p.waitForTimeout(500); }
  if (await p.isHidden("#cloud")) { await p.evaluate(() => { const b = document.querySelector("#hub-back, #d-back"); if (b) b.click(); }); await p.waitForTimeout(500); }
  await p.waitForSelector("#cloud:not([hidden])");
  await p.click("#cloud-deck"); await p.waitForSelector("#deck:not([hidden]) #mc-tools .mc-open");
};
const answerRight = (p) => p.locator(".mc-dlg .mc-opt", { hasText: /^The bottleneck$/ }).first().click();

for (const [width, height, touch] of [[1280, 860, false], [390, 700, true]]) {
  for (const theme of ["light", "dark", "ikosagon"]) {
    const tag = width + "/" + theme;
    if (process.env.ONLY && process.env.ONLY !== tag) continue;
    const { ctx, p, errs, calls } = await open({ width, height, touch, theme });
    try {
      // 1. migration from existing progress: states reflect it at once
      const S = {}; for (const l of ["Traffic Flow", "Bottlenecks", "Queues and Buffers", "Load Balancing", "Growing Seeds", "Seed Parts", "Counting", "Traffic Shaping"]) S[l] = await st(p, l);
      ok(["Traffic Flow", "Bottlenecks", "Queues and Buffers"].every((l) => S[l] && S[l].kind === "gold" && S[l].ring > 0 && !S[l].dashed && S[l].alpha === 1), tag + ": passed checks are gold at once", JSON.stringify(S));
      ok(S["Growing Seeds"].kind === "read" && S["Counting"].kind === "read" && S["Growing Seeds"].alpha === 1 && !S["Growing Seeds"].ring, tag + ": read topics are lit, no ring");
      ok(S["Load Balancing"].kind === "unseen" && S["Seed Parts"].kind === "unseen" && S["Load Balancing"].alpha < 1, tag + ": unseen topics are dim");
      ok(S["Traffic Shaping"] === null, tag + ": a ghost placeholder is left to the cloud as it was");
      let r0 = await rec(p);
      ok(r0 && Object.keys(r0.n).length === 4 && Object.values(r0.n).every((e) => e[0] === 0), tag + ": migration records 4 passed topics at stage 0", JSON.stringify(r0));
      ok(S["Traffic Flow"].dueAt > Date.now() && (await p.evaluate(() => IkoMastery.dueIds().length)) === 0, tag + ": nothing is due the day it arrives");
      // 2. the cloud draws it: gold solid rings, one look() per node, cheap
      const strokes = await p.evaluate(() => window.__strokes.slice());
      const goldCol = theme === "light" ? "#8f6400" : "#f2c14e";
      ok(strokes.some((s) => s === goldCol + "|"), tag + ": the cloud draws solid gold rings", String(strokes.length));
      const perf = await p.evaluate(() => { const id = Object.keys(IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")).nodes)[3]; const t0 = performance.now(); for (let i = 0; i < 20000; i++) IkoMastery.look(id); return { ms: performance.now() - t0, draw: (window.__views || []).filter((v) => v.id === "cloud-canvas").map((v) => v.view.state().drawMs) }; });
      ok(perf.ms < 40, tag + ": 20000 look() calls cost well under a frame each", String(perf.ms));
      // 3. the collection is reached from the deck
      const bg = await p.evaluate(() => document.querySelector("#cloud-canvas").getBoundingClientRect().width);
      await toCloudDeck(p);
      const before = await p.evaluate(() => localStorage.getItem("ikolearn.v1.cloud"));
      const label = await p.textContent("#mc-tools .mc-open");
      await p.click("#mc-tools .mc-open"); await p.waitForSelector("dialog.mc-dlg[open] .mc-page");
      const pages = await p.evaluate(() => [...document.querySelectorAll(".mc-page")].map((g) => ({ s: g.dataset.subject, count: g.querySelector(".mc-count").textContent, cards: g.querySelectorAll(".mc-cell").length, slots: g.querySelectorAll(".gslot").length })));
      const sd = pages.find((g) => g.s === "System Design");
      ok(sd && sd.count === "3 of 4" && sd.cards === 3 && sd.slots === 1, tag + ": album count N of M with an empty slot for the unearned topic", JSON.stringify(pages));
      ok(pages.every((g) => g.count === g.cards + " of " + (g.cards + g.slots)) && pages.length === 3, tag + ": every subject counts earned of all, cards plus empty slots", JSON.stringify(pages));
      const tot = pages.reduce((a, g) => [a[0] + g.cards, a[1] + g.cards + g.slots], [0, 0]);
      ok(label === "Collection · " + tot[0] + " of " + tot[1], tag + ": the deck button carries the total", label);
      ok(await p.evaluate(() => { const d = document.querySelector("dialog.mc-dlg"); const r = d.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1 && d.getAttribute("aria-labelledby") === "mc-t"; }), tag + ": the collection fits the screen and is labelled");
      const cts = [await contrast(p, ".mc-count"), await contrast(p, ".mc-legend"), await contrast(p, ".mc-head h2")];
      ok(cts.every((c) => c && c >= 4.5), tag + ": collection text has AA contrast", cts.join(","));
      ok(!(await p.locator(".mc-due-banner").count()), tag + ": no refresh banner while nothing is due");
      const own = () => calls.filter((c) => !/examples/.test(c)); ok(own().length === 0, tag + ": no API calls so far", own().join(","));
      await p.keyboard.press("Escape"); await p.waitForTimeout(150);
      ok(await p.evaluate(() => !document.querySelector("dialog.mc-dlg").open && document.activeElement && document.activeElement.classList.contains("mc-open")), tag + ": Escape closes it and focus returns to the button");
      // 4. an empty slot opens its lesson; passing the check lights the node; the last one lights the subject
      for (const [slot, line, subject] of [["Growing Seeds", "Growing Seeds is gold", false], ["Load Balancing", "fully lit", true]]) {
        await p.evaluate(() => { window.__toasts.length = 0; });
        await p.click("#mc-tools .mc-open"); await p.waitForSelector("dialog.mc-dlg[open] .gslot");
        await p.locator(".mc-dlg .gslot", { hasText: slot }).first().click();
        await p.waitForSelector("#lesson:not([hidden])"); await p.waitForTimeout(500);
        ok((await p.textContent("#l-title")) === slot, tag + ": tapping the empty slot opens " + slot);
        await p.click("#l-cont"); await p.waitForSelector("#l-quiz fieldset.q");
        await p.locator("#l-quiz fieldset.q").first().locator("label.opt").nth(0).click(); await p.waitForTimeout(700);
        const toasts = await p.evaluate(() => window.__toasts.join(" | "));
        ok(toasts.includes(line) && (!subject || toasts.includes("System Design")), tag + ": celebration after passing " + slot, toasts);
        ok((await st(p, slot)).kind === "gold", tag + ": " + slot + " is gold after the pass");
        const fx = await p.evaluate(() => { const t = document.querySelector(".mc-toast"); return { cls: t.className, an: getComputedStyle(t).animationName }; });
        ok(/\bfx\b/.test(fx.cls) && fx.an === "mc-pop", tag + ": the celebration animates with normal motion", JSON.stringify(fx));
        const tcn = await contrast(p, ".mc-toast"); ok(tcn >= 4.5, tag + ": the toast has AA contrast", String(tcn));
        await toCloudDeck(p);
      }
      const r1 = await rec(p);
      ok(r1 && Object.keys(r1.n).length === 3 && r1.sub && Object.keys(r1.sub).length === 1, tag + ": 3 reviewable cards (the merged Traffic Flow card holds 3 passed topics) and one subject remembered as lit", JSON.stringify(r1));
      // 5. review glow with the clock moved: due after a day
      await skewBy(p, 1.5);
      await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForTimeout(900);
      const due0 = await st(p, "Traffic Flow");
      ok(due0.kind === "due" && due0.dashed && due0.ring < 0.95 && due0.alpha < 1, tag + ": a gold node fades once its review is due", JSON.stringify(due0));
      ok((await p.evaluate(() => IkoMastery.dueIds().length)) === 3, tag + ": all 3 cards are due after 1.5 days");
      const nud = await p.evaluate(() => { const b = document.querySelector(".mc-nudge.mc-home"); if (!b || b.hidden) return null; const r = b.getBoundingClientRect(); const hit = [...document.querySelectorAll(".cloud-top > :not(.top-r), .cloud-top .top-r > *")].filter((e) => !e.hidden && e.offsetParent && e !== b && e.getBoundingClientRect().width).some((e) => { const q = e.getBoundingClientRect(); return !(q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom); }); return { t: b.textContent, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, hit, h: r.height }; });
      ok(nud && nud.t === "3 cards to refresh" && nud.inView && !nud.hit, tag + ": the cloud shows a small '3 cards to refresh' nudge that clears the controls", JSON.stringify(nud));
      ok(nud && (!touch || nud.h >= 44) , tag + ": the nudge is a full touch target on touch", JSON.stringify(nud));
      const strokes2 = await p.evaluate(() => window.__strokes.slice());
      ok(strokes2.some((s) => s === goldCol + "|2,2"), tag + ": due nodes draw a dashed gold ring", String(strokes2.length));
      const ncn = await contrast(p, ".mc-nudge.mc-home"); ok(ncn >= 4.5, tag + ": the nudge has AA contrast", String(ncn));
      await toCloudDeck(p);
      ok((await p.textContent("#mc-tools .mc-nudge")) === "3 cards to refresh", tag + ": the deck shows the nudge too");
      await p.click("#mc-tools .mc-nudge"); await p.waitForSelector("dialog.mc-dlg[open] .mc-due");
      const c0 = own().length;
      ok((await p.locator(".mc-due").count()) === 3 && (await p.locator(".mc-due .mc-state", { hasText: "Needs review" }).count()) === 3 && /3 cards are ready/.test(await p.textContent(".mc-due-banner")), tag + ": due cards show 'Needs review' and a banner");
      const faded = await p.evaluate(() => getComputedStyle(document.querySelector(".mc-due .gcard")).filter);
      ok(/grayscale/.test(faded) && /opacity/.test(faded), tag + ": a due card is visibly faded", faded);
      // 6. re-check with the lesson's own questions
      const tfCell = p.locator(".mc-cell", { hasText: "Traffic Flow" }).first();
      await tfCell.locator(".mc-refresh").click(); await p.waitForSelector(".mc-dlg .mc-opt");
      await p.locator(".mc-dlg .mc-opt", { hasText: /^The colour$/ }).first().click(); await p.waitForSelector(".mc-miss");
      const miss = await st(p, "Traffic Flow");
      ok(miss.kind === "due" && miss.stage === 0 && /stays as it is/.test(await p.textContent(".mc-miss")), tag + ": a miss changes nothing and says so kindly");
      const cloudBefore = await p.evaluate(() => localStorage.getItem("ikolearn.v1.cloud"));
      await p.click('.mc-res button:has-text("Try again")'); await p.waitForSelector(".mc-dlg .mc-opt:not([disabled])");
      await answerRight(p); await p.waitForSelector(".mc-ok");
      ok(/Next review in 3 days/.test(await p.textContent(".mc-ok")), tag + ": a pass sets the next interval (3 days)", await p.textContent(".mc-ok"));
      const bright = await st(p, "Traffic Flow");
      ok(bright.kind === "gold" && bright.stage === 1 && bright.ring >= 0.95 && !bright.dashed && (await p.evaluate(() => IkoMastery.dueIds().length)) === 2, tag + ": it is bright again at stage 1; 2 still due", JSON.stringify(bright));
      ok((await p.evaluate(() => document.querySelector(".mc-toast").textContent)).includes("bright again"), tag + ": review celebration shown");
      ok((await rec(p)).n[(await idOf(p, "Traffic Flow"))][0] === 1 && (await p.evaluate(() => localStorage.getItem("ikolearn.v1.cloud"))) === cloudBefore, tag + ": the new stage is stored under the new key; the cloud is byte for byte unchanged");
      await p.click('.mc-dlg .mc-res button:has-text("Back to your collection")');
      ok((await p.locator(".mc-due").count()) === 2 && /Bright · review in 3 days/.test(await p.textContent(".mc-cell:has-text('Traffic Flow') .mc-state")), tag + ": the collection updates: 2 due, Traffic Flow bright for 3 days");
      // a card whose questions are no longer on the device
      await p.locator(".mc-cell", { hasText: "Counting Basics" }).first().locator(".mc-refresh").click();
      ok((await p.locator(".mc-dlg button", { hasText: "Open lesson" }).count()) === 1, tag + ": no saved questions -> Open lesson, no call");
      ok(own().length === c0, tag + ": no API calls during the refresh and re-check", own().slice(c0).join(","));
      // 7. the interval ladder 1, 3, 7, 14, 30 (and it stops at 30)
      await p.keyboard.press("Escape");
      const seen = [3];
      for (const [s] of [[1], [2], [3], [4]]) {
        await skewBy(p, STEPS[s] * 0.5);
        ok((await st(p, "Traffic Flow")).kind === "gold", tag + ": not due half way through " + STEPS[s] + " days");
        await skewBy(p, STEPS[s] * 0.6);
        ok((await st(p, "Traffic Flow")).kind === "due", tag + ": due after " + STEPS[s] + " days");
        await p.evaluate(() => IkoMastery.open()); await p.waitForSelector("dialog.mc-dlg[open] .mc-page");
        await p.locator(".mc-cell", { hasText: "Traffic Flow" }).first().locator(".mc-refresh").click(); await p.waitForSelector(".mc-dlg .mc-opt");
        await answerRight(p); await p.waitForSelector(".mc-ok");
        seen.push(Number(/in (\d+) days/.exec(await p.textContent(".mc-ok"))[1]));
        await p.keyboard.press("Escape");
      }
      ok(seen.join() === "3,7,14,30,30", tag + ": intervals climb 3, 7, 14, 30 and stop at 30", seen.join());
      ok(errs.length === 0, tag + ": no page errors", errs.join("|"));
    } catch (e) { fails.push(tag + ": threw -> " + String(e.message).split("\n").slice(0, 3).join(" / ") + " | dialog: " + (await p.evaluate(() => { const d = document.querySelector("dialog.mc-dlg"); return d ? d.open + " " + d.innerText.replace(/\s+/g, " ").slice(0, 400) : "none"; }).catch(() => "?"))); }
    await ctx.close();
  }
}

// formats and keys: with and without mastery.js the app writes the same keys, plus exactly one new one
{
  const keysOf = async (noModule) => {
    const { ctx, p } = await open({ width: 1280, height: 860, touch: false, theme: "light", noModule });
    await p.click("#cloud-deck"); await p.waitForSelector("#deck:not([hidden])"); await p.waitForTimeout(500);
    const k = await p.evaluate(() => Object.keys(localStorage).sort()), cloud = await p.evaluate(() => localStorage.getItem("ikolearn.v1.cloud")), lessons = await p.evaluate(() => localStorage.getItem("ikolearn.v1.lessons"));
    await ctx.close(); return { k, cloud, lessons };
  };
  const a = await keysOf(true), b = await keysOf(false);
  ok(JSON.stringify(b.k.filter((x) => !a.k.includes(x))) === JSON.stringify([KEY]) && a.k.every((x) => b.k.includes(x)), "storage: the only new key is " + KEY, JSON.stringify(b.k.filter((x) => !a.k.includes(x))));
  const stripT = (s) => JSON.parse(s).v;
  ok(stripT(a.cloud) === stripT(b.cloud), "storage: the cloud format version is untouched");
  ok(Object.keys(JSON.parse(a.lessons)).join() === Object.keys(JSON.parse(b.lessons)).join(), "storage: lessons keep their shape");
}

// returning after a long time on first use: nothing is overdue (the clock starts at migration)
{
  const { ctx, p } = await open({ width: 1280, height: 860, touch: false, theme: "light", skew: 40 });
  ok((await p.evaluate(() => IkoMastery.dueIds().length)) === 0 && (await st(p, "Traffic Flow")).kind === "gold", "migration: a learner back after 40 days is not buried in reviews");
  await skewBy(p, 1.2);
  ok((await p.evaluate(() => IkoMastery.dueIds().length)) === 4, "migration: reviews start a day after first sight");
  await ctx.close();
}

// reduced motion: the same words, no animation
{
  const { ctx, p } = await open({ width: 1280, height: 860, touch: false, theme: "light", motion: "reduce" });
  try {
    await p.evaluate(() => IkoMastery.open()); await p.waitForSelector("dialog.mc-dlg[open] .gslot");
    await p.locator(".mc-dlg .gslot", { hasText: "Growing Seeds" }).first().click(); await p.waitForSelector("#lesson:not([hidden])"); await p.waitForTimeout(400);
    await p.click("#l-cont"); await p.waitForSelector("#l-quiz fieldset.q");
    await p.locator("#l-quiz fieldset.q").first().locator("label.opt").nth(0).click(); await p.waitForSelector(".mc-toast:not([hidden])");
    const fx = await p.evaluate(() => { const t = document.querySelector(".mc-toast"), s = t.querySelector(".mc-spark"); return { cls: t.className, an: getComputedStyle(t).animationName, sp: getComputedStyle(s).display, text: t.textContent }; });
    ok(!/\bfx\b/.test(fx.cls) && fx.an === "none" && fx.sp === "none" && /Growing Seeds is gold/.test(fx.text), "reduced motion: the celebration is text only, no animation, no spark", JSON.stringify(fx));
  } catch (e) { fails.push("reduced motion: threw -> " + String(e.message).split("\n").slice(0, 3).join(" / ")); }
  await ctx.close();
}

// the lesson levels share the same aesthetics: the collection opens and counts the same
for (const level of ["simple", "deeper"]) {
  const { ctx, p, errs } = await open({ width: 390, height: 700, touch: true, theme: "dark", level });
  try {
    await p.evaluate(() => IkoMastery.open()); await p.waitForSelector("dialog.mc-dlg[open] .mc-page");
    const c = await p.evaluate(() => [...document.querySelectorAll(".mc-count")].map((x) => x.textContent).join(","));
    ok(c === "3 of 4,0 of 3,1 of 2" && errs.length === 0 && (await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)), "level " + level + ": collection counts and fits", c);
  } catch (e) { fails.push("level " + level + ": threw -> " + String(e.message).split("\n").slice(0, 3).join(" / ")); }
  await ctx.close();
}

await browser.close(); server.close();
console.log("gamify e2e: " + pass + " passed" + (fails.length ? ", " + fails.length + " FAILED" : ""));
fails.forEach((f) => console.log("  x " + f));
process.exit(fails.length ? 1 : 0);
