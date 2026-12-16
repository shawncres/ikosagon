// Iko suggests real books: rare Open Library suggestions (public/ikolearn/books.js). Open Library is mocked with route interception.
// Run: IKOLEARN_PW=<dir> node scripts/ikolearn-books-e2e.mjs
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
const DAY = 864e5;
const DOCS = { docs: [
  { key: "/works/OL1W", title: "Designing Data Systems", author_name: ["A. Writer"], first_publish_year: 2019, edition_count: 12, ebook_access: "borrowable", has_fulltext: true, cover_i: 111, language: ["eng"] },
  { key: "/works/OL2W", title: "Flow & Queues: A Guide", author_name: ["B. Author"], first_publish_year: 2015, edition_count: 5, ebook_access: "no_ebook", cover_i: 222, language: ["eng"] },
  { key: "/works/OL3W", title: "Systems Thinking", author_name: ["C. Person"], first_publish_year: 2008, edition_count: 30, cover_i: 0, language: ["eng"] },
  { key: "/works/OL4W", title: "No Author Book", first_publish_year: 2020, edition_count: 99 },
  { key: "/works/OL5W", title: "Old Book", author_name: ["D. Old"], first_publish_year: 1901, edition_count: 1 },
] };

// subjects: System Design (Traffic Flow + 4 children + 2 deeper = big branch), Plants, Math, History
const SEED = ({ ageDays, gold }) => {
  const C = window.IkoCloud, now = Date.now(), T = now - ageDays * 864e5, c = C.create("Maya", T);
  const mk = (name, chain, children, t) => C.applyCreate(c, { items: [{ node: { name, chain }, card: { title: name, blurb: name + ".", goal: "" }, children: children.map((x, j) => ({ name: x, order: j + 1, score: 0.8 - j * 0.05, why: "", role: "core" })) }] }, { t });
  mk("Traffic Flow", ["System Design"], ["Bottlenecks", "Queues and Buffers", "Load Balancing", "Traffic Shaping", "Backpressure", "Rate Limits"], T);
  mk("Photosynthesis", ["Plants"], ["Growing Seeds", "Seed Parts", "Leaves", "Chlorophyll"], T + 1000);
  mk("Counting", ["Math"], ["Counting Basics", "Number Lines", "Tally Marks"], T + 2000);
  mk("Maps", ["History"], ["Old Maps", "Compass"], T + 3000);
  const id = (l) => c.order.find((x) => c.nodes[x].label === l);
  const G = { opened: true, engaged: 2, correct: 3 };
  const ALL = ["Traffic Flow", "Bottlenecks", "Queues and Buffers", "Load Balancing", "Traffic Shaping", "Backpressure", "Rate Limits", "Photosynthesis", "Growing Seeds", "Seed Parts", "Leaves", "Chlorophyll", "Counting", "Counting Basics", "Number Lines", "Tally Marks", "Maps", "Old Maps", "Compass"];
  ALL.forEach((l) => Object.assign(c.nodes[id(l)], { ghost: false, touched: now - 3600e3, opened: true, engaged: 1 }));
  gold.forEach((l) => Object.assign(c.nodes[id(l)], G));
  c.profile.onboarded = T;
  C.joinDeck(c, now);
  const body = (t) => ["INTRO: " + t + ".", "EXPLAIN: " + t + " matters.", "STEP 1: Look.", "EXAMPLE: A line.", "CHECK: Why?", "ANSWER: Because.", "NEXT: Go on."].join("\n");
  const q = (a) => ({ q: "What limits flow in " + a + "?", options: ["The bottleneck", "The colour", "The name"], answer: 0 });
  const lessons = {};
  ALL.forEach((l) => { lessons[id(l)] = { at: now, ans: [], text: body(l), qs: [q(l)], ck: gold.includes(l) ? { r: 1, p: now - 3600e3, miss: 0, c: 1, set: 0 } : undefined }; });
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(lessons));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, deck: 1, iko: 1, grow: 1 } }));
};
const open = async ({ width = 1280, height = 860, theme = "light", ageDays = 30, gold = [], mode = "ok", books = null } = {}) => {
  const ctx = await browser.newContext({ viewport: { width, height }, timezoneId: "America/Toronto" });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = [], ol = [];
  p.on("pageerror", (e) => errs.push(e.message));
  await p.route("**/api/ikolearn/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await p.route("https://covers.openlibrary.org/**", (r) => r.fulfill({ status: 200, contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64") }));
  await p.route("https://openlibrary.org/search.json**", async (r) => {
    ol.push(r.request().url());
    if (mode === "fail") return r.fulfill({ status: 500, body: "nope" });
    if (mode === "offline") return r.abort("internetdisconnected");
    if (mode === "slow") await new Promise((res) => setTimeout(res, 12000));
    return r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(DOCS) });
  });
  await p.goto(BASE + "/ikolearn");
  await p.evaluate(SEED, { ageDays, gold });
  if (books) await p.evaluate((b) => localStorage.setItem("ikolearn.books.v1", JSON.stringify(b)), books);
  await p.evaluate((t) => localStorage.setItem("ikolearn-theme", t), theme);
  await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" });
  await p.waitForFunction(() => window.IkoBooks, null, { timeout: 8000 });
  await p.waitForTimeout(500);
  return { ctx, p, errs, ol };
};
const idOf = (p, label) => p.evaluate((l) => { const c = IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")); return c.order.find((x) => c.nodes[x].label === l); }, label);
// open a passed lesson's end through the Collection
const lessonEnd = async (p, label) => {
  if (await p.isHidden("#cloud")) { await p.click("#l-back").catch(() => {}); await p.waitForTimeout(400); }
  if (await p.isHidden("#cloud")) { await p.evaluate(() => { const b = document.querySelector("#hub-back, #d-back"); if (b) b.click(); }); await p.waitForTimeout(400); }
  await p.click("#cloud-deck"); await p.waitForSelector("#deck:not([hidden]) #mc-tools .mc-open");
  await p.click("#mc-tools .mc-open"); await p.waitForSelector("dialog.mc-dlg[open]");
  const hit = await p.evaluate((l) => { const els = [...document.querySelectorAll("dialog.mc-dlg button, dialog.mc-dlg [role=button], dialog.mc-dlg .gcard")]; const e = els.find((x) => (x.textContent + " " + (x.getAttribute("aria-label") || "")).includes(l)); if (e) { e.click(); return els.length; } return "none " + els.length + " " + document.querySelector("dialog.mc-dlg").innerText.slice(0, 300); }, label);
  if (typeof hit === "string") console.log("OPENFAIL", label, hit);
  await p.waitForSelector("#lesson:not([hidden])", { timeout: 5000 }).catch(() => fails.push("lesson did not open")); await p.waitForTimeout(900);
};
const cards = (p) => p.locator(".bk-card").count();
const booksState = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("ikolearn.books.v1") || "null"));
const SIX = ["Traffic Flow", "Bottlenecks", "Queues and Buffers", "Load Balancing", "Traffic Shaping", "Backpressure"];
const TEN = SIX.concat(["Counting Basics", "Number Lines", "Tally Marks", "Old Maps"]);

