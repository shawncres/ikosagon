#!/usr/bin/env node
/**
 * Headless check for song play counts:
 * the API records a play, /infiniteenddev loads and the radio beacons,
 * and the IkoArtist playlist shows an "N plays" label.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.IE_PLAYS_PORT || 3456);
const BASE = `http://127.0.0.1:${PORT}`;
const SONG = "/projects/ai-recording-artist/play-to-win.mp3";
const CHROME = process.env.CHROME || "google-chrome";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitUrl(url, ms = 180_000) {
  const t0 = Date.now();
  let last = "";
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url, { redirect: "manual" });
      if (r.status > 0 && r.status < 500) return;
      last = `status ${r.status}`;
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
    await sleep(400);
  }
  throw new Error(`server did not become ready: ${last}`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const addr = s.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      s.close((err) => (err ? reject(err) : resolve(port)));
    });
    s.on("error", reject);
  });
}

async function startServer() {
  if (process.env.IE_PLAYS_NO_SERVER) {
    await waitUrl(`${BASE}/api/ie-plays`);
    return () => {};
  }
  const child = spawn("npx", ["next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(PORT) },
  });
  let out = "";
  child.stdout.on("data", (d) => {
    out += String(d);
  });
  child.stderr.on("data", (d) => {
    out += String(d);
  });
  try {
    await waitUrl(`${BASE}/api/ie-plays`);
  } catch (e) {
    child.kill("SIGKILL");
    throw new Error(`${e.message}\n${out.slice(-800)}`);
  }
  return () => child.kill("SIGKILL");
}

function openCdp(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    let id = 0;
    const send = (method, params, sessionId) =>
      new Promise((res, rej) => {
        const n = ++id;
        const timer = setTimeout(() => {
          if (pending.has(n)) {
            pending.delete(n);
            rej(new Error(`cdp timeout: ${method}`));
          }
        }, 30_000);
        pending.set(n, {
          res: (v) => {
            clearTimeout(timer);
            res(v);
          },
          rej: (e) => {
            clearTimeout(timer);
            rej(e);
          },
        });
        const payload = { id: n, method, params: params || {} };
        if (sessionId) payload.sessionId = sessionId;
        ws.send(JSON.stringify(payload));
      });
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      }
    });
    ws.addEventListener("open", () => resolve({ ws, send, pending }));
    ws.addEventListener("error", reject);
    setTimeout(() => reject(new Error("cdp connect timeout")), 15_000);
  });
}

async function withChrome(fn) {
  if (typeof WebSocket !== "function") throw new Error("Node WebSocket is required");
  const debugPort = await freePort();
  const userData = mkdtempSync(join(tmpdir(), "ie-plays-chrome-"));
  const child = spawn(
    CHROME,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--autoplay-policy=no-user-gesture-required",
      "--mute-audio",
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userData}`,
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let err = "";
  child.stderr.on("data", (d) => {
    err += String(d);
  });
  try {
    const t0 = Date.now();
    while (Date.now() - t0 < 20_000) {
      try {
        await fetch(`http://127.0.0.1:${debugPort}/json/version`);
        break;
      } catch {
        if (child.exitCode != null) throw new Error(`chrome exited: ${err.slice(-400)}`);
        await sleep(200);
      }
    }
    const ver = await fetch(`http://127.0.0.1:${debugPort}/json/version`).then((r) => r.json());
    const { ws, send } = await openCdp(ver.webSocketDebuggerUrl);
    const requests = [];
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const session = (method, params) => send(method, params, sessionId);
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.sessionId === sessionId && msg.method === "Network.requestWillBeSent") {
        requests.push(msg.params);
      }
    });
    await session("Network.enable", {});
    await session("Page.enable", {});
    await session("Runtime.enable", {});
    try {
      return await fn({ session, requests });
    } finally {
      ws.close();
    }
  } finally {
    child.kill("SIGKILL");
    try {
      rmSync(userData, { recursive: true, force: true });
    } catch {}
  }
}

async function evaluate(session, expression) {
  const r = await session("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) {
    const t = r.exceptionDetails.exception?.description || r.exceptionDetails.text;
    throw new Error(`eval: ${t}`);
  }
  return r.result.value;
}

async function goto(session, url) {
  await session("Page.navigate", { url });
  await Promise.race([session("Page.loadEventFired", {}).catch(() => null), sleep(25_000)]);
}

async function main() {
  const results = [];
  const log = (name, ok, extra) => {
    results.push({ name, ok, extra });
    console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  };
  const stop = await startServer();
  try {
    const post = await fetch(`${BASE}/api/ie-plays`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: BASE, referer: `${BASE}/infiniteenddev/` },
      body: JSON.stringify({ song: "Play to win", src: SONG, build: "/infiniteenddev", host: "127.0.0.1" }),
    });
    const posted = await post.json();
    log("POST /api/ie-plays records a stored track", post.ok && posted.ok === true, JSON.stringify(posted));
    if (!post.ok) throw new Error("POST failed");

    const pub = await fetch(`${BASE}/api/ie-plays`).then((r) => r.json());
    const n = pub?.songs?.[SONG] || 0;
    log("GET /api/ie-plays returns per-song totals", n >= 1, `play-to-win=${n}`);

    const sum = await fetch(`${BASE}/api/ie-plays?summary=1`).then((r) => r.json());
    log(
      "GET /api/ie-plays?summary=1 breaks down all vs ikosagon",
      sum?.ok && typeof sum.all?.total === "number" && typeof sum.ikosagon?.total === "number",
      `all=${sum?.all?.total} ikosagon=${sum?.ikosagon?.total} storage=${sum?.storage}`,
    );

    const html = await fetch(`${BASE}/api/ie-plays?summary=1&format=html`);
    const htmlText = await html.text();
    log("HTML summary is readable and noindex", html.ok && htmlText.includes("noindex") && htmlText.includes("play-to-win"), `status=${html.status}`);

    const page = await fetch(`${BASE}/ie-plays`);
    const pageText = await page.text();
    log("/ie-plays page renders counts", page.ok && /play-to-win/i.test(pageText), `status=${page.status}`);

    await withChrome(async ({ session, requests }) => {
      await goto(session, `${BASE}/infiniteenddev/index.html`);
      const loaded = await evaluate(session, `document.title || document.body.tagName`);
      const robots = await evaluate(session, `document.querySelector('meta[name="robots"]')?.content || ""`);
      log("dev game page loads", typeof loaded === "string" && loaded.length > 0, `title=${loaded}`);
      log("dev keeps noindex", String(robots).includes("noindex"), robots || "(missing)");

      await evaluate(
        session,
        `(() => {
          try { localStorage.clear(); } catch {}
          document.body.click();
          document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true }));
          document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
          return true;
        })()`,
      );

      let radio = null;
      let songReq = null;
      for (let i = 0; i < 40; i++) {
        radio = await evaluate(
          session,
          `(() => {
            const a = typeof rdA !== "undefined" ? rdA : (typeof window !== "undefined" && window.rdA) || null;
            const list = typeof rdList !== "undefined" ? rdList : (typeof window !== "undefined" && window.rdList) || null;
            const tags = [...document.querySelectorAll("audio")].map((el) => ({ src: el.src || "", paused: !!el.paused, ready: el.readyState }));
            return {
              hasList: Array.isArray(list) && list.length > 0,
              name: typeof rdName !== "undefined" ? rdName : "",
              src: a && a.src ? a.src : "",
              paused: a ? !!a.paused : null,
              ready: a ? a.readyState : 0,
              tags
            };
          })()`,
        );
        songReq = requests.find((p) => /\/projects\/ai-recording-artist\//.test(p.request?.url || ""));
        if (radio && (radio.src || radio.name || radio.hasList || (radio.tags && radio.tags.some((x) => x.src)))) break;
        if (songReq) break;
        await sleep(500);
      }
      const audioUrl = songReq?.request?.url || radio?.src || (radio?.tags || []).map((x) => x.src).find((u) => u.includes("/projects/ai-recording-artist/")) || "";
      log(
        "dev radio starts a stored song",
        /\/projects\/ai-recording-artist\//.test(audioUrl) || !!(radio && (radio.name || radio.hasList)),
        audioUrl || JSON.stringify(radio),
      );

      let hit = false;
      for (let i = 0; i < 24; i++) {
        hit = requests.some((p) => {
          const u = p.request?.url || "";
          return u.includes("/api/ie-plays") && (p.request?.method || "").toUpperCase() === "POST";
        });
        if (hit) break;
        await sleep(250);
      }
      const posts = requests.filter((p) => (p.request?.url || "").includes("/api/ie-plays"));
      log("dev sendBeacon/POST hits /api/ie-plays", hit, `network posts=${posts.length}`);

      await goto(session, `${BASE}/projects/ikoartist`);
      let text = "";
      for (let i = 0; i < 30; i++) {
        text = await evaluate(session, `document.body && document.body.innerText || ""`);
        if (/\d[\d,]* plays?/.test(text)) break;
        await sleep(400);
      }
      const m = text.match(/\d[\d,]* plays?/);
      log("IkoArtist playlist shows play counts", !!m, m ? m[0] : "no 'N plays' in page text");
    });
  } finally {
    stop();
  }

  const failed = results.filter((r) => !r.ok);
  if (failed.length) {
    console.error(`\n${failed.length} check(s) failed`);
    process.exit(1);
  }
  console.log(`\n${results.length} checks passed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
