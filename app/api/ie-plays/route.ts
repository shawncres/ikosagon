import { playSummary, publicPlayPayload, recordPlay } from "@/lib/iePlays";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/*
  Infinite End / IkoArtist song play counts.
  POST  { song?, src, build?, host? }  records one play of a stored track.
  GET   public per-song totals (all hosts + ikosagon.com/www as site).
  GET   ?summary=1  breakdown per song, build, day, and host.
  No IP address, cookie, or other personal data is read or stored.
  Storage is the same Neon database as /api/ie-flights when DATABASE_URL
  (or POSTGRES_URL) is set; otherwise a process-local memory store for local runs.
*/

const json = (data: unknown, status = 200, cache = "no-store") =>
  Response.json(data, { status, headers: { "cache-control": cache } });

export async function POST(req: Request) {
  let body: Record<string, unknown> = {};
  try {
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("application/json") || ct.includes("text/plain") || !ct) {
      const txt = await req.text();
      if (txt) body = JSON.parse(txt) as Record<string, unknown>;
    } else if (ct.includes("application/x-www-form-urlencoded")) {
      const txt = await req.text();
      body = Object.fromEntries(new URLSearchParams(txt));
    }
  } catch {
    return json({ ok: false, e: "format" }, 400);
  }
  const result = await recordPlay(
    {
      song: typeof body.song === "string" ? body.song : undefined,
      src: typeof body.src === "string" ? body.src : typeof body.song === "string" ? body.song : undefined,
      build: typeof body.build === "string" ? body.build : undefined,
      host: typeof body.host === "string" ? body.host : undefined,
    },
    req,
  );
  if (!result.ok) {
    const status = result.e === "song" ? 400 : result.e === "rate" ? 429 : 500;
    return json(result, status);
  }
  return json(result);
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    if (url.searchParams.get("summary") === "1") {
      const summary = await playSummary();
      if (url.searchParams.get("format") === "html") {
        return new Response(renderSummary(summary), {
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" },
        });
      }
      return json(summary);
    }
    const payload = await publicPlayPayload();
    return json(payload, 200, "public, s-maxage=60, stale-while-revalidate=300");
  } catch {
    return json({ songs: {}, total: 0, site: { songs: {}, total: 0 } }, 500);
  }
}

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function rows(list: { song?: string; build?: string; day?: string; host?: string; n: number }[], key: "song" | "build" | "day" | "host") {
  if (!list.length) return "<tr><td colspan=\"2\">None yet</td></tr>";
  return list.map((r) => `<tr><td>${esc(String(r[key] || ""))}</td><td>${r.n}</td></tr>`).join("");
}

function renderSummary(s: Awaited<ReturnType<typeof playSummary>>) {
  const block = (title: string, t: typeof s.ikosagon) => `
    <h2>${esc(title)} · ${t.total} plays</h2>
    <h3>Songs</h3>
    <table><thead><tr><th>Song</th><th>Plays</th></tr></thead><tbody>${rows(t.songList as never, "song")}</tbody></table>
    <h3>Builds</h3>
    <table><thead><tr><th>Build</th><th>Plays</th></tr></thead><tbody>${rows(t.builds as never, "build")}</tbody></table>
    <h3>Days</h3>
    <table><thead><tr><th>Day (UTC)</th><th>Plays</th></tr></thead><tbody>${rows(t.days as never, "day")}</tbody></table>
    <h3>Hosts</h3>
    <table><thead><tr><th>Host</th><th>Plays</th></tr></thead><tbody>${rows(t.hosts as never, "host")}</tbody></table>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>IkoArtist / Infinite End play counts</title>
    <style>body{font:16px/1.45 system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem;color:#111}table{border-collapse:collapse;width:100%;margin:0 0 1.5rem}th,td{border:1px solid #ddd;padding:.4rem .6rem;text-align:left}th{background:#f4f4f4}td:last-child,th:last-child{text-align:right}</style>
    </head><body>
    <h1>Song play counts</h1>
    <p>Storage: ${esc(s.storage)}. No IP or personal data is stored. ikosagon.com / www counts are listed first so you can tell whether the game is being played on the site.</p>
    ${block("ikosagon.com", s.ikosagon)}
    ${block("All hosts", s.all)}
    </body></html>`;
}
