// E2E tests for IkoLearn active learning: Guess First, Explain It Back, Curiosity Trails, Cards That Come Back.
// Run: IKOLEARN_PW=<dir> node scripts/ikolearn-active-e2e.mjs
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

let pass = 0;
const fails = [];
const ok = (c, name, d = "") => (c ? (pass += 1) : fails.push(name + (d ? " -> " + d : "")));

const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
const consoleErrors = [];

const ndjson = (text) => JSON.stringify({ t: "start" }) + "\n" + JSON.stringify({ t: "delta", text }) + "\n" + JSON.stringify({ t: "done" }) + "\n";

const SEED_LESSONS = (now) => {
  const C = window.IkoCloud;
  const c = C.create("Maya", now - 5 * 864e5);
  C.applyCreate(c, {
    items: [{
      node: { name: "Physics", chain: [] },
      card: { title: "Physics", blurb: "How things move." },
      children: [
        { name: "Gravity", order: 1, score: 0.8, role: "core", blurb: "Mass attracts mass." },
        { name: "Friction", order: 2, score: 0.7, role: "core", blurb: "Surfaces resist sliding." }
      ]
    }]
  }, { t: now - 5 * 864e5 });
  c.profile.onboarded = true;
  const gId = c.order.find((id) => c.nodes[id].label === "Gravity");
  const fId = c.order.find((id) => c.nodes[id].label === "Friction");
  c.nodes[gId].ghost = false; c.nodes[gId].opened = true;
  c.nodes[fId].ghost = false; c.nodes[fId].opened = true;
  const qsG = [
    { q: "What pulls an apple toward Earth?", options: ["Gravity", "Magnetism", "Wind", "Light"], answer: 0 },
    { q: "What attracts what in gravity?", options: ["Every mass pulls every mass", "Only magnets pull", "Only air pulls", "Nothing pulls"], answer: 0 }
  ];
  const qsF = [
    { q: "What slows a sliding box?", options: ["Friction", "Color", "Echo", "Light"], answer: 0 },
    { q: "Where does friction happen?", options: ["Between rubbing surfaces", "In empty vacuum", "Only in water", "Only at night"], answer: 0 }
  ];
  const lessons = {};
  lessons[gId] = { text: "INTRO: Drop a ball and it falls.\nEXPLAIN: Every mass pulls on every other mass.\nEXAMPLE: Earth pulls an apple downward.\nCHECK: What pulls an apple?\nNEXT: Orbits.", key: "Mass attracts mass across space.", qs: qsG, cur: qsG, ans: [], at: now - 3600e3 };
  lessons[fId] = { text: "INTRO: Bikes slow down when you brake.\nEXPLAIN: Rubbing surfaces resist motion.\nEXAMPLE: Brake pads grip a wheel.\nCHECK: What slows a bike?\nNEXT: Drag.", key: "Rubbing surfaces resist motion.", qs: qsF, cur: qsF, ans: [], at: now - 3600e3 };
  localStorage.setItem("ikolearn.v1.name", "Maya");
  localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(lessons));
  localStorage.setItem("ikolearn.v1.thread", JSON.stringify([{ role: "model", text: "Hi Maya." }]));
  return { gId, fId };
};

