// Lesson end: Continue in <Subject> / <Topic> above Or branch out above Also in progress, on-topic items first.
// Run: IKOLEARN_PW=<dir> node scripts/ikolearn-lessonend-e2e.mjs [--shots DIR]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SHOTS = arg("--shots", "");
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

const SEED = ({ now }) => {
  const C = window.IkoCloud, T = now - 9 * 864e5, c = C.create("Maya", T);
  const mk = (name, chain, children, t) => C.applyCreate(c, { items: [{ node: { name, chain }, card: { title: name, blurb: name + " in plain words.", goal: "" }, children: children.map((x, j) => ({ name: typeof x === "string" ? x : x.name, order: j + 1, score: 0.8 - j * 0.05, why: "", role: typeof x === "string" ? "core" : x.role, blurb: (typeof x === "string" ? x : x.name) + " in plain words." })) }] }, { t });
  mk("Traffic Flow", ["System Design"], ["Bottlenecks", "Queues and Buffers", "Load Balancing", { name: "Traffic Shaping", role: "optional" }], T);
  mk("Photosynthesis", ["Plants"], ["Growing Seeds", "Seed Parts"], T + 1000);
  mk("Counting", ["Math"], ["Counting Basics", "Number Lines"], T + 2000);
  mk("Networks", ["Computer Science"], ["Network Design", "Routing"], T + 3000);
  const id = (l) => c.order.find((x) => c.nodes[x].label === l);
  C.applyPath(c, id("Traffic Flow"), ["Bottlenecks", "Queues and Buffers", "Load Balancing"], "Queues and Buffers", T);
  // other subjects started (Also in progress), staggered recency
  ["Growing Seeds", "Seed Parts", "Counting Basics", "Number Lines"].forEach((l, i) => { const n = c.nodes[id(l)]; n.ghost = false; n.opened = true; n.engaged = 1; n.touched = now - (i + 1) * 3600e3; });
  c.profile.onboarded = T;
  const tf = id("Traffic Flow");
  const text = ["INTRO: Traffic Flow is how requests move through a system.", "EXPLAIN: Traffic Flow depends on capacity and demand.", "STEP 1: Find the slowest part.", "EXAMPLE: A checkout line.", "CHECK: What limits flow?", "ANSWER: The bottleneck.", "NEXT: Look at Bottlenecks."].join("\n");
  const lessons = { [tf]: { at: now, ans: [], text, qs: [{ q: "What limits flow?", options: ["The bottleneck", "The colour", "The name"], answer: 0 }] } };
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(lessons));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, deck: 1, iko: 1, grow: 1 } }));
};