// 1. threshold: 5 passed in a branch (and < 10 total?) -> no; use 5 in branch but 10 total
{
  const { ctx, p, errs, ol } = await open({ gold: ["Traffic Flow", "Bottlenecks", "Queues and Buffers", "Load Balancing", "Traffic Shaping", "Counting Basics", "Number Lines", "Tally Marks", "Old Maps", "Compass", "Maps"] });
  await lessonEnd(p, "Bottlenecks");
  ok((await p.getAttribute("#lesson .l-main", "data-done")) === "1", "lesson end reached", await p.getAttribute("#lesson .l-main", "data-done"));
  ok((await cards(p)) === 0 && ol.length === 0, "5 passed checks in a branch: no suggestion", "cards " + (await cards(p)) + " calls " + ol.length);
  ok(errs.length === 0, "no page errors", errs.join("|"));
  await ctx.close();
}
// 2. 3 passed never fires (original threshold)
{
  const { ctx, p, ol } = await open({ gold: ["Traffic Flow", "Bottlenecks", "Queues and Buffers", "Counting Basics", "Number Lines", "Tally Marks", "Old Maps", "Compass", "Maps", "Counting"] });
  await lessonEnd(p, "Bottlenecks");
  ok((await cards(p)) === 0 && ol.length === 0, "3 passed checks in a branch: no suggestion");
  await ctx.close();
}
// 3. first week suppression
{
  const { ctx, p, ol } = await open({ ageDays: 3, gold: TEN });
  await lessonEnd(p, "Bottlenecks");
  ok((await cards(p)) === 0 && ol.length === 0, "first 7 days: no suggestion");
  await ctx.close();
}
// 4. fewer than ~10 passed checks overall
{
  const { ctx, p, ol } = await open({ gold: SIX.concat(["Rate Limits"]) });
  await lessonEnd(p, "Bottlenecks");
  ok((await cards(p)) === 0 && ol.length === 0, "fewer than 10 passed checks overall: no suggestion", "cards " + (await cards(p)));
  await ctx.close();
}
// 5. fires at 6 in a branch, content, links, once, dismiss persists, cooldown, per-subject cap
{
  const { ctx, p, errs, ol } = await open({ gold: TEN });
  await lessonEnd(p, "Bottlenecks");
  await p.waitForSelector(".bk-card", { timeout: 6000 }).catch(() => {});
  ok((await cards(p)) === 1, "6 passed checks in a branch: one suggestion card", "cards " + (await cards(p)));
  const info = await p.evaluate(() => {
    const c = document.querySelector(".bk-card"); if (!c) return null;
    const next = document.getElementById("l-next");
    return { after: Boolean(next.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING), n: c.querySelectorAll(".bk-book").length, text: c.textContent,
      g: [...c.querySelectorAll(".bk-links a")].filter((a) => a.textContent === "Find buying options").map((a) => [a.href, a.target, a.rel]),
      ol: [...c.querySelectorAll(".bk-links a")].filter((a) => a.textContent === "Open Library").map((a) => a.href),
      imgs: [...c.querySelectorAll("img")].map((i) => [i.getAttribute("loading"), i.alt]), modal: Boolean(c.closest("dialog")), dismiss: (c.querySelector(".bk-foot button") || {}).textContent, q: null };
  });
  ok(info && info.after, "the card sits below the Continue sections");
  ok(info && info.n >= 1 && info.n <= 3, "at most 3 books", info && String(info.n));
  ok(info && !info.text.includes("No Author Book"), "books without an author are filtered out");
  ok(info && info.text.includes("well-loved books") && info.text.includes("Open Library") && info.text.includes("doesn't sell"), "soft wording and the Open Library note");
  ok(info && info.dismiss === "Not now", "quiet Not now dismiss");
  ok(info && info.g.length && info.g.every(([h, t, r]) => t === "_blank" && /noopener/.test(r)) && info.g.some(([h]) => h === "https://www.google.com/search?q=" + encodeURIComponent("Designing Data Systems A. Writer ebook")), "Google buying link is encoded, new tab, noopener", info && JSON.stringify(info.g));
  ok(info && info.ol.some((h) => h === "https://openlibrary.org/works/OL1W"), "Open Library link", info && JSON.stringify(info.ol));
  ok(info && info.imgs.every(([l, a]) => l === "lazy" && /^Cover of /.test(a)), "covers lazy-loaded with alt");
  ok(info && !info.modal, "not a modal");
  ok(ol.length === 1 && /q=/.test(ol[0]), "one Open Library query", ol.join(" "));
  const s1 = await booksState(p);
  ok(s1 && s1.learners.maya && Object.keys(s1.learners.maya.sub).length === 1, "shown subject remembered under ikolearn.books.v1", JSON.stringify(s1));
  // dismiss
  await p.click(".bk-card .bk-foot button", { timeout: 3000 }).catch(() => fails.push("dismiss click failed")); await p.waitForTimeout(200);
  ok((await cards(p)) === 0, "Not now removes the card");
  const s2 = await booksState(p);
  ok(s2 && Object.keys(s2.learners.maya.dismissed).length === 1, "dismiss remembered", JSON.stringify(s2));
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(3000);
  await lessonEnd(p, "Traffic Flow");
  ok((await cards(p)) === 0, "dismiss persists after reload");
  ok(errs.length === 0, "no page errors", errs.join("|"));
  // cooldown over: same subject still capped
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("ikolearn.books.v1")); s.learners.maya.last = Date.now() - 20 * 864e5; localStorage.setItem("ikolearn.books.v1", JSON.stringify(s)); sessionStorage.clear(); });
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(3000);
  await lessonEnd(p, "Traffic Flow");
  ok((await cards(p)) === 0, "one suggestion per subject ever, even after the cooldown");
  await ctx.close();
}
// 6. cooldown: another subject within 14 days is held back; after 14 days it shows
{
  const sid = null; void sid;
  const { ctx, p } = await open({ gold: TEN.concat(["Photosynthesis", "Growing Seeds", "Seed Parts", "Leaves", "Chlorophyll"]) });
  const sysId = await p.evaluate(() => { const c = IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")); const s = IkoCloud.subjects(c).find((x) => x.label === "System Design"); return s.id; });
  await p.evaluate((id) => localStorage.setItem("ikolearn.books.v1", JSON.stringify({ v: 1, learners: { maya: { last: Date.now() - 5 * 864e5, sub: { [id]: 1 }, shown: {}, dismissed: {} } } })), sysId);
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(3000);
  await lessonEnd(p, "Photosynthesis");
  ok((await cards(p)) === 0, "14-day cooldown: a new subject waits");
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("ikolearn.books.v1")); s.learners.maya.last = Date.now() - 15 * 864e5; localStorage.setItem("ikolearn.books.v1", JSON.stringify(s)); });
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(3000);
  await lessonEnd(p, "Photosynthesis");
  await p.waitForSelector(".bk-card", { timeout: 6000 }).catch(() => {});
  ok((await cards(p)) === 1, "after 14 days a fully lit new subject gets one suggestion", "cards " + (await cards(p)));
  // shows once: leave and come back
  await p.reload({ waitUntil: "networkidle" }); await p.waitForTimeout(3000);
  await lessonEnd(p, "Photosynthesis");
  ok((await cards(p)) === 0, "shows once per subject");
  await ctx.close();
}
// 7. toggle off in Settings
{
  const { ctx, p, ol } = await open({ gold: TEN });
  await p.click("#settings-btn"); await p.waitForSelector("#settings-menu:not([hidden])");
  await p.waitForSelector(".bk-toggle", { timeout: 5000 }).catch(() => {});
  const near = await p.evaluate(() => { const t = document.querySelector(".bk-toggle"); if (!t) return null; const ph = [...document.querySelectorAll("#settings-menu .hc-ph")].map((x) => x.textContent); return ph.indexOf("Book suggestions") > ph.indexOf("Read on your e-reader"); });
  ok(near === true, "Book suggestions toggle in Settings after Read on your e-reader", String(near));
  ok((await p.getAttribute('.bk-toggle button[data-v="on"]', "aria-pressed")) === "true", "toggle on by default");
  await p.click('.bk-toggle button[data-v="off"]');
  ok((await booksState(p)).on === false, "toggle off stored under ikolearn.books.v1");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  await lessonEnd(p, "Bottlenecks");
  ok((await cards(p)) === 0 && ol.length === 0, "toggle off: no suggestion and no Open Library call");
  await ctx.close();
}
// 8. failure and offline: no broken UI, nothing marked
for (const mode of ["fail", "offline"]) {
  const { ctx, p, errs } = await open({ gold: TEN, mode });
  await lessonEnd(p, "Bottlenecks"); await p.waitForTimeout(1500);
  ok((await cards(p)) === 0 && !(await p.evaluate(() => /undefined|\[object/.test(document.body.innerText))), mode + ": no card, no broken UI");
  const s = await booksState(p);
  ok(!s || !s.learners.maya || !Object.keys(s.learners.maya.sub).length, mode + ": nothing marked as shown");
  ok(errs.length === 0, mode + ": no page errors", errs.join("|"));
  await ctx.close();
}
// 9. never during a check
{
  const { ctx, p } = await open({ gold: TEN.concat([]) });
  await lessonEnd(p, "Rate Limits"); // not passed: opens the lesson, not its end
  const done = await p.getAttribute("#lesson .l-main", "data-done");
  await p.click("#l-cont").catch(() => {}); await p.waitForTimeout(800);
  const inCheck = await p.locator("#l-quiz fieldset.q").count();
  await p.waitForTimeout(1500);
  ok(done !== "1" && inCheck > 0, "reached a check", JSON.stringify({ done, inCheck }));
  ok((await cards(p)) === 0, "never shows during a check");
  await ctx.close();
}
// 10. themes and widths: card fits, readable
for (const [width, height] of [[1280, 860], [390, 700]]) for (const theme of ["light", "dark", "ikosagon"]) {
  const { ctx, p, errs } = await open({ width, height, theme, gold: TEN });
  await lessonEnd(p, "Bottlenecks");
  await p.waitForSelector(".bk-card", { timeout: 6000 }).catch(() => {});
  const fit = await p.evaluate(() => { const c = document.querySelector(".bk-card"); if (!c) return null; const r = c.getBoundingClientRect(); return { l: r.left, r: r.right, w: innerWidth, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
  ok(fit && fit.l >= 0 && fit.r <= fit.w + 1 && !fit.over, width + " " + theme + ": card fits the screen", JSON.stringify(fit));
  ok(errs.length === 0, width + " " + theme + ": no page errors", errs.join("|"));
  await ctx.close();
}
await browser.close(); server.close();
console.log("books e2e: " + pass + " passed" + (fails.length ? ", " + fails.length + " FAILED" : ""));
fails.forEach((f) => console.log("  x " + f));
process.exit(fails.length ? 1 : 0);