async function openFreshPage(vp) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  await page.route("**/api/ikolearn/chat", async (route) => {
    const body = route.request().postDataJSON() || {};
    if (body.mode === "guess") {
      return route.fulfill({ status: 200, contentType: "application/x-ndjson", body: ndjson("You got the pull toward Earth right; what was missing is that every mass pulls on every other mass.") });
    }
    if (body.mode === "explain") {
      return route.fulfill({ status: 200, contentType: "application/x-ndjson", body: ndjson("You nailed that mass pulls mass. One gap: mention that the pull works across distance, even without touching.") });
    }
    return route.fulfill({ status: 200, contentType: "application/x-ndjson", body: ndjson("Sounds good.") });
  });
  await page.route("**/api/ikolearn/**", async (route) => {
    if (route.request().url().includes("/api/ikolearn/chat")) return route.fallback();
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  return { ctx, page };
}

async function answerQuiz(page) {
  if (await page.locator("#l-quiz .qf").count()) {
    for (let step = 0; step < 12; step++) {
      if (!(await page.locator("#l-quiz .qf").isVisible().catch(() => false))) break;
      const radio = page.locator('#l-quiz .qf input[type="radio"][value="0"]').first();
      if (await radio.isEnabled().catch(() => false)) {
        await radio.click();
        await page.locator("#l-quiz .qf .tf-acts .btn").click();
      }
      if (await page.locator("#l-quiz .qf .tf-acts .btn").isVisible().catch(() => false)) {
        await page.locator("#l-quiz .qf .tf-acts .btn").click();
      }
    }
    return;
  }
  const radios = page.locator('#l-quiz input[type="radio"][value="0"]');
  const rc = await radios.count();
  for (let i = 0; i < rc; i++) await radios.nth(i).click();
}

try {
  // === 1. Skip-everything flow: skipping Guess First, Explain It Back, Curiosity Trails still earns card ===
  {
    const { ctx, page } = await openFreshPage({ width: 1280, height: 800 });
    await page.goto(BASE + "/ikolearn/");
    const ids = await page.evaluate(SEED_LESSONS, Date.now());
    await page.reload();
    await page.waitForSelector("#cloud-canvas");
    // Open Friction lesson via topic list or host
    await page.evaluate((id) => window.IkoMasteryHost.open(id), ids.fId);
    await page.waitForSelector("#guess-box");
    await page.keyboard.press("Escape");
    ok(await page.locator("#guess-box").isVisible(), "skip flow: Guess First prompt visible before explanation");
    await page.click("#guess-box .act-skip");
    ok((await page.locator("#guess-box").count()) === 0, "skip flow: 'No idea yet' dismisses Guess First cleanly");
    const savedSkip = await page.evaluate((id) => JSON.parse(localStorage.getItem("ikolearn.v1.lessons"))[id], ids.fId);
    ok(savedSkip.guessSkipped === true && !savedSkip.guess, "skip flow: guessSkipped persisted in localStorage");

    // Continue to Check yourself
    await page.click("#l-cont");
    await page.waitForSelector("#explain-box");
    ok(await page.locator("#explain-box").isVisible(), "skip flow: Explain It Back optional prompt visible at Check yourself");
    await page.click("#explain-box .act-skip");
    ok((await page.locator("#explain-box").count()) === 0, "skip flow: 'Skip' dismisses Explain It Back without blocking quiz");

    // Answer MCQ correctly -> earn card
    await answerQuiz(page);
    await page.waitForSelector("#l-conf:not([hidden])");
    const confText = await page.locator("#l-conf").textContent();
    ok(/Card earned|Passed/.test(confText || ""), "skip flow: lesson finishes and earns card after skipping all prompts");

    // Curiosity Trails appears at lesson end -> skip it -> 0 new nodes added
    await page.waitForSelector("#trail-box");
    const beforeCount = await page.evaluate(() => window.IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")).order.length);
    await page.click("#trail-box .act-skip");
    const afterCount = await page.evaluate(() => window.IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")).order.length);
    ok(afterCount === beforeCount, "skip flow: skipping Curiosity Trails adds nothing to the cloud");
    await ctx.close();
  }

  // === 2. Full active flow: Guess First + Explain It Back + Curiosity Trails + EPUB export ===
  {
    const { ctx, page } = await openFreshPage({ width: 1280, height: 800 });
    await page.goto(BASE + "/ikolearn/");
    const ids = await page.evaluate(SEED_LESSONS, Date.now());
    await page.reload();
    await page.waitForSelector("#cloud-canvas");
    await page.evaluate((id) => window.IkoMasteryHost.open(id), ids.gId);
    await page.waitForSelector("#guess-box input");

    // Submit Guess First
    await page.fill("#guess-box input", "Earth pulls things down like a magnet");
    await page.click('#guess-box button[type="submit"]');
    await page.waitForFunction(() => {
      const r = document.querySelector("#guess-box .act-reply");
      return r && /pull toward Earth right/.test(r.textContent || "");
    });
    const lesAfterGuess = await page.evaluate((id) => JSON.parse(localStorage.getItem("ikolearn.v1.lessons"))[id], ids.gId);
    ok(lesAfterGuess.guess === "Earth pulls things down like a magnet" && /pull toward Earth right/.test(lesAfterGuess.guessReply || ""), "active flow: Guess First saved with the right lesson");

    // Check yourself + Explain It Back
    await page.click("#l-cont");
    await page.waitForSelector("#explain-box textarea");
    await page.fill("#explain-box textarea", "Mass pulls on other mass so things fall toward Earth.");
    await page.click('#explain-box button[type="submit"]');
    await page.waitForFunction(() => {
      const r = document.querySelector("#explain-box .act-reply");
      return r && /One gap/.test(r.textContent || "");
    });
    const lesAfterExplain = await page.evaluate((id) => JSON.parse(localStorage.getItem("ikolearn.v1.lessons"))[id], ids.gId);
    ok(lesAfterExplain.explain === "Mass pulls on other mass so things fall toward Earth." && /One gap/.test(lesAfterExplain.explainReply || ""), "active flow: Explain It Back saved with the right lesson");

    // Answer quiz -> earn card -> Curiosity Trails
    await answerQuiz(page);
    await page.waitForSelector("#trail-box input");
    await page.fill("#trail-box input", "why do stars twinkle at night?");
    await page.click('#trail-box button[type="submit"]');
    await page.waitForFunction(() => /Why Do Stars Twinkle at Night/.test(document.querySelector("#trail-box .act-trail-msg")?.textContent || ""));
    const trailCheck = await page.evaluate((pid) => {
      const c = window.IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud"));
      const hit = c.order.map((id) => c.nodes[id]).find((n) => n.label === "Why Do Stars Twinkle at Night");
      return { found: Boolean(hit), parentMatch: hit ? hit.parent === pid : false, ghost: hit ? hit.ghost === true : false };
    }, ids.gId);
    ok(trailCheck.found && trailCheck.parentMatch && trailCheck.ghost, "active flow: Curiosity Trail creates Title Case ghost node linked to lesson", JSON.stringify(trailCheck));

    // EPUB export includes "Your first guess" beside Key idea, and save to /tmp for epubcheck 5.4.0
    const epubB64 = await page.evaluate(() => {
      const cloud = window.IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud"));
      const lessons = JSON.parse(localStorage.getItem("ikolearn.v1.lessons") || "{}");
      const book = window.IkoEpub.fromState({ name: "Maya", cloud, lessons }, { now: Date.now() });
      let s = ""; for (let i = 0; i < book.bytes.length; i++) s += String.fromCharCode(book.bytes[i]);
      return btoa(s);
    });
    const epubBuf = Buffer.from(epubB64, "base64");
    const epubText = epubBuf.toString("utf8");
    ok(epubText.includes("Your first guess") && epubText.includes("Earth pulls things down like a magnet") && epubText.includes("Key idea"), "active flow: EPUB export contains 'Your first guess' beside Key idea");
    fs.writeFileSync("/tmp/active-learning-test.epub", epubBuf);
    await ctx.close();
  }

  // === 3. Cards That Come Back: 5 overdue cards -> max 3/session, interval advances, cloud dims overdue, profile isolation ===
  {
    const { ctx, page } = await openFreshPage({ width: 1280, height: 800 });
    await page.goto(BASE + "/ikolearn/");
    const seeded = await page.evaluate((now) => {
      const C = window.IkoCloud, DAY = 864e5;
      const c = C.create("Maya", now - 14 * DAY);
      C.applyCreate(c, {
        items: [{
          node: { name: "Space", chain: [] },
          card: { title: "Space", blurb: "The cosmos." },
          children: [
            { name: "Stars", order: 1, score: 0.8 },
            { name: "Planets", order: 2, score: 0.8 },
            { name: "Moons", order: 3, score: 0.8 },
            { name: "Comets", order: 4, score: 0.8 },
            { name: "Nebulae", order: 5, score: 0.8 }
          ]
        }]
      }, { t: now - 14 * DAY });
      c.profile.onboarded = true;
      const kids = c.order.filter((id) => c.nodes[id].parent);
      const lessons = {};
      kids.forEach((id, i) => {
        const n = c.nodes[id];
        n.ghost = false; n.opened = true; n.correct = 2; n.mastery = 0.85; n.inked = true;
        C.joinDeck(c, now - (10 - i) * DAY);
        lessons[id] = { text: "INTRO: Space.\nEXPLAIN: Cosmos.\nEXAMPLE: Sun.\nCHECK: Q?\nNEXT: More.", qs: [{ q: "Recall " + n.label + "?", options: ["Correct " + n.label, "Wrong A", "Wrong B", "Wrong C"], answer: 0 }], at: now - 10 * DAY };
      });
      localStorage.setItem("ikolearn.v1.name", "Maya");
      localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
      localStorage.setItem("ikolearn.v1.lessons", JSON.stringify(lessons));
      localStorage.setItem("ikolearn.v1.thread", JSON.stringify([{ role: "model", text: "Hi Maya." }]));
      return kids;
    }, Date.now());

    await page.reload();
    await page.waitForSelector("#recall-box");
    const head1 = await page.locator("#recall-box .act-kicker").textContent();
    ok(/1 of 3/.test(head1 || ""), "recall: 5 overdue cards capped at 3 per session", head1 || "");
    const overdueBefore = await page.locator("#cloud-canvas").getAttribute("data-overdue");
    ok(Number(overdueBefore) === 5, "recall: cloud marks all 5 overdue topics for dimming", String(overdueBefore));
    const recallText = await page.locator("#recall-box").textContent();
    ok(!/streak|penalty|guilt/i.test(recallText || ""), "recall: no streaks or penalties in copy");

    // Answer 1st card correctly -> advances to 7 days, overdue count drops to 4
    await page.click("#recall-box .act-opt-btn:first-child");
    await page.waitForSelector("#recall-box .act-recall-next");
    const fb1 = await page.locator("#recall-box .act-recall-fb").textContent();
    ok(/a week/.test(fb1 || ""), "recall: answering correctly pushes next return out to a week", fb1 || "");
    await page.waitForFunction(() => document.querySelector("#cloud-canvas")?.getAttribute("data-overdue") === "4");
    const overdueAfter = await page.locator("#cloud-canvas").getAttribute("data-overdue");
    ok(Number(overdueAfter) === 4, "recall: answered topic immediately brightens (overdue count drops 5 -> 4)", String(overdueAfter));
    const stage1 = await page.evaluate((id) => window.IkoCloud.deckEntry(window.IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")), id).rc.stage, seeded[0]);
    ok(stage1 === 1, "recall: persisted stage incremented to 1");

    // Advance to 2 of 3, then skip cleanly
    await page.click("#recall-box .act-recall-next");
    const head2 = await page.locator("#recall-box .act-kicker").textContent();
    ok(/2 of 3/.test(head2 || ""), "recall: advances cleanly to card 2 of 3", head2 || "");
    await page.click("#recall-box .act-skip");
    ok((await page.locator("#recall-box").count()) === 0, "recall: Skip for now dismisses without blocking cloud");

    // Per-profile isolation via IkoProfiles
    const iso = await page.evaluate(() => {
      const PR = window.IkoProfiles;
      const ix0 = PR.begin(localStorage, "guide", "Maya");
      const mayaId = ix0.active;
      const sam = PR.add(localStorage, "Sam");
      const samHasLes = localStorage.getItem("ikolearn.v1.lessons") !== null;
      PR.switchTo(localStorage, mayaId);
      const mayaHasLes = localStorage.getItem("ikolearn.v1.lessons") !== null;
      return { samId: sam && sam.id, samHasLes, mayaHasLes };
    });
    ok(Boolean(iso.samId) && !iso.samHasLes && iso.mayaHasLes, "isolation: switching profiles keeps recall & lessons strictly private", JSON.stringify(iso));
    await ctx.close();
  }

  // === 4. Responsive & Theme check: Desktop (1280x800) & Mobile (390x844) across light, dark, ikosagon ===
  for (const vp of [{ width: 1280, height: 800, name: "desktop" }, { width: 390, height: 844, name: "mobile" }]) {
    const { ctx, page } = await openFreshPage(vp);
    await page.goto(BASE + "/ikolearn/");
    const ids = await page.evaluate(SEED_LESSONS, Date.now());
    await page.reload();
    await page.evaluate((id) => window.IkoMasteryHost.open(id), ids.gId);
    await page.waitForSelector("#guess-box");
    for (const theme of ["light", "dark", "ikosagon"]) {
      await page.evaluate((th) => document.documentElement.setAttribute("data-theme", th), theme);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      ok(ov, `layout (${vp.name}, ${theme}): 0 horizontal overflow with active-learning prompts`);
    }
    await ctx.close();
  }

  // === 5. UX polish: autofill suppression, desktop Focus Mode top-left Iko goes home, EPUB low in Settings ===
  {
    const { ctx, page } = await openFreshPage({ width: 1280, height: 800 });
    await page.goto(BASE + "/ikolearn/");
    const ids = await page.evaluate(SEED_LESSONS, Date.now());
    await page.reload();
    await page.waitForSelector("#cloud-canvas");
    await page.evaluate((id) => window.IkoMasteryHost.open(id), ids.gId);
    await page.waitForSelector("#guess-box input");
    const attrs = (sel) => page.evaluate((sel) => { const i = document.querySelector(sel), f = i && i.closest("form"); return i ? { type: i.type, ac: i.getAttribute("autocomplete"), name: i.name, lp: i.getAttribute("data-lpignore"), p1: i.getAttribute("data-1p-ignore"), ft: i.getAttribute("data-form-type"), fac: f && f.getAttribute("autocomplete") } : null; }, sel);
    const good = (a, n) => a && a.type === "search" && a.ac === "off" && a.name === n && a.lp === "true" && a.p1 === "true" && a.ft === "other" && a.fac === "off";
    const g = await attrs("#guess-box input");
    ok(good(g, "iko-guess"), "autofill: Guess First input is type=search, autocomplete=off, name=iko-guess, ignore hints", JSON.stringify(g));
    ok(await page.evaluate(() => document.body.classList.contains("fm")), "focus: desktop lesson is in Focus Mode");
    const lab = await page.getAttribute("#iko", "aria-label");
    ok(lab === "Back to your learning cloud", "focus: top-left #iko labelled Back to your learning cloud", String(lab));
    if (!(await page.evaluate(() => document.querySelector("#iko-sheet").hidden))) { await page.click("#fm-tab").catch(() => {}); await page.keyboard.press("Escape"); await page.waitForTimeout(200); }
    await page.evaluate(() => { const s = document.querySelector("#iko-sheet"); if (!s.hidden) document.querySelector("#iko-x").click(); });
    await page.waitForTimeout(200);
    ok(await page.evaluate(() => document.querySelector("#iko-sheet").hidden), "focus: Iko drawer closed before the tab test");
    await page.click("#fm-tab"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !document.querySelector("#iko-sheet").hidden && !document.querySelector("#lesson").hidden), "focus: right-edge #fm-tab opens the Iko drawer");
    await page.click("#iko"); await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ cloud: !document.querySelector("#cloud").hidden, sheet: !document.querySelector("#iko-sheet").hidden, label: document.querySelector("#iko").getAttribute("aria-label") }));
    ok(after.cloud && !after.sheet, "focus: clicking top-left #iko returns to the cloud and does not open #iko-sheet", JSON.stringify(after));
    ok(after.label === "Talk to Iko", "focus: back on the cloud, #iko is Talk to Iko again", String(after.label));
    await page.click("#iko"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !document.querySelector("#iko-sheet").hidden), "cloud: #iko still opens Iko outside Focus Mode");
    await page.keyboard.press("Escape");

    await page.evaluate((id) => window.IkoMasteryHost.open(id), ids.gId);
    await page.waitForSelector("#l-cont", { state: "attached" });
    await page.evaluate(() => { const s = document.querySelector("#iko-sheet"); if (!s.hidden) document.querySelector("#iko-x").click(); });
    await page.click("#guess-box .act-skip").catch(() => {});
    await page.click("#l-cont");
    await page.waitForSelector("#explain-box");
    await page.click("#explain-box .act-skip").catch(() => {});
    await answerQuiz(page);
    await page.waitForSelector("#trail-box input");
    const t = await attrs("#trail-box input");
    ok(good(t, "iko-trail"), "autofill: Curiosity Trails input is type=search, autocomplete=off, name=iko-trail, ignore hints", JSON.stringify(t));

    await page.click("#thumb"); await page.waitForSelector("#cloud:not([hidden])");
    await page.click("#settings-btn"); await page.waitForSelector("#settings-menu:not([hidden])"); await page.waitForTimeout(500);
    const heads = await page.evaluate(() => [...document.querySelectorAll("#settings-menu .hc-ph")].map((x) => x.textContent));
    const ie = heads.indexOf("Read on your e-reader"), ib = heads.indexOf("Book suggestions");
    ok(ie > 0 && ie > heads.indexOf("Your name") && ie > heads.indexOf("Your file") && ie < heads.indexOf("About") && (ib < 0 || (ib > ie && ib < heads.indexOf("About"))), "settings: EPUB section deprioritized below primary settings, before About", heads.join("|"));
    await ctx.close();
  }

  // === 6. Narrow lesson: top-left Iko still opens the chat ===
  {
    const { ctx, page } = await openFreshPage({ width: 390, height: 844 });
    await page.goto(BASE + "/ikolearn/");
    const ids = await page.evaluate(SEED_LESSONS, Date.now());
    await page.reload();
    await page.waitForSelector("#cloud-canvas");
    await page.evaluate((id) => window.IkoMasteryHost.open(id), ids.gId);
    await page.waitForSelector("#guess-box");
    await page.evaluate(() => { const s = document.querySelector("#iko-sheet"); if (!s.hidden) document.querySelector("#iko-x").click(); });
    await page.click("#iko"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !document.querySelector("#iko-sheet").hidden && !document.querySelector("#lesson").hidden), "mobile lesson: top-left #iko still opens the Iko sheet");
    await ctx.close();
  }

  ok(consoleErrors.length === 0, "0 console/page errors across all E2E scenarios", consoleErrors.join(" | "));
} finally {
  await browser.close();
  server.close();
}

if (fails.length) {
  console.error(`ikolearn-active-e2e: ${pass} passed, ${fails.length} FAILED`);
  for (const f of fails) console.error("  x " + f);
  process.exit(1);
}
console.log(`ikolearn-active-e2e: ${pass} passed`);
