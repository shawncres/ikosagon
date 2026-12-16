// Right-drag turning in the big cloud: idle spin held off while turning, re-pivot to the view centre without a jump,
// glide after release (none with reduced motion), turn rate shrinks when zoomed in.
// Run: IKOLEARN_PW=<dir> node scripts/ikolearn-turn-e2e.mjs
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
const HOOK = () => { let real; Object.defineProperty(window, "IkoCloudView", { configurable: true, get: () => real, set: (v) => { real = Object.assign({}, v, { create: (c, o) => { const view = v.create(c, o); (window.__views = window.__views || []).push({ id: c.id, view }); return view; } }); } }); };
const SEED = () => {
  const C = window.IkoCloud, T = Date.now() - 3 * 864e5, c = C.create("Maya", T);
  const kids = (n) => n.map((x, i) => ({ name: x, order: i + 1, score: 0.9 - i * 0.1, why: "", role: "core" }));
  C.applyCreate(c, { items: [
    { node: { name: "Volcanoes", chain: ["Earth Science"] }, card: { title: "Volcanoes", blurb: "Mountains.", goal: "" }, children: kids(["Magma", "Eruptions", "Lava Types"]) },
    { node: { name: "Sourdough Bread", chain: ["Baking"] }, card: { title: "Sourdough Bread", blurb: "Bread.", goal: "" }, children: kids(["Starter Basics", "Kneading", "Proofing"]) },
    { node: { name: "Stargazing", chain: ["Astronomy"] }, card: { title: "Stargazing", blurb: "Sky.", goal: "" }, children: kids(["Constellations", "Planets"]) },
  ] }, { t: T });
  c.profile.onboarded = T;
  localStorage.setItem("ikolearn.v1.name", "Maya"); localStorage.setItem("ikolearn.v1.cloud", C.serialize(c));
  localStorage.setItem("ikolearn.v1.seen", JSON.stringify({ c: {}, ev: 0, h: { aboutCloud: 1, aboutLesson: 1, aboutDeck: 1, cloud: 1, card: 1, chat: 1, draw: 1 } }));
};
const open = async (reduce) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: reduce ? "reduce" : "no-preference", timezoneId: "America/Toronto" });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.addInitScript(HOOK);
  await p.route("**/api/ikolearn/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await p.goto(BASE + "/ikolearn"); await p.evaluate(SEED); await p.goto(BASE + "/ikolearn", { waitUntil: "networkidle" }); await p.waitForTimeout(1200);
  return { ctx, p, errs };
};
const view = (p) => p.evaluate(() => { const v = window.__views[window.__views.length - 1].view; return v.state(); });
const ids = (p) => p.evaluate(() => { const c = IkoCloud.deserialize(localStorage.getItem("ikolearn.v1.cloud")); return c.order.filter((x) => c.nodes[x].parent); });
const proj = (p, id) => p.evaluate((id) => { const v = window.__views[window.__views.length - 1].view; const q = v.project(id); return q && { x: q.x, y: q.y }; }, id);
const box = (p) => p.evaluate(() => { const r = document.querySelector("#cloud-canvas").getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; });
const centreOf = async (p) => { const b = await box(p); return { x: b.w / 2, y: b.h / 2 }; };
// nearest node to a canvas point
const nearest = async (p, cx, cy) => { let best = null, bd = 1e9; for (const id of await ids(p)) { const q = await proj(p, id); if (!q) continue; const d = Math.hypot(q.x - cx, q.y - cy); if (d < bd) { bd = d; best = { id, d, ...q }; } } return best; };
const rightDrag = async (p, x, y, dx, dy, steps = 10, hold = 0) => { await p.mouse.move(x, y); await p.mouse.down({ button: "right" }); await p.mouse.move(x + dx, y + dy, { steps }); if (hold) await p.waitForTimeout(hold); };
const emptySpot = async (p) => { const b = await box(p); return { x: b.l + b.w * 0.5, y: b.t + b.h * 0.78 }; };

