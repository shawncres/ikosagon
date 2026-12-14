// End-to-end check for Settings > "Read on your e-reader" (Download EPUB), in a real browser, every /api/ikolearn call mocked:
// the section is there, counts "N lessons ready / N new lessons since your last EPUB", Download EPUB saves ikolearn.epub
// straight away (a zip whose first entry is a stored "mimetype"), a second export keeps the same book id, a new lesson is
// counted as new, and other Settings controls are still there. Run at 1280 desktop and 390x700 touch.
// Run: IKOLEARN_PW=<path to node_modules/playwright-core> node scripts/ikolearn-epub-e2e.mjs [--out DIR] [--root public]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg("--out", ""), ROOT = path.resolve(arg("--root", "public"));
if (!process.env.IKOLEARN_PW) { console.log("ikolearn epub e2e: skipped (set IKOLEARN_PW to a playwright-core folder)"); process.exit(0); }
const { chromium } = await import(pathToFileURL(path.join(process.env.IKOLEARN_PW, "index.mjs")).href);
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
const browser = await chromium.launch({ executablePath: process.env.IKOLEARN_CHROME || "/usr/bin/google-chrome" });

const SEED = ({ now }) => {
  const C = window.IkoCloud, T = now - 20 * 864e5, c = C.create("Maya", T);
  const SUBS = [["Nature", "Ocean Life", ["Coral Reefs", "Whales", "Tides"]], ["Art", "Drawing", ["Shapes", "Shading"]], ["Music", "Rhythm", ["Beats", "Tempo"]], ["Science", "Volcanoes & Rocks", ["Magma", "Eruptions <fast>"]]];
  SUBS.forEach(([sub, top, k], i) => C.applyCreate(c, { items: [{ node: { name: top, chain: [sub] }, card: { title: top, blurb: top + " in plain words.", goal: "" }, children: k.map((x, j) => ({ name: x, order: j + 1, score: 0.8 - j * 0.1, why: "", role: "core", blurb: x + " in plain words." })) }] }, { t: T + i * 1000 }));
  const lessons = {};
  c.order.filter((x) => c.nodes[x].parent).slice(0, 9).forEach((id, i) => {
    const l = c.nodes[id].label;
    const text = ["INTRO: " + l + " is easier than it sounds & worth a look.", "EXPLAIN: First, " + l + " has a small core. Think of it as <one> idea you can hold, with a snippet like \x60x = 1\x60 to anchor it.", "STEP 1: Look closely at " + l + ".", "STEP 2: Name what you see.", "EXAMPLE: A worked example of " + l + ".", "\x60\x60\x60python", "print('hi')", "\x60\x60\x60", "CHECK: What is " + l + "?", "ANSWER: A thing worth knowing.", "NEXT: Try the next topic after " + l + "."].join("\n");
    lessons[id] = { at: now - i * 1000, ans: [], key: "The key idea of " + l + " in one line.", text,
      qs: [0, 1, 2].map((q) => ({ q: "Question " + (q + 1) + " about " + l + "?", options: ["First option", "Second option, the longest one here", "Third option"], answer: 1 })) };
  });
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(lessons));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, deck: 1, iko: 1, grow: 1 } }));
  c.profile.onboarded = T; localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
};
const idOf = (bytes) => { const t = new TextDecoder().decode(bytes); const m = /<dc:identifier id="bookid">urn:uuid:([^<]+)</.exec(t); return m ? m[1] : ""; };
const readBytes = (f) => new Uint8Array(fs.readFileSync(f));

