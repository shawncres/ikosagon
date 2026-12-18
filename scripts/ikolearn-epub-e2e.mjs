// End-to-end check for Settings > "Read on your e-reader" (Download EPUB), in a real browser, every /api/ikolearn call mocked:
// the section is there, counts "N lessons ready / N new lessons since your last EPUB", Download EPUB saves ikolearn.epub
// straight away (a zip whose first entry is a stored "mimetype"), a second export keeps the same book id, a new lesson is
// counted as new, and other Settings controls are still there. Kindle-friendly: the checkbox (off by default) is remembered
// in its own key, and on it saves ikolearn-kindle.epub with no inline SVG, only small 4-bit palette PNGs, under the same book id. Run at 1280 desktop and 390x700 touch.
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
    const text = ["INTRO: " + (l === "Ocean Life" ? "You, ocean life" : l) + " is easier than it sounds & worth a look.", "EXPLAIN: First, " + l + " has a small core. Think of it as <one> idea you can hold, with a snippet like \x60x = 1\x60 to anchor it.", "STEP 1: Look closely at " + l + ".", "STEP 2: Name what you see.", "EXAMPLE: A worked example of " + l + ".", "\x60\x60\x60python", "print('hi')", "\x60\x60\x60", "CHECK: What is " + l + "?", "ANSWER: A thing worth knowing.", "NEXT: Try the next topic after " + l + "."].join("\n");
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
/* stored zip entries -> { name: bytes } */
const zipEntries = (b) => { const out = {}, dv = new DataView(b.buffer, b.byteOffset, b.byteLength); let o = 0; while (o + 30 <= b.length && dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint32(o + 18, true), nl = dv.getUint16(o + 26, true), xl = dv.getUint16(o + 28, true); const name = new TextDecoder().decode(b.slice(o + 30, o + 30 + nl)); out[name] = b.slice(o + 30 + nl + xl, o + 30 + nl + xl + n); o += 30 + nl + xl + n; } return out; };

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
    await p.click("#settings-btn"); await p.waitForTimeout(250); /* the EPUB section is moved to the top */
    const sec = async () => p.evaluate(() => { const m = document.querySelector("#settings-menu"); const hs = [...m.querySelectorAll(".hc-ph")].map((e) => e.textContent); const i = hs.indexOf("Read on your e-reader"); const ph = [...m.querySelectorAll(".hc-ph")][i]; return { heads: hs, note: ph && ph.nextElementSibling ? ph.nextElementSibling.textContent : "", btns: [...m.querySelectorAll("button")].map((b) => b.textContent), hint: m.textContent.includes("open IkoLearn there and tap Download") }; });
    let s = await sec();
    ok(s.heads.includes("Read on your e-reader"), tag + " section present", s.heads.join("|"));
    ok(s.heads.indexOf("Read on your e-reader") === 0 && s.heads.includes("About"), tag + " EPUB section is first in Settings, before Your name", s.heads.join("|"));
    ok(s.btns.includes("Download EPUB"), tag + " Download EPUB button", s.btns.join("|"));
    ok(["Lesson level", "Theme", "Font", "Size", "Sounds", "Iko"].every((h) => s.heads.includes(h)), tag + " other Settings groups untouched");
    ok(/^9 lessons ready for your first EPUB\./.test(s.note), tag + " first-export note", s.note);
    /* download: time from the click to the saved file */
    const t0 = Date.now();
    await p.fill("#epub-ded", "Noor"); await p.locator("#epub-ded").press("Tab");
    ok(await p.evaluate(() => localStorage.getItem("ikolearn.epub.dedication.v1") === "Noor"), tag + " dedication kept in its own new key");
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
    /* Kindle-friendly: off by default; on, the book is ikolearn-kindle.epub with every picture a PNG (no <svg>), same book id */
    const kc = () => p.evaluate(() => { const c = document.querySelector("#settings-menu #epub-kindle"); const h = c && c.closest("label") ? c.closest("label").nextElementSibling : null; return c ? { checked: c.checked, label: c.closest("label").textContent.trim(), hint: h && !h.hidden ? h.textContent : "" } : null; });
    let k = await kc();
    ok(k && !k.checked && k.label === "Kindle-friendly (images as PNG)", tag + " Kindle-friendly checkbox, off by default", JSON.stringify(k));
    ok(k && k.hint === "", tag + " no Kindle hint while off", JSON.stringify(k));
    if (touch) await p.tap("#epub-kindle"); else await p.check("#epub-kindle");
    k = await kc();
    ok(k && k.checked && k.hint === "For Kindle, send this file via Send to Kindle.", tag + " Kindle hint shown when on", JSON.stringify(k));
    ok(await p.evaluate(() => localStorage.getItem("ikolearn.epub.kindle.v1") === "1"), tag + " Kindle choice kept in its own new key");
    const tk = Date.now();
    const [dlk] = await Promise.all([p.waitForEvent("download"), p.click("text=Download EPUB")]);
    const msk = Date.now() - tk;
    ok(dlk.suggestedFilename() === "ikolearn-kindle.epub", tag + " Kindle file name", dlk.suggestedFilename());
    const fk = path.join(OUT || "/tmp", "ikolearn-kindle-" + tag + ".epub"); await dlk.saveAs(fk);
    const bk = readBytes(fk);
    ok(new TextDecoder().decode(bk.slice(30, 38)) === "mimetype", tag + " Kindle book is a zip with mimetype first");
    const ents = zipEntries(bk);
    const txt = (n) => new TextDecoder().decode(ents[n] || new Uint8Array());
    const docs = Object.keys(ents).filter((n) => /\.xhtml$/.test(n));
    ok(docs.length > 5 && docs.every((n) => !/<svg[\s>]/.test(txt(n))), tag + " Kindle book has no inline SVG", docs.filter((n) => /<svg[\s>]/.test(txt(n))).join("|"));
    const pngs = Object.keys(ents).filter((n) => /\.png$/.test(n));
    ok(["OEBPS/cover.png", "OEBPS/cloud.png", "OEBPS/iko.png", "OEBPS/part-1.png", "OEBPS/node-1.png"].every((n) => pngs.includes(n)), tag + " Kindle pictures are PNGs", pngs.join("|"));
    ok(pngs.every((n) => ents[n].length <= 25 * 1024 && ents[n][24] === 4 && ents[n][25] === 3), tag + " each PNG is 4-bit palette and <= 25 KB", pngs.map((n) => n + ":" + ents[n].length).join("|"));
    ok(pngs.every((n) => txt("OEBPS/content.opf").includes('href="' + n.slice(6) + '"')), tag + " every PNG is in the manifest");
    const refs = docs.flatMap((n) => [...txt(n).matchAll(/<img[^>]* src="([^"]+)"/g)].map((m) => "OEBPS/" + m[1]));
    ok(refs.length > 0 && refs.every((n) => ents[n]), tag + " every <img> points at a file in the book");
    ok(!/display:\s*(flex|grid)/.test(txt("OEBPS/style.css")), tag + " Kindle CSS has no flex or grid");
    ok(idOf(bk) === idOf(readBytes(f1)), tag + " Kindle book keeps the same book id", idOf(bk) + " / " + idOf(readBytes(f1)));
    ok(/Saved ikolearn-kindle\.epub: 10 lessons/.test(await p.evaluate(() => [...document.querySelectorAll("#settings-menu .ct-status")].map((e) => e.textContent).join("|"))), tag + " Kindle status line");
    console.log(tag + ": Kindle click to download " + msk + " ms, " + bk.length + " bytes, " + pngs.length + " PNGs, largest PNG " + Math.max(...pngs.map((n) => ents[n].length)) + " bytes");
    await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForTimeout(700); await p.click("#settings-btn");
    k = await kc();
    ok(k && k.checked, tag + " Kindle choice remembered after reload", JSON.stringify(k));
    if (touch) await p.tap("#epub-kindle"); else await p.uncheck("#epub-kindle");
    const [dln] = await Promise.all([p.waitForEvent("download"), p.click("text=Download EPUB")]);
    ok(dln.suggestedFilename() === "ikolearn.epub", tag + " back to the standard book when off", dln.suggestedFilename());
    ok(await p.evaluate(() => localStorage.getItem("ikolearn.epub.kindle.v1") === null), tag + " key removed when switched off");

    /* polish checks: separators in text, no "You, " opening, CSS stripped reads cleanly, New marks, dedication, glossary, Your checks */
    const plain = (x) => x.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#?\w+;/g, " ");
    const books = { normal: zipEntries(readBytes(f1)), kindle: zipEntries(readBytes(fk)) };
    for (const [mode, z] of Object.entries(books)) {
      const dec = (n) => new TextDecoder().decode(z[n]);
      const names = Object.keys(z).filter((n) => /^OEBPS\/l\d+\.xhtml$/.test(n));
      const labs = names.map((n) => /<p class="lab">([\s\S]*?)<\/p>/.exec(dec(n))[1]);
      ok(labs.every((l) => !/<\/span><span/.test(l) && /<\/span> \u00B7 <span/.test(l)), tag + " " + mode + ": header pills are separated by ' \u00B7 ' text", labs[0]);
      ok(names.every((n) => !/You,\s+[a-z]/.test(plain(dec(n)))), tag + " " + mode + ": no lesson opens with 'You, '");
      const you = names.map((n) => dec(n)).find((x) => /worth a look/.test(x) && /<h1>Ocean Life<\/h1>/.test(x));
      ok(you && /<p>Ocean Life is easier/.test(you) || names.some((n) => /<p>Ocean life is easier than it sounds/.test(dec(n))), tag + " " + mode + ": a saved 'You, ocean life is...' opening is cleaned to 'Ocean Life is...'");
      const svgs = names.map((n) => dec(n)).filter((x) => /<svg/.test(x) && /<text/.test(x));
      ok(mode === "kindle" || svgs.every((x) => /<\/text>\u00B7<text/.test(x)), tag + " " + mode + ": close-up labels carry ' \u00B7 ' separators in the markup");
      ok(names.every((n) => /Nearby in your cloud: [^<]+ \u00B7 /.test(dec(n)) || /Nearby in your cloud: [^<]+<\/p>/.test(dec(n))), tag + " " + mode + ": a Nearby line under the picture");
      ok(names.every((n) => { const h = /<h1>([^<]*)<\/h1>/.exec(dec(n))[1]; const nb = /Nearby in your cloud: ([^<]*)</.exec(dec(n)); return !nb || !nb[1].split(" \u00B7 ").includes(h); }), tag + " " + mode + ": the Nearby line does not repeat the lesson title");
      // CSS stripped: text content reads with separators, headings are semantic
      const stripped = names.map((n) => plain(dec(n).replace(/<link[^>]*>/, "")));
      ok(stripped.every((t) => !/[a-z]Level \d/.test(t) && /\u00B7 Level \d/.test(t)), tag + " " + mode + ": with CSS stripped the header still reads separated");
      ok(names.every((n) => /<h1>/.test(dec(n)) && /<h2>/.test(dec(n))), tag + " " + mode + ": semantic headings");
      const toc = dec("OEBPS/contents.xhtml");
      ok(/Part 1 \u00B7 [^<]* \u00B7 \d+ lessons? \u00B7 ~\d+ min/.test(toc) && /<\/a> \u00B7 Level \d \u00B7 ~\d+ min/.test(toc), tag + " " + mode + ": contents shows reading time per lesson and per part");
      ok(z["OEBPS/glossary.xhtml"] && /<dl>/.test(dec("OEBPS/glossary.xhtml")), tag + " " + mode + ": glossary page");
      ok(Object.keys(z).some((n) => /^OEBPS\/q\d+\.xhtml$/.test(n)) && /Answer these in IkoLearn to earn your cards\./.test(dec(Object.keys(z).find((n) => /^OEBPS\/q\d+\.xhtml$/.test(n)))) && !/https?:\/\/(?!www\.w3\.org|www\.idpf)/.test(dec(Object.keys(z).find((n) => /^OEBPS\/q\d+\.xhtml$/.test(n)))), tag + " " + mode + ": Your checks page, no URL");
    }
    ok(/Made for Noor/.test(new TextDecoder().decode(books.normal["OEBPS/intro.xhtml"])), tag + " dedication shown on the welcome page");
    ok(/1 new lesson since your last book\./.test(new TextDecoder().decode(books.kindle["OEBPS/contents.xhtml"])) && (new TextDecoder().decode(books.kindle["OEBPS/contents.xhtml"]).match(/<b>New<\/b>/g) || []).length === 1 && !/New/.test(new TextDecoder().decode(books.normal["OEBPS/contents.xhtml"])), tag + " the lesson added since the last export is marked New, and the contents says 1 new lesson");
    /* new topics gravitate to the front: the part with the lesson added since the last export leads the book, lessons inside a part keep
       prerequisite order, and Contents opens with a "New since your last book" jump list linking each new chapter */
    {
      const parts = (z) => { const t = new TextDecoder().decode(z["OEBPS/contents.xhtml"]); return [...t.matchAll(/<p class="ph">Part \d+ \u00B7 ([^<]*?) \u00B7 \d+ lessons?/g)].map((m) => m[1]); };
      const first = parts(books.normal), later = parts(books.kindle);
      ok(first.join("|") === "Nature|Art|Music", tag + " first book keeps the original part order", first.join("|"));
      ok(later[0] === "Music" && later.slice().sort().join("|") === first.slice().sort().join("|"), tag + " the part with the new lesson moves to the front, same parts", later.join("|"));
      const kt = new TextDecoder().decode(books.kindle["OEBPS/contents.xhtml"]);
      const music = kt.slice(kt.indexOf("Part 1 \u00B7 Music"), kt.indexOf("Part 2"));
      const order = [...music.matchAll(/<a href="l\d+\.xhtml">([^<]*)<\/a>/g)].map((m) => m[1]);
      ok(order.join("|") === "Rhythm|Beats|Tempo", tag + " inside the moved part, basics still come first", order.join("|"));
      const jump = /since your last book\.<\/p><p class="ph">New since your last book<\/p><ol>([\s\S]*?)<\/ol>/.exec(kt);
      const items = jump ? [...jump[1].matchAll(/<li><span class="n">(\d+)<\/span> <a href="(l\d+\.xhtml)">([^<]*)<\/a> \u00B7 ([^<]*)<\/li>/g)] : [];
      ok(jump && items.length === 1 && items[0][3] === "Tempo" && items[0][4] === "Music" && items[0][2] === "l" + Number(items[0][1]) + ".xhtml", tag + " jump list sits right under the banner: number, title, part", jump ? jump[1] : "missing");
      ok(items.length === 1 && /<h1>Tempo<\/h1>/.test(new TextDecoder().decode(books.kindle["OEBPS/" + items[0][2]] || new Uint8Array())), tag + " jump link points at the new chapter file");
      ok(!/New since your last book/.test(new TextDecoder().decode(books.normal["OEBPS/contents.xhtml"])), tag + " no jump list on the first book");
      const rl = await p.evaluate(() => { const a = document.querySelector("#settings-menu a.epub-reader"); return a ? a.getAttribute("href") + " " + a.textContent + " " + (a.previousElementSibling && a.previousElementSibling.textContent) : null; });
      ok(rl === "/ikolearn/reader See how it reads Download EPUB", tag + " Settings: See how it reads links to /ikolearn/reader next to Download EPUB", String(rl));
    }
    ok(errs.length === 0, tag + " no console errors", errs.join(" | "));
  } catch (e) { fails.push(tag + " threw: " + e.message.split("\n")[0]); }
  await ctx.close();
}

    /* the book widget in the header: cloud view and inside a lesson, desktop and phone (390x844 touch) */
    for (const [vw, vh, vt] of [[1280, 860, false], [390, 844, true]]) {
      const wt = "widget " + vw;
      const wc = await browser.newContext({ viewport: { width: vw, height: vh }, hasTouch: vt, isMobile: vt, timezoneId: "America/Toronto", acceptDownloads: true });
      const q = await wc.newPage(); q.setDefaultTimeout(8000);
      const werr = [];
      q.on("pageerror", (e) => werr.push("pageerror " + e.message));
      q.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) werr.push(m.text()); });
      await q.route("**/api/ikolearn/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"off"}' }));
      const tap = (sel) => (vt ? q.tap(sel) : q.click(sel));
      const vis = () => q.evaluate(() => { const b = [...document.querySelectorAll(".epub-book")].filter((x) => x.getClientRects().length); if (b.length !== 1) return { n: b.length }; const e = b[0], r = e.getBoundingClientRect(), nx = e.nextElementSibling, pv = e.previousElementSibling; const near = [nx, pv].some((x) => x && (x.classList.contains("minideck") || x.id === "thumb")); return { n: 1, host: e.parentNode.className, near, badge: (e.querySelector(".epub-n") || {}).textContent || "", w: r.width, h: r.height, sw: document.documentElement.scrollWidth, iw: innerWidth, label: e.getAttribute("aria-label") }; });
      const sel = () => q.evaluate(() => { const b = [...document.querySelectorAll(".epub-book")].filter((x) => x.getClientRects().length)[0]; return b && b.parentNode.classList.contains("top-r") ? ".top-r > .epub-book" : ".bar-r > .epub-book"; });
      try {
        await q.goto(BASE + "/ikolearn"); await q.evaluate(SEED, { now: Date.now() });
        await q.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await q.waitForTimeout(900);
        let v = await vis();
        ok(v.n === 1 && v.host === "top-r" && v.near, wt + " cloud view: one book widget, next to the deck widget", JSON.stringify(v));
        ok(v.badge === "9", wt + " cloud view: badge shows the 9 eligible lessons", JSON.stringify(v));
        ok(v.sw <= v.iw, wt + " cloud view: no horizontal overflow", v.sw + "/" + v.iw);
        ok(!vt || (v.w >= 36 && v.h >= 44), wt + " touch target", v.w + "x" + v.h);
        await tap(await sel()); await q.waitForTimeout(250);
        let sh = await q.evaluate(() => { const s = document.querySelector(".epub-sheet"); if (!s) return null; const r = s.getBoundingClientRect(); return { text: s.textContent, btns: [...s.querySelectorAll("button, a")].map((b) => b.textContent), href: (s.querySelector("a.epub-reader") || {}).href, x: r.left, right: r.right, bottom: r.bottom, iw: innerWidth, ih: innerHeight, expanded: [...document.querySelectorAll(".epub-book")].some((b) => b.getAttribute("aria-expanded") === "true") }; });
        ok(sh && /9 lessons ready for your first EPUB\./.test(sh.text) && sh.btns.includes("Download EPUB") && sh.href && sh.href.endsWith("/ikolearn/reader") && sh.expanded, wt + " tapping the book opens the quick EPUB sheet", JSON.stringify(sh));
        ok(sh && sh.x >= 0 && sh.right <= sh.iw && sh.bottom <= sh.ih, wt + " sheet stays inside the viewport", JSON.stringify(sh));
        await q.keyboard.press("Escape"); await q.waitForTimeout(150);
        ok(await q.evaluate(() => !document.querySelector(".epub-sheet")), wt + " Escape closes the sheet");
        await tap(await sel()); await q.waitForTimeout(200);
        await q.fill(".epub-sheet .epub-d", "Noor"); await q.locator(".epub-sheet .epub-d").press("Tab");
        ok(await q.evaluate(() => localStorage.getItem("ikolearn.epub.dedication.v1") === "Noor"), wt + " sheet dedication saved in the same key as Settings");
        if (vt) await q.tap(".epub-sheet .epub-k"); else await q.check(".epub-sheet .epub-k");
        ok(await q.evaluate(() => localStorage.getItem("ikolearn.epub.kindle.v1") === "1"), wt + " sheet Kindle toggle saved in the same key as Settings");
        let [wd] = await Promise.all([q.waitForEvent("download"), tap(".epub-sheet button.primary")]);
        ok(wd.suggestedFilename() === "ikolearn-kindle.epub", wt + " sheet Download EPUB (Kindle on) saves the Kindle book", wd.suggestedFilename());
        const wf = path.join(OUT || "/tmp", "ikolearn-widget-" + vw + ".epub"); await wd.saveAs(wf);
        ok(/Made for Noor/.test(new TextDecoder().decode(zipEntries(readBytes(wf))["OEBPS/intro.xhtml"] || new Uint8Array())), wt + " sheet dedication is in the book");
        await q.waitForTimeout(300);
        ok(/Saved ikolearn-kindle\.epub: 9 lessons/.test(await q.evaluate(() => (document.querySelector(".epub-sheet .ct-status") || {}).textContent || "")), wt + " sheet status line", await q.evaluate(() => (document.querySelector(".epub-sheet .ct-status") || {}).textContent));
        if (vt) await q.tap(".epub-sheet .epub-k"); else await q.uncheck(".epub-sheet .epub-k");
        [wd] = await Promise.all([q.waitForEvent("download"), tap(".epub-sheet button.primary")]);
        ok(wd.suggestedFilename() === "ikolearn.epub", wt + " sheet Download EPUB (Kindle off) saves ikolearn.epub", wd.suggestedFilename());
        await q.mouse.click(5, vh - 5); await q.waitForTimeout(150);
        ok(await q.evaluate(() => !document.querySelector(".epub-sheet")), wt + " outside click closes the sheet");
        /* Settings: EPUB first, the sheet's choices carried over, the other panels still render */
        await q.click("#settings-btn"); await q.waitForTimeout(600);
        const ss = await q.evaluate(() => { const m = document.querySelector("#settings-menu"); return { heads: [...m.querySelectorAll(".hc-ph")].map((e) => e.textContent), ded: (m.querySelector("#epub-ded") || {}).value, books: !!m.querySelector(".bk-toggle"), amb: !!m.querySelector(".amb-panel"), byok: !!m.querySelector(".byok-panel") }; });
        ok(ss.heads[0] === "Read on your e-reader", wt + " Settings: EPUB section is first", ss.heads.join("|"));
        ok(ss.ded === "Noor", wt + " Settings: dedication from the sheet is shown", ss.ded);
        ok(ss.books && ss.amb && ss.byok, wt + " Settings: Book suggestions, Background sound and AI Provider still render", JSON.stringify(ss));
        await q.keyboard.press("Escape");
        /* inside a lesson */
        await q.click("#topic-jump"); await q.waitForTimeout(500);
        await q.locator(".topic-jump-item", { hasText: "Whales" }).first().click(); await q.waitForTimeout(700);
        const pb = q.locator("#panel:not([hidden]) button", { hasText: /lesson/i }).first(); if (await pb.count()) await pb.click();
        await q.waitForTimeout(900);
        ok(await q.evaluate(() => !document.querySelector("#lesson").hidden), wt + " lesson opened");
        v = await vis();
        ok(v.n === 1 && v.host === "bar-r" && v.near && v.badge === "9", wt + " lesson view: book widget next to the cloud and deck widgets, badge 9", JSON.stringify(v));
        ok(v.sw <= v.iw, wt + " lesson view: no horizontal overflow", v.sw + "/" + v.iw);
        await tap(await sel()); await q.waitForTimeout(250);
        [wd] = await Promise.all([q.waitForEvent("download"), tap(".epub-sheet button.primary")]);
        ok(wd.suggestedFilename() === "ikolearn.epub", wt + " lesson view: Download EPUB from the sheet works", wd.suggestedFilename());
        await q.keyboard.press("Escape");
        /* a lesson added: the badge follows */
        await q.evaluate(() => { const L = JSON.parse(localStorage.getItem("ikolearn.v1.lessons")), c = window.IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")); const id = c.order.filter((x) => c.nodes[x].parent).find((x) => !L[x]); L[id] = Object.assign({}, Object.values(L)[0], { at: Date.now() }); localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(L)); document.body.appendChild(document.createComment("saved")); });
        await q.waitForTimeout(400);
        v = await vis();
        ok(v.badge === "10", wt + " badge updates to 10 after a lesson is added", JSON.stringify(v));
        ok(werr.length === 0, wt + " no console errors", werr.join(" | "));
      } catch (e) { fails.push(wt + " threw: " + e.message.split("\n")[0]); }
      await wc.close();
    }
await browser.close(); server.close();
console.log("ikolearn epub e2e: " + pass + " checks passed" + (fails.length ? ", " + fails.length + " FAILED:\n  " + fails.join("\n  ") : ""));
process.exit(fails.length ? 1 : 0);
