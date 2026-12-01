// Headless check: the Topics pane shows a visible Add Topic button at 390px, and adding a
// topic through Iko puts that topic in the list. Every /api/ikolearn call is mocked.
// Run: IKOLEARN_PW=<path to node_modules/playwright-core> node scripts/ikolearn-add-topic-e2e.mjs [--root public]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg("--root", "public"));
if (!process.env.IKOLEARN_PW) { console.log("ikolearn add-topic e2e: skipped (set IKOLEARN_PW to a playwright-core folder)"); process.exit(0); }
const PW = await import(pathToFileURL(path.join(process.env.IKOLEARN_PW, "index.mjs")).href), { chromium } = PW;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/ikolearn" || p === "/ikolearn/") p = "/ikolearn/index.html";
  if (p === "/ikolearn/learners") p = "/ikolearn/learners.html";
  if (p === "/ikolearn/family") p = "/ikolearn/family.html";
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
const browser = await (process.env.IKOLEARN_BROWSER ? PW[process.env.IKOLEARN_BROWSER].launch() : chromium.launch({ executablePath: process.env.IKOLEARN_CHROME || "/usr/bin/google-chrome" }));

const nd = (rows) => rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
const BL = (x) => x + " explained in plain words, one small step at a time, for anyone.";
const REPLY = (text) => {
  if (/guitar/i.test(text)) return { say: "Guitar is on your cloud now.", topics: [{ name: "Guitar", parent: "", signal: "curious", chain: [], placement: "parent", target: "", why: "a whole subject of its own", blurb: BL("Guitar") }] };
  return { say: "Happy to help with that.", topics: [] };
};
const HOOK = () => { let real; Object.defineProperty(window, "IkoCloudView", { configurable: true, get: () => real, set: (v) => { real = Object.assign({}, v, { create: (c, o) => { const view = v.create(c, o); (window.__views = window.__views || []).push({ id: c.id, view }); return view; } }); } }); };
const SEED = () => {
  const C = window.IkoCloud, T = Date.now() - 3 * 864e5, c = C.create("Maya", T);
  const kids = (n) => n.map((x, i) => ({ name: x, order: i + 1, score: 0.9 - i * 0.1, why: "", role: "core", blurb: x + " explained in plain words, step by step, for anyone." }));
  C.applyCreate(c, { items: [
    { node: { name: "Volcanoes", chain: ["Earth Science"] }, card: { title: "Volcanoes", blurb: "Mountains that let out melted rock.", goal: "" }, children: kids(["Magma", "Eruptions", "Lava Types"]) },
    { node: { name: "Sourdough Bread", chain: ["Baking"] }, card: { title: "Sourdough Bread", blurb: "Bread raised by a living starter.", goal: "" }, children: kids(["Starter Basics", "Kneading", "Proofing"]) }
  ] }, { t: T });
  c.order.forEach((x) => { if (!c.nodes[x].blurb) c.nodes[x].blurb = c.nodes[x].label + " in plain words, a little at a time, for anyone."; });
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, chat: 1, draw: 1, iko: 1 } }));
  localStorage.setItem("ikolearn.v1.thread", JSON.stringify([{ id: "m1", at: T, role: "model", local: true, text: "Welcome back, Maya." }]));
};

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Toronto", reducedMotion: "reduce" });
const p = await ctx.newPage();
p.setDefaultTimeout(8000);
const errs = [];
p.on("pageerror", (e) => errs.push("pageerror " + e.message));
p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
await p.addInitScript(HOOK);
await p.route("**/api/ikolearn/**", async (r) => {
  const at = new URL(r.request().url()).pathname.replace("/api/ikolearn", "");
  let b = {}; try { b = JSON.parse(r.request().postData() || "{}"); } catch { b = {}; }
  if (at === "/examples") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, examples: ["Birdsong", "Baking bread"], growth: [] }) });
  if (at === "/chat") {
    const t = ((b.messages || []).filter((m) => m.role === "user").pop() || {}).text || "";
    const rp = REPLY(t);
    return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: nd([{ t: "start", model: "m" }, { t: "delta", text: rp.say }, { t: "cloud", topics: rp.topics, ghosts: [] }, { t: "done" }]) });
  }
  if (at === "/create") return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: nd([{ t: "done", items: [] }]) });
  return r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"off"}' });
});
await p.goto(BASE + "/ikolearn");
await p.evaluate(SEED);
await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" });
await p.waitForTimeout(700);

