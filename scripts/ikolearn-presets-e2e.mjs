// Preset themes (Forest Dusk, Ocean Deep, Ember Glow, Aurora, Sakura Garden, Quiet Library) and the removal of custom colours.
// For each preset: it is offered in Settings > Appearance and applies when picked; it persists across reload with no flash
// (html[data-theme] and the paper are set before <body>); ink, muted and accent pass WCAG AA on paper and sheet; the
// browser theme-color is the preset's paper; a dark preset tones node colours like Dark. Also: a saved custom colour set
// (ikolearn.theme.custom.v1) is left stored but no longer read, an unknown saved theme id falls back to the device, the
// other pages follow the preset, and the EPUB art palette has an entry for each preset.
// Run: IKOLEARN_PW=<path to node_modules/playwright-core> node scripts/ikolearn-presets-e2e.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

if (!process.env.IKOLEARN_PW) { console.log("ikolearn presets e2e: skipped (set IKOLEARN_PW to a playwright-core folder)"); process.exit(0); }
const PW = await import(pathToFileURL(path.join(process.env.IKOLEARN_PW, "index.mjs")).href), { chromium } = PW;
const ROOT = path.resolve("public");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/ikolearn" || p === "/ikolearn/") p = "/ikolearn/index.html";
  for (const n of ["learners", "family", "privacy"]) if (p === "/ikolearn/" + n) p = "/ikolearn/" + n + ".html";
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;
let pass = 0; const fails = [];
const ok = (c, name, d = "") => (c ? (pass += 1) : fails.push(`${name}${d ? ` -> ${d}` : ""}`));
const PRESETS = [
  ["forest-dusk", "Forest Dusk", "#16201a", true], ["ocean-deep", "Ocean Deep", "#0d1b28", true], ["ember-glow", "Ember Glow", "#211410", true],
  ["aurora", "Aurora", "#101524", true], ["sakura-garden", "Sakura Garden", "#fbeef1", false], ["quiet-library", "Quiet Library", "#ece6d6", false],
];
const FIRST = () => { new MutationObserver((ms, o) => { if (document.body) { window.__first = document.documentElement.getAttribute("data-theme") + "|" + getComputedStyle(document.documentElement).getPropertyValue("--paper").trim(); o.disconnect(); } }).observe(document, { childList: true, subtree: true }); };
const READ = () => {
  const cs = getComputedStyle(document.documentElement), g = (k) => cs.getPropertyValue(k).trim();
  const rgb = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c); if (m) return [+m[1], +m[2], +m[3]]; const h = c.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const lum = (c) => { const v = rgb(c).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return +(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2)); };
  const paper = g("--paper"), sheet = g("--sheet");
  const pairs = {};
  for (const k of ["--ink", "--soft", "--accent"]) for (const [n, b] of [["paper", paper], ["sheet", sheet]]) pairs[k + "/" + n] = ratio(g(k), b);
  const meta = document.querySelector('meta[name="theme-color"]:not([media])');
  return { theme: document.documentElement.getAttribute("data-theme"), first: window.__first, paper, pairs, meta: meta && meta.content,
    saved: localStorage.getItem("ikolearn-theme"), custom: localStorage.getItem("ikolearn.theme.custom.v1"), inline: document.documentElement.getAttribute("style") || "", night: window.IkoTheme.night() };
};
const browser = await chromium.launch({ executablePath: process.env.IKOLEARN_CHROME || "/usr/bin/google-chrome" });
async function page(scheme = "light") {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(FIRST);
  await p.route("**/api/ikolearn/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: '{"ok":false,"reason":"off"}' }));
  return { ctx, p, errs };
}
const skipAge = async (p) => { try { await p.waitForSelector("#cs-age-skip", { timeout: 3000 }); await p.click("#cs-age-skip"); } catch { /* none */ } };

for (const [id, label, paper, dark] of PRESETS) {
  const { ctx, p, errs } = await page(dark ? "light" : "dark"); /* the device says the opposite, so the saved choice must win */
  await p.goto(BASE + "/ikolearn"); await skipAge(p);
  await p.click("#settings-btn"); await p.waitForSelector("#settings-menu:not([hidden])");
  const btn = p.locator(`#settings-menu [role="group"][aria-label="Theme"] button`, { hasText: new RegExp("^" + label + "$") });
  ok((await btn.count()) === 1 && (await btn.textContent()).trim() === label, `${label}: offered in Settings > Appearance`);
  try { await btn.click(); } catch (e) { ok(false, `${label}: click`, e.message.split("\n")[0]); }
  let r = await p.evaluate(READ);
  ok(r.theme === id && r.saved === id && r.paper === paper, `${label}: picked in Settings, applied and saved`, JSON.stringify([r.theme, r.saved, r.paper]));
  ok((await btn.getAttribute("aria-pressed").catch(() => null)) === "true", `${label}: its button shows pressed`);
  await p.reload(); await p.waitForTimeout(300);
  r = await p.evaluate(READ);
  ok(r.theme === id && r.saved === id, `${label}: persists across reload`, JSON.stringify([r.theme, r.saved]));
  ok(String(r.first).split("|")[0] === id, `${label}: no flash, data-theme set before <body>`, String(r.first));
  const low = Object.entries(r.pairs).filter(([, v]) => v < 4.5);
  ok(low.length === 0, `${label}: ink, muted and accent pass WCAG AA 4.5:1 on paper and sheet`, JSON.stringify(r.pairs));
  ok((r.meta || "").toLowerCase() === paper, `${label}: theme-color is its paper`, String(r.meta));
  ok(r.night === dark, `${label}: ${dark ? "dark" : "light"} preset, node colours toned accordingly`, String(r.night));
  for (const n of ["learners", "family", "privacy"]) {
    await p.goto(BASE + "/ikolearn/" + n); const t = await p.evaluate(() => document.documentElement.getAttribute("data-theme") + "|" + getComputedStyle(document.documentElement).getPropertyValue("--paper").trim());
    ok(t === id + "|" + paper, `${label}: the ${n} page follows it`, t);
  }
  ok(errs.length === 0, `${label}: no page errors`, errs.join(" | "));
  await ctx.close();
}
{ /* a saved custom colour set stays stored but is no longer read; the saved base theme shows */
  const { ctx, p } = await page("light");
  const custom = JSON.stringify({ v: 1, base: "dark", src: "iko", req: {}, vars: { "--paper": "#123456", "--ink": "#fedcba" } });
  await p.addInitScript((c) => { try { if (!sessionStorage.seeded) { localStorage.setItem("ikolearn-theme", "dark"); localStorage.setItem("ikolearn.theme.custom.v1", c); sessionStorage.seeded = "1"; } } catch {} }, custom);
  await p.goto(BASE + "/ikolearn"); await skipAge(p);
  let r = await p.evaluate(READ);
  ok(r.theme === "dark" && r.paper === "#1e1712" && !/--paper/.test(r.inline), "saved custom colours: ignored, the saved Dark theme shows as it is", JSON.stringify([r.theme, r.paper, r.inline]));
  await p.click("#settings-btn"); await p.waitForSelector("#settings-menu:not([hidden])"); await p.waitForTimeout(500);
  ok(!(await p.evaluate(() => Boolean(window.IkoCustomTheme))) && (await p.locator("#settings-menu").getByText(/custom colou?rs|accent/i).count()) === 0, "saved custom colours: no custom-theme module or controls in Settings");
  r = await p.evaluate(READ);
  ok(r.custom === custom, "saved custom colours: the stored key is left as it was");
  await ctx.close();
}
{ /* an unknown saved theme id (for example a removed one) falls back to the device */
  const { ctx, p } = await page("dark");
  await p.addInitScript(() => { try { localStorage.setItem("ikolearn-theme", "custom"); } catch {} });
  await p.goto(BASE + "/ikolearn"); await p.waitForTimeout(300);
  const r = await p.evaluate(READ);
  ok(r.theme === "dark", "unknown saved theme id: falls back to the device theme", r.theme);
  await ctx.close();
}
{ /* EPUB: each preset has its own art palette */
  const E = createRequire(import.meta.url)(path.resolve("public/ikolearn/epub.js"));
  const src = fs.readFileSync("public/ikolearn/epub.js", "utf8");
  for (const [id] of PRESETS) ok(src.includes(`"${id}": { paper:`), `EPUB: ${id} has its own art palette`);
  ok(typeof E.fromState === "function", "EPUB: module loads");
}
await browser.close(); server.close();
console.log(`presets e2e: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log("  x " + f);
process.exit(fails.length ? 1 : 0);
