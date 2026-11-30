import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { getProjectBySlug } from "@/lib/projects";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/*
 Infinite End song play counter.
 POST  {song, build, ts}   one play start, sent by the game with navigator.sendBeacon when a station track starts.
                           Counted per song, per build and per UTC day. Only from ikosagon.com (localhost counts, tagged "dev").
 GET   ?summary=1          {total, bySong, byBuild, byDay}
 GET   ?song=<id>          {song, plays}, cached 60 s at the edge, for the public count on the IkoArtist page.
 Song ids are the station's file names without their extension (public/projects/ai-recording-artist), as listed on IkoArtist.
 No IP address, cookie or anything else about a person is read or stored. Storage: the same Neon Postgres as /api/ie-flights.
*/

const BUILDS = new Set(["test", "live", "demo", "promo", "dev"]);
const SONG_DIR = "/projects/ai-recording-artist/";
const PER_SONG_MIN = 40;

let sqlFn: NeonQueryFunction<false, false> | null = null;
let ready: Promise<void> | null = null;

function db(): NeonQueryFunction<false, false> | null {
  if (sqlFn) return sqlFn;
  const url =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim();
  if (!url) return null;
  sqlFn = neon(url);
  return sqlFn;
}

function init(sql: NeonQueryFunction<false, false>) {
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS ie_plays (
        song text NOT NULL,
        build text NOT NULL,
        day date NOT NULL,
        plays integer NOT NULL DEFAULT 0,
        PRIMARY KEY (song, build, day)
      )`;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

/* the songs that can be counted: every IkoArtist track whose file sits in the station's songs folder */
let songsCache: { at: number; set: Set<string> } | null = null;
async function songIds(): Promise<Set<string>> {
  if (songsCache && Date.now() - songsCache.at < 300_000) return songsCache.set;
  const project = await getProjectBySlug("ikoartist");
  const set = new Set<string>();
  for (const t of project?.tracks ?? []) {
    let path = t.src;
    try {
      path = new URL(t.src, "https://ikosagon.com").pathname;
    } catch {}
    if (!path.startsWith(SONG_DIR)) continue;
    const file = decodeURIComponent(path.slice(SONG_DIR.length));
    if (!file || file.includes("/")) continue;
    set.add(file.replace(/\.[^.]+$/, ""));
  }
  songsCache = { at: Date.now(), set };
  return set;
}

/* where the play came from: ikosagon.com counts as sent; localhost is tagged "dev"; anything else is refused */
function origin(req: Request): "site" | "dev" | null {
  const ref = req.headers.get("origin") || req.headers.get("referer") || "";
  let host = "";
  try {
    host = new URL(ref).hostname;
  } catch {
    return null;
  }
  if (host === "ikosagon.com" || host === "www.ikosagon.com") return "site";
  if (host === "localhost" || host === "127.0.0.1") return "dev";
  return null;
}

/* naive spam guard, per server instance: at most PER_SONG_MIN plays of one song per build in a minute */
const recent = new Map<string, number[]>();
function allow(key: string) {
  const now = Date.now();
  const list = (recent.get(key) || []).filter((t) => now - t < 60_000);
  if (list.length >= PER_SONG_MIN) {
    recent.set(key, list);
    return false;
  }
  list.push(now);
  recent.set(key, list);
  if (recent.size > 500) recent.clear();
  return true;
}

export async function POST(req: Request) {
  const from = origin(req);
  if (!from) return Response.json({ ok: false, e: "origin" }, { status: 403 });
  let body: { song?: unknown; build?: unknown; ts?: unknown };
  try {
    const txt = await req.text();
    if (txt.length > 400) return Response.json({ ok: false, e: "too big" }, { status: 413 });
    body = JSON.parse(txt);
  } catch {
    return Response.json({ ok: false, e: "format" }, { status: 400 });
  }
  const song = typeof body.song === "string" ? body.song.slice(0, 80) : "";
  let build = typeof body.build === "string" ? body.build.slice(0, 12) : "";
  if (from === "dev") build = "dev";
  if (!BUILDS.has(build)) return Response.json({ ok: false, e: "build" }, { status: 400 });
  const ts = typeof body.ts === "number" ? body.ts : NaN;
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > 3_600_000) return Response.json({ ok: false, e: "ts" }, { status: 400 });
  if (!(await songIds()).has(song)) return Response.json({ ok: false, e: "song" }, { status: 400 });
  if (!allow(song + "|" + build)) return Response.json({ ok: false, e: "slow down" }, { status: 429 });
  const sql = db();
  if (!sql) return Response.json({ ok: false, e: "no storage" }, { status: 503 });
  const day = new Date().toISOString().slice(0, 10);
  try {
    await init(sql);
    await sql`INSERT INTO ie_plays (song, build, day, plays) VALUES (${song}, ${build}, ${day}, 1)
      ON CONFLICT (song, build, day) DO UPDATE SET plays = ie_plays.plays + 1`;
  } catch {
    return Response.json({ ok: false, e: "store" }, { status: 500 });
  }
  return Response.json({ ok: true });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const song = url.searchParams.get("song");
  const id = song === null ? "" : song.slice(0, 80);
  if (song !== null && !(await songIds()).has(id)) return Response.json({ ok: false, e: "song" }, { status: 404 });
  const sql = db();
  if (!sql) return Response.json({ ok: false, e: "no storage" }, { status: 503 });
  try {
    await init(sql);
    if (song !== null) {
      const rows = (await sql`SELECT COALESCE(SUM(plays), 0)::int AS n FROM ie_plays WHERE song = ${id}`) as { n: number }[];
      return Response.json(
        { song: id, plays: rows[0]?.n ?? 0 },
        { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
      );
    }
    if (url.searchParams.get("summary")) {
      const rows = (await sql`SELECT song, build, day::text AS day, plays FROM ie_plays`) as {
        song: string;
        build: string;
        day: string;
        plays: number;
      }[];
      const bySong: Record<string, number> = {};
      const byBuild: Record<string, number> = {};
      const byDay: Record<string, number> = {};
      let total = 0;
      for (const r of rows) {
        total += r.plays;
        bySong[r.song] = (bySong[r.song] || 0) + r.plays;
        byBuild[r.build] = (byBuild[r.build] || 0) + r.plays;
        byDay[r.day] = (byDay[r.day] || 0) + r.plays;
      }
      return Response.json({ total, bySong, byBuild, byDay }, { headers: { "Cache-Control": "no-store" } });
    }
  } catch {
    return Response.json({ ok: false, e: "store" }, { status: 500 });
  }
  return Response.json({ ok: false, e: "ask for ?summary=1 or ?song=<id>" }, { status: 400 });
}