try {
  await p.waitForSelector("#topic-jump:not([hidden])");
  await p.click("#topic-jump");
  await p.waitForSelector("#topic-list:not([hidden])");
  const add = p.locator("#topic-list .topic-add");
  ok(await add.isVisible(), "Add Topic is visible in the Topics pane at 390px");
  ok((await add.textContent()).trim() === "Add Topic", "the button is labelled Add Topic");
  const geo = await p.evaluate(() => {
    const pane = document.querySelector("#topic-list");
    const btn = pane.querySelector(".topic-add");
    const pr = pane.getBoundingClientRect(), br = btn.getBoundingClientRect();
    return {
      paneW: Math.round(pr.width), paneR: Math.round(pr.right), paneL: Math.round(pr.left),
      paneT: Math.round(pr.top), paneB: Math.round(pr.bottom),
      btnW: Math.round(br.width), btnR: Math.round(br.right), btnL: Math.round(br.left),
      btnT: Math.round(br.top), btnB: Math.round(br.bottom),
      vw: window.innerWidth,
      overflow: br.right > pr.right + 1 || br.left < pr.left - 1 || br.top < pr.top - 1 || br.bottom > pr.bottom + 1 || pr.right > window.innerWidth + 1 || pr.left < -1
    };
  });
  ok(geo.vw === 390 && !geo.overflow && geo.btnW >= 200 && geo.paneW <= 390, "the button and pane fit inside 390px without overflowing", JSON.stringify(geo));
  const before = await p.$$eval("#topic-list .topic-jump-item", (els) => els.map((e) => e.textContent.trim()));
  ok(!before.some((l) => /guitar/i.test(l)), "Guitar is not already in the list");
  await add.click();
  const afterClick = await p.evaluate(() => ({
    paneHidden: document.querySelector("#topic-list").hidden,
    sheetOpen: !document.querySelector("#iko-sheet").hidden,
    say: (document.querySelector("#iko-say") || {}).textContent || ""
  }));
  ok(afterClick.paneHidden, "tapping Add Topic closes the Topics pane");
  ok(afterClick.sheetOpen, "tapping Add Topic opens Iko");
  ok(/What topics would you like to add\?/.test(afterClick.say), "Iko asks what topics to add", afterClick.say);
  await p.fill("#iko-in", "Guitar");
  await p.press("#iko-in", "Enter");
  await p.waitForFunction(() => !document.querySelector("#iko-log .streaming") && document.querySelectorAll("#iko-log .iko-msg").length > 0, null, { timeout: 8000 });
  await p.waitForTimeout(800);
  if (!(await p.evaluate(() => document.querySelector("#iko-sheet").hidden))) {
    await p.keyboard.press("Escape");
    await p.waitForTimeout(200);
    if (!(await p.evaluate(() => document.querySelector("#iko-sheet").hidden))) {
      await p.click("#iko-x");
      await p.waitForTimeout(200);
    }
  }
  await p.click("#topic-jump");
  await p.waitForSelector("#topic-list:not([hidden])");
  const after = await p.$$eval("#topic-list .topic-jump-item", (els) => els.map((e) => e.textContent.trim()));
  ok(after.some((l) => /guitar/i.test(l)), "Guitar appears in the Topics list after being added", after.join(" | "));
  const stored = await p.evaluate(() => {
    const C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud"));
    return C.subjects(c).map((s) => s.label);
  });
  ok(stored.some((l) => /guitar/i.test(l)), "Guitar is persisted on the cloud", stored.join(" | "));
  ok(!errs.length, "no console errors", errs.join(" | "));
} catch (e) {
  fails.push("add-topic flow threw -> " + String(e.message || e).split("\n")[0]);
}

await ctx.close();
await browser.close();
server.close();
console.log(`ikolearn add-topic e2e: ${pass} passed${fails.length ? `, ${fails.length} FAILED` : ""}`);
fails.forEach((f) => console.log("  x " + f));
process.exit(fails.length ? 1 : 0);
