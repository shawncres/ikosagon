import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { buildFromRequest, cleanBuild, cleanHost, hostFromRequest, isIkosagonHost, songKey } from "@/lib/iePlayKey";

export const dynamicHint = "force-dynamic";

const KEEP = 50_000;
const PER_MIN = 240;

type Sql = NeonQueryFunction<false, false>;

type PlayRow = {
  created: string | Date;
  song: string;
  build: string;
  host: string;
};

type CountRow = {
  song: string;
  build: string;
  host: string;
  day: string;
  n: number;
};

type Mem = {
  events: PlayRow[];
  counts: Map<string, CountRow>;
};

const MEM_FILE = process.env.IE_PLAYS_MEM_FILE || "/tmp/ikosagon-ie-plays.json";

function readMem(): Mem {
  try {
    if (!existsSync(MEM_FILE)) return { events: [], counts: new Map() };
    const raw = JSON.parse(readFileSync(MEM_FILE, "utf8")) as {
      events?: PlayRow[];
      counts?: CountRow[];
    };
    const counts = new Map<string, CountRow>();
    for (const r of raw.counts || []) counts.set(countKey(r.song, r.build, r.host, String(r.day).slice(0, 10)), r);
    return { events: raw.events || [], counts };
  } catch {
    return { events: [], counts: new Map() };
  }
}

function writeMem(m: Mem) {
  const payload = {
    events: m.events.slice(-KEEP).map((e) => ({
      ...e,
      created: e.created instanceof Date ? e.created.toISOString() : e.created,
    })),
    counts: [...m.counts.values()],
  };
  const tmp = `${MEM_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(payload));
  renameSync(tmp, MEM_FILE);
}

let sqlFn: Sql | null = null;
let ready: Promise<void> | null = null;

function db(): Sql | null {
  if (sqlFn) return sqlFn;
  const url =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim();
  if (!url) return null;
  sqlFn = neon(url);
  return sqlFn;
}

function init(sql: Sql) {
  if (!ready) {
    ready = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS ie_plays (
        id bigserial PRIMARY KEY,
        created timestamptz NOT NULL DEFAULT now(),
        song text NOT NULL,
        build text NOT NULL,
        host text NOT NULL
      )`;
      await sql`CREATE INDEX IF NOT EXISTS ie_plays_created ON ie_plays (created DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS ie_plays_song ON ie_plays (song)`;
      await sql`CREATE TABLE IF NOT EXISTS ie_play_counts (
        song text NOT NULL,
        build text NOT NULL,
        host text NOT NULL,
        day date NOT NULL,
        n integer NOT NULL DEFAULT 0,
        PRIMARY KEY (song, build, host, day)
      )`;
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

function dayStamp(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

function countKey(song: string, build: string, host: string, day: string) {
  return `${song}\t${build}\t${host}\t${day}`;
}

function recordMem(song: string, build: string, host: string) {
  const mem = readMem();
  const created = new Date();
  const day = dayStamp(created);
  mem.events.push({ created: created.toISOString(), song, build, host });
  if (mem.events.length > KEEP) mem.events.splice(0, mem.events.length - KEEP);
  const k = countKey(song, build, host, day);
  const cur = mem.counts.get(k);
  if (cur) cur.n += 1;
  else mem.counts.set(k, { song, build, host, day, n: 1 });
  writeMem(mem);
}

function allCountRows(): CountRow[] {
  return [...readMem().counts.values()];
}

function recentMemCount() {
  const cutoff = Date.now() - 60_000;
  return readMem().events.filter((e) => {
    const t = new Date(e.created).getTime();
    return Number.isFinite(t) && t >= cutoff;
  }).length;
}

export type PlayInput = {
  song?: string;
  src?: string;
  build?: string;
  host?: string;
};

export function normalizePlay(input: PlayInput, req: Request) {
  const key = songKey(input.src || "") || songKey(input.song || "");
  const host = cleanHost(input.host || "") || hostFromRequest(req);
  const build = input.build ? cleanBuild(input.build) : buildFromRequest(req);
  return { song: key, host, build };
}

export async function recordPlay(input: PlayInput, req: Request) {
  const { song, host, build } = normalizePlay(input, req);
  if (!song) return { ok: false as const, e: "song" };
  const sql = db();
  if (!sql) {
    if (recentMemCount() >= PER_MIN) return { ok: false as const, e: "rate" };
    recordMem(song, build, host);
    return { ok: true as const, song, mem: true };
  }
  try {
    await init(sql);
    const c = (await sql`SELECT count(*)::int AS n FROM ie_plays WHERE created > now() - interval '1 minute'`) as { n: number }[];
    if ((c[0]?.n ?? 0) >= PER_MIN) return { ok: false as const, e: "rate" };
    await sql`INSERT INTO ie_plays (song, build, host) VALUES (${song}, ${build}, ${host})`;
    await sql`INSERT INTO ie_play_counts (song, build, host, day, n)
      VALUES (${song}, ${build}, ${host}, current_date, 1)
      ON CONFLICT (song, build, host, day) DO UPDATE SET n = ie_play_counts.n + 1`;
    await sql`DELETE FROM ie_plays WHERE id IN (SELECT id FROM ie_plays ORDER BY created DESC OFFSET ${KEEP})`;
    return { ok: true as const, song };
  } catch {
    return { ok: false as const, e: "store" };
  }
}

function tallies(rows: CountRow[], pred: (r: CountRow) => boolean) {
  const songs = new Map<string, number>();
  const builds = new Map<string, number>();
  const days = new Map<string, number>();
  const hosts = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    if (!pred(r)) continue;
    const n = Number(r.n) || 0;
    total += n;
    songs.set(r.song, (songs.get(r.song) || 0) + n);
    builds.set(r.build, (builds.get(r.build) || 0) + n);
    days.set(String(r.day).slice(0, 10), (days.get(String(r.day).slice(0, 10)) || 0) + n);
    hosts.set(r.host, (hosts.get(r.host) || 0) + n);
  }
  const list = (m: Map<string, number>, key: "song" | "build" | "day" | "host") =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([k, n]) => ({ [key]: k, n }));
  return {
    total,
    songs: Object.fromEntries(songs),
    songList: list(songs, "song"),
    builds: list(builds, "build"),
    days: [...days.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : b[1] - a[1]))
      .map(([day, n]) => ({ day, n })),
    hosts: list(hosts, "host"),
  };
}

async function loadCounts(): Promise<CountRow[]> {
  const sql = db();
  if (!sql) return allCountRows();
  await init(sql);
  const r = (await sql`SELECT song, build, host, day::text AS day, n FROM ie_play_counts`) as CountRow[];
  return r;
}

export async function playSummary() {
  const rows = await loadCounts();
  return {
    ok: true as const,
    storage: db() ? "neon" : "memory",
    ikosagon: tallies(rows, (r) => isIkosagonHost(r.host)),
    all: tallies(rows, () => true),
  };
}

export async function publicPlayPayload() {
  const summary = await playSummary();
  return {
    songs: summary.all.songs as Record<string, number>,
    total: summary.all.total,
    site: {
      songs: summary.ikosagon.songs as Record<string, number>,
      total: summary.ikosagon.total,
    },
  };
}