for (const [width, height, touch] of [[1280, 860, false], [390, 700, true]]) {
  for (const theme of ["light", "dark", "ikosagon"]) {
    const tag = width + "/" + theme;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, timezoneId: "America/Toronto" });
    const p = await ctx.newPage(); p.setDefaultTimeout(8000);
    const errs = [], calls = [];
    p.on("pageerror", (e) => errs.push(e.message));
    await p.route("**/api/ikolearn/**", (r) => { calls.push(r.request().url()); return r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false}' }); });
    try {
      await p.goto(BASE + "/ikolearn");
      await p.evaluate(SEED, { now: Date.now() });
      await p.evaluate((t) => localStorage.setItem("ikolearn-theme", t), theme);
      await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForTimeout(800);
      const opened = await p.evaluate(() => { const b = [...document.querySelectorAll("button, a")].find((x) => /Traffic Flow/.test(x.textContent) && x.offsetParent); if (b) { b.click(); return b.className; } return ""; });
      await p.waitForTimeout(900);
      if (!(await p.$("#lesson:not([hidden])"))) {
        // open via the card hub if a chip opened the hub
        const hb = await p.$("#hub:not([hidden]) button:has-text('lesson'), #hub:not([hidden]) button:has-text('Lesson')");
        if (hb) { await hb.click(); await p.waitForTimeout(800); }
      }
      const r = await p.evaluate(() => {
        const nx = document.querySelector("#l-next");
        const top = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY : null; };
        const labels = (s) => [...document.querySelectorAll(s + " .wn-opt")].map((b) => (b.querySelector(".wn-label") || b.querySelector(".link") || b).textContent);
        const order = [...nx.children].map((e) => e.className + ":" + (e.textContent || "").slice(0, 30));
        const tray = document.querySelector("#holder .tray"), kids = document.querySelector("#h-kids");
        const tb = tray && tray.getBoundingClientRect(), kb = kids && kids.getBoundingClientRect();
        const after = tray ? getComputedStyle(tray, "::after") : null;
        return {
          lesson: !document.querySelector("#lesson").hidden, title: document.querySelector("#l-title").textContent,
          heads: [...nx.querySelectorAll(".l-head, .wn-sub")].map((h) => h.textContent),
          cont: labels(".wn-cont"), branch: labels(".wn-branch"), alt: labels(".wn-alt"),
          contTop: top(".wn-cont"), branchTop: top(".wn-branch"), altTop: top(".wn-alt"),
          doneTop: top("#l-done"),
          buried: [...document.querySelectorAll("#l-path button, #l-path a")].map((b) => b.textContent),
          more: (document.querySelector("#l-next .wn-more") || {}).textContent || "",
          overflowX: document.documentElement.scrollWidth > innerWidth + 1,
          rail: tb && kb ? { trayBottom: Math.round(tb.bottom), kidsTop: Math.round(kb.top), afterBottom: after && after.bottom, kidsText: kids.textContent.slice(0, 80) } : null,
          order,
        };
      });
      if (theme === "light") console.log(tag, JSON.stringify(r));
      ok(r.lesson && r.title === "Traffic Flow", tag + " lesson open", r.title);
      ok(/^Continue in System Design \/ Traffic Flow$/.test(r.heads[0] || ""), tag + " continue heading", r.heads.join("|"));
      ok(r.cont[0] === "Bottlenecks", tag + " core path next first", r.cont.join("|"));
      ok(r.cont.filter((x) => !/What comes next/.test(x)).every((x) => ["Bottlenecks", "Queues and Buffers", "Load Balancing"].includes(x)), tag + " continue items on topic", r.cont.join("|"));
      ok(r.cont.filter((x) => !/What comes next/.test(x)).length >= 2, tag + " 2-3 continue items", r.cont.join("|"));
      ok(r.branch.includes("Traffic Shaping"), tag + " branch out has the side path", r.branch.join("|"));
      ok(r.branch.some((x) => x === "Network Design"), tag + " branch out has one related other subject (Design)", r.branch.join("|"));
      ok(!r.branch.some((x) => /Seeds|Counting|Number Lines/.test(x)), tag + " branch out not unrelated", r.branch.join("|"));
      ok(r.altTop === null || (r.contTop < r.altTop && (r.branchTop === null || r.branchTop < r.altTop)), tag + " Continue above branch above Also in progress");
      ok(r.alt.length <= 2, tag + " Also in progress shows at most 2", r.alt.join("|"));
      ok(r.alt.every((x) => !/Bottlenecks|Queues|Load|Traffic/.test(x)), tag + " Also in progress only other subjects", r.alt.join("|"));
      ok(!r.buried.some((t) => /What comes next/.test(t)), tag + " no buried What comes next link", r.buried.join("|"));
      ok(!r.overflowX, tag + " no horizontal overflow");
      ok(errs.length === 0, tag + " no page errors", errs.join("|"));
      if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, "end-" + width + "-" + theme + ".png"), fullPage: true }); }
    } catch (e) { fails.push(tag + " threw: " + e.message.split("\n")[0]); }
    await ctx.close();
  }
}
await browser.close(); server.close();
console.log("lesson end e2e: " + pass + " passed" + (fails.length ? ", " + fails.length + " FAILED:\n  " + fails.join("\n  ") : ""));
process.exit(fails.length ? 1 : 0);