for (const [width, height, touch] of [[1280, 860, false], [390, 700, true]]) {
  const tag = String(width);
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, timezoneId: "America/Toronto", acceptDownloads: true });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = [];
  p.on("pageerror", (e) => errs.push("pageerror " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await p.route("**/api/ikolearn/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"off"}' }));
  try {
    await p.goto(BASE + "/ikolearn"); await p.evaluate(SEED, { now: Date.now() });
    await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForTimeout(900);
    await p.click("#settings-btn");
    const sec = async () => p.evaluate(() => { const m = document.querySelector("#settings-menu"); const hs = [...m.querySelectorAll(".hc-ph")].map((e) => e.textContent); const i = hs.indexOf("Read on your e-reader"); const ph = [...m.querySelectorAll(".hc-ph")][i]; return { heads: hs, note: ph && ph.nextElementSibling ? ph.nextElementSibling.textContent : "", btns: [...m.querySelectorAll("button")].map((b) => b.textContent), hint: m.textContent.includes("open IkoLearn there and tap Download") }; });
    let s = await sec();
    ok(s.heads.includes("Read on your e-reader"), tag + " section present", s.heads.join("|"));
    ok(s.heads.indexOf("Read on your e-reader") === s.heads.indexOf("Your file") + 1 && s.heads.includes("About"), tag + " section sits after Your file, before About");
    ok(s.btns.includes("Download EPUB"), tag + " Download EPUB button", s.btns.join("|"));
    ok(["Lesson level", "Theme", "Font", "Size", "Sounds", "Iko"].every((h) => s.heads.includes(h)), tag + " other Settings groups untouched");
    ok(/^9 lessons ready for your first EPUB\./.test(s.note), tag + " first-export note", s.note);
    /* download: time from the click to the saved file */
    const t0 = Date.now();
    const [dl] = await Promise.all([p.waitForEvent("download"), p.click("text=Download EPUB")]);
    const ms = Date.now() - t0;
    ok(dl.suggestedFilename() === "ikolearn.epub", tag + " file name", dl.suggestedFilename());
    const f1 = path.join(OUT || "/tmp", "ikolearn-" + tag + ".epub"); await dl.saveAs(f1);
    const b1 = readBytes(f1), dv = new DataView(b1.buffer);
    ok(dv.getUint32(0, true) === 0x04034b50 && dv.getUint16(8, true) === 0, tag + " zip starts with a stored entry");
    ok(new TextDecoder().decode(b1.slice(30, 38)) === "mimetype" && new TextDecoder().decode(b1.slice(38, 58)) === "application/epub+zip", tag + " mimetype first, uncompressed, exact");
    ok(dv.getUint16(28, true) === 0, tag + " mimetype has no extra field");
    console.log(tag + ": click to download " + ms + " ms, " + b1.length + " bytes");
    await p.waitForTimeout(300);
    s = await sec();
    ok(/^0 new lessons since your last EPUB \(9 in all\)\./.test(s.note), tag + " note after export", s.note);
    const status = await p.evaluate(() => document.querySelector("#settings-menu .ct-status:last-of-type, #settings-menu p.ct-status") && [...document.querySelectorAll("#settings-menu .ct-status")].map((e) => e.textContent).join("|"));
    ok(/Saved ikolearn\.epub: 9 lessons/.test(status || ""), tag + " status line", status);
    /* second export: same book id, new modified */
    const [dl2] = await Promise.all([p.waitForEvent("download"), p.click("text=Download EPUB")]);
    const f2 = path.join(OUT || "/tmp", "ikolearn-" + tag + "-2.epub"); await dl2.saveAs(f2);
    ok(idOf(readBytes(f1)) && idOf(readBytes(f1)) === idOf(readBytes(f2)), tag + " same dc:identifier on re-export", idOf(readBytes(f1)) + " / " + idOf(readBytes(f2)));
    ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(idOf(readBytes(f1))), tag + " identifier is a v4 UUID");
    /* a lesson made after the export counts as new */
    await p.evaluate(() => { const L = JSON.parse(localStorage.getItem("ikolearn.v1.lessons")), C = window.IkoCloud, c = C.deserialize(localStorage.getItem("ikolearn.v1.cloud")); const id = c.order.filter((x) => c.nodes[x].parent).find((x) => !L[x]); L[id] = Object.assign({}, Object.values(L)[0], { at: Date.now() }); localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(L)); });
    await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForTimeout(700); await p.click("#settings-btn");
    s = await sec();
    ok(/^1 new lesson since your last EPUB \(10 in all\)\./.test(s.note), tag + " a new lesson is counted", s.note);
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem("ikolearn.epub.v1")));
    ok(stored && stored.learners.maya && stored.learners.maya.ids.length === 9, tag + " new key holds id + exported lesson ids");
    ok(await p.evaluate(() => !!document.querySelector("#settings-menu .age-opts, #settings-menu .font-opts")), tag + " pills still there");
    ok(errs.length === 0, tag + " no console errors", errs.join(" | "));
  } catch (e) { fails.push(tag + " threw: " + e.message.split("\n")[0]); }
  await ctx.close();
}
await browser.close(); server.close();
console.log("ikolearn epub e2e: " + pass + " checks passed" + (fails.length ? ", " + fails.length + " FAILED:\n  " + fails.join("\n  ") : ""));
process.exit(fails.length ? 1 : 0);