// ---- normal motion
{
  const { ctx, p, errs } = await open(false);
  try {
    const b = await box(p), sp = await emptySpot(p);
    // 1. idle spin held off while a right-drag is held still
    await rightDrag(p, sp.x, sp.y, 60, 0, 8, 0);
    await p.waitForTimeout(4500); // let the idle spin be running before the test drag, if it would
    await p.mouse.up({ button: "right" }); await p.waitForTimeout(1500);
    await p.mouse.move(sp.x, sp.y); await p.mouse.down({ button: "right" }); await p.mouse.move(sp.x + 30, sp.y, { steps: 5 });
    await p.waitForTimeout(1200);
    const y1 = (await view(p)).yaw; await p.waitForTimeout(1500); const y2 = (await view(p)).yaw;
    ok(Math.abs(y2 - y1) < 0.002, "yaw does not drift while a right-drag is held still", (y2 - y1).toFixed(5));
    await p.mouse.up({ button: "right" }); await p.waitForTimeout(1600);

    // 2. focus a node, pan, then turn: no jump on pointerdown, centre content stays near centre
    const list = await ids(p);
    const target = list[0];
    await p.evaluate((id) => window.__views[window.__views.length - 1].view.focusNode(id, { instant: true }), target);
    await p.waitForTimeout(300);
    // pan with left drag
    await p.mouse.move(sp.x, sp.y); await p.mouse.down(); await p.mouse.move(sp.x + 170, sp.y - 90, { steps: 10 }); await p.mouse.up(); await p.waitForTimeout(1500);
    const vb = await view(p);
    ok(Math.hypot(vb.panX, vb.panY) > 40, "panned away from the focused node", JSON.stringify({ panX: vb.panX, panY: vb.panY }));
    const c = await centreOf(p);
    const before = {}; for (const id of list) before[id] = await proj(p, id);
    const pivBefore = { x: c.x + vb.panX, y: c.y + vb.panY };
    await p.mouse.move(sp.x, sp.y); await p.mouse.down({ button: "right" }); await p.waitForTimeout(80);
    let jump = 0; for (const id of list) { const q = await proj(p, id); if (q && before[id]) jump = Math.max(jump, Math.hypot(q.x - before[id].x, q.y - before[id].y)); }
    ok(jump < 1.5, "no image jump on pointerdown (re-pivot)", jump.toFixed(2));
    const va = await view(p);
    // turn and see that content near the centre stays near the centre
    const nearC = await nearest(p, c.x, c.y);
    await p.mouse.move(sp.x + 120, sp.y + 10, { steps: 12 }); await p.waitForTimeout(60);
    const after = await proj(p, nearC.id);
    const dCentre = Math.hypot(after.x - c.x, after.y - c.y);
    ok(dCentre < nearC.d + 60, "the node nearest the centre stays near the centre while turning", JSON.stringify({ before: nearC.d.toFixed(1), after: dCentre.toFixed(1) }));
    const fv = await proj(p, target);
    void fv; void pivBefore;
    // 3. glide after release
    await p.mouse.move(sp.x + 200, sp.y + 10, { steps: 4 });
    await p.mouse.up({ button: "right" });
    const yr = (await view(p)).yaw; await p.waitForTimeout(700); const yg = (await view(p)).yaw;
    ok(Math.abs(yg - yr) > 0.01, "the turn glides on briefly after release", (yg - yr).toFixed(4));
    await p.waitForTimeout(2500);
    const ys = (await view(p)).yaw; await p.waitForTimeout(500); const ys2 = (await view(p)).yaw;
    ok(Math.abs(ys2 - ys) < 0.004, "the glide settles", (ys2 - ys).toFixed(5));

    // 4. turn rate shrinks when zoomed in
    const rate = async () => {
      await p.waitForTimeout(1400);
      const s0 = await emptySpot(p);
      const a0 = (await view(p)).yaw;
      await p.mouse.move(s0.x, s0.y); await p.mouse.down({ button: "right" }); await p.mouse.move(s0.x + 100, s0.y, { steps: 10 }); await p.mouse.up({ button: "right" });
      await p.waitForTimeout(2500);
      return Math.abs((await view(p)).yaw - a0);
    };
    await p.evaluate(() => { const v = window.__views[window.__views.length - 1].view; v.recentre(); }); await p.waitForTimeout(1200);
    const r1 = await rate();
    for (let i = 0; i < 14; i++) { await p.mouse.move(b.l + b.w / 2, b.t + b.h / 2); await p.mouse.wheel(0, -240); await p.waitForTimeout(60); }
    await p.waitForTimeout(800);
    const z = (await view(p)).zoom;
    const r2 = await rate();
    ok(z > 2, "zoomed in", z.toFixed(2));
    ok(r2 < r1 * 0.8, "the turn rate shrinks when zoomed in", JSON.stringify({ zoom1: r1.toFixed(3), zoomed: r2.toFixed(3), z: z.toFixed(2) }));
    ok(errs.length === 0, "no page errors", errs.join("|"));
  } catch (e) { fails.push("normal: threw -> " + String(e.message).split("\n").slice(0, 3).join(" / ")); }
  await ctx.close();
}
// ---- reduced motion: no glide
{
  const { ctx, p, errs } = await open(true);
  try {
    const sp = await emptySpot(p);
    await p.mouse.move(sp.x, sp.y); await p.mouse.down({ button: "right" }); await p.mouse.move(sp.x + 60, sp.y, { steps: 4 }); await p.mouse.move(sp.x + 200, sp.y, { steps: 4 });
    await p.mouse.up({ button: "right" });
    const yr = (await view(p)).yaw; await p.waitForTimeout(700); const yg = (await view(p)).yaw;
    ok(Math.abs(yg - yr) < 0.002, "reduced motion: no glide after release", (yg - yr).toFixed(5));
    ok(errs.length === 0, "reduced motion: no page errors", errs.join("|"));
  } catch (e) { fails.push("reduced: threw -> " + String(e.message).split("\n").slice(0, 3).join(" / ")); }
  await ctx.close();
}
await browser.close(); server.close();
console.log("turn e2e: " + pass + " passed" + (fails.length ? ", " + fails.length + " FAILED" : ""));
fails.forEach((f) => console.log("  x " + f));
process.exit(fails.length ? 1 : 0);
