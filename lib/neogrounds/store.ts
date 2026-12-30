import { createHash, randomBytes } from "node:crypto";
import {
  ANON_COOKIE,
  ASPECT_IDS,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_SEC,
  type AspectId,
} from "@/lib/neogrounds/aspects";
import { getLiveGames } from "@/lib/neogrounds/games";
import {
  applyVote,
  emptyAggregate,
  type Aggregate,
} from "@/lib/neogrounds/ratings";
import {
  hashFields,
  ratingsConfigured,
  redisCommand,
  redisPipeline,
} from "@/lib/neogrounds/redis";

export type GameAspectMap = Record<string, Record<AspectId, Aggregate>>;

const COOKIE_RE = /^[a-f0-9]{32,64}$/;

export function hashId(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function newAnonId(): string {
  return randomBytes(32).toString("hex");
}

export function readAnonId(raw: string | undefined): string | null {
  if (!raw || !COOKIE_RE.test(raw)) return null;
  return raw;
}

export function anonCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  };
}

function aggKey(slug: string, aspect: AspectId) {
  return `ng:v1:agg:${slug}:${aspect}`;
}

function voteKey(anonHash: string, slug: string, aspect: AspectId) {
  return `ng:v1:vote:${anonHash}:${slug}:${aspect}`;
}

function rateKey(ipHash: string) {
  return `ng:v1:rl:${ipHash}`;
}

function parseAggregate(result: unknown): Aggregate {
  const fields = hashFields(result);
  const sum = Number(fields.sum ?? 0);
  const count = Number(fields.count ?? 0);
  return {
    sum: Number.isFinite(sum) ? sum : 0,
    count: Number.isFinite(count) ? count : 0,
  };
}

function emptyGameMap(): GameAspectMap {
  const map: GameAspectMap = {};
  for (const game of getLiveGames()) {
    map[game.slug] = Object.fromEntries(ASPECT_IDS.map((aspect) => [aspect, emptyAggregate()])) as Record<
      AspectId,
      Aggregate
    >;
  }
  return map;
}

export async function loadAllAggregates(): Promise<{ enabled: boolean; byGame: GameAspectMap }> {
  const byGame = emptyGameMap();
  if (!ratingsConfigured()) return { enabled: false, byGame };

  try {
    const games = getLiveGames();
    const commands: (string | number)[][] = [];
    for (const game of games) {
      for (const aspect of ASPECT_IDS) {
        commands.push(["HGETALL", aggKey(game.slug, aspect)]);
      }
    }
    if (commands.length === 0) return { enabled: true, byGame };
    const results = await redisPipeline(commands);
    let index = 0;
    for (const game of games) {
      for (const aspect of ASPECT_IDS) {
        byGame[game.slug][aspect] = parseAggregate(results[index]);
        index += 1;
      }
    }
    return { enabled: true, byGame };
  } catch {
    return { enabled: false, byGame: emptyGameMap() };
  }
}

export async function loadGameAggregates(slug: string): Promise<{ enabled: boolean; aspects: Record<AspectId, Aggregate> }> {
  const aspects = Object.fromEntries(ASPECT_IDS.map((aspect) => [aspect, emptyAggregate()])) as Record<
    AspectId,
    Aggregate
  >;
  if (!ratingsConfigured()) return { enabled: false, aspects };
  try {
    const results = await redisPipeline(ASPECT_IDS.map((aspect) => ["HGETALL", aggKey(slug, aspect)]));
    ASPECT_IDS.forEach((aspect, index) => {
      aspects[aspect] = parseAggregate(results[index]);
    });
    return { enabled: true, aspects };
  } catch {
    return { enabled: false, aspects };
  }
}

export async function loadVotesForAnon(
  anonId: string | null,
  slug: string,
): Promise<Partial<Record<AspectId, number>>> {
  if (!anonId || !ratingsConfigured()) return {};
  try {
    const anonHash = hashId(anonId);
    const results = await redisPipeline(ASPECT_IDS.map((aspect) => ["GET", voteKey(anonHash, slug, aspect)]));
    const votes: Partial<Record<AspectId, number>> = {};
    ASPECT_IDS.forEach((aspect, index) => {
      const value = Number(results[index]);
      if (Number.isInteger(value) && value >= 1 && value <= 5) votes[aspect] = value;
    });
    return votes;
  } catch {
    return {};
  }
}

export type SubmitResult =
  | { ok: true; aggregate: Aggregate; previous: number | null; replaced: boolean }
  | { ok: false; status: number; error: string };

export async function submitRating(opts: {
  slug: string;
  aspect: AspectId;
  score: number;
  anonId: string;
  ip: string;
}): Promise<SubmitResult> {
  if (!ratingsConfigured()) {
    return { ok: false, status: 503, error: "Ratings open soon." };
  }

  const ipHash = hashId(`ip:${opts.ip || "unknown"}`);
  const anonHash = hashId(opts.anonId);
  const rlKey = rateKey(ipHash);

  try {
    const count = Number(await redisCommand(["INCR", rlKey]));
    if (count === 1) {
      await redisCommand(["EXPIRE", rlKey, RATE_LIMIT_WINDOW_SEC]);
    }
    if (count > RATE_LIMIT_MAX) {
      return { ok: false, status: 429, error: "Too many ratings. Try again later." };
    }

    const previousRaw = await redisCommand(["GET", voteKey(anonHash, opts.slug, opts.aspect)]);
    const previousNum = previousRaw == null || previousRaw === "" ? null : Number(previousRaw);
    const previous =
      previousNum !== null && Number.isInteger(previousNum) && previousNum >= 1 && previousNum <= 5
        ? previousNum
        : null;

    const current = parseAggregate(await redisCommand(["HGETALL", aggKey(opts.slug, opts.aspect)]));
    const next = applyVote(current, opts.score, previous);

    await redisPipeline([
      ["HSET", aggKey(opts.slug, opts.aspect), "sum", next.sum, "count", next.count],
      ["SET", voteKey(anonHash, opts.slug, opts.aspect), opts.score],
    ]);

    return { ok: true, aggregate: next, previous, replaced: previous !== null };
  } catch {
    return { ok: false, status: 503, error: "Ratings are unavailable right now." };
  }
}

export { ANON_COOKIE };
