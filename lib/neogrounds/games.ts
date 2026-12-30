import rawGames from "@/data/neogrounds/games.json";

export type GameStatus = "live" | "pending";
export type GameCategory = "space" | "adjacent";
export type MediaType = "image" | "video" | "gif";
export type BuzzSentiment = "pos" | "mixed" | "neg";

export type GameVerified = {
  playable: boolean;
  checkedAt: string;
  device: string;
  mobileOk: boolean | null;
};

export type GameMedia = {
  type: MediaType;
  url: string;
  from: string;
};

export type GameLink = {
  label: string;
  url: string;
};

export type GameSignals = {
  likes: number | null;
  reposts: number | null;
  replies: number | null;
  itchRatings: number | null;
  redditUpvotes: number | null;
  views: number | null;
  hoursSinceFirstPost: number | null;
};

export type GamePopularity = {
  score: number;
  engagementNorm: number;
  velocityNorm: number;
  buzzQuality: number;
  craft: number;
  craftWhy: string;
};

export type GameBuzz = {
  quote: string;
  author: string;
  url: string;
  sentiment: BuzzSentiment;
};

export type ScoutAspects = {
  core: number;
  feel: number;
  visuals: number;
  audio: number;
  story: number;
  ui: number;
  novelty: number;
};

export type Game = {
  slug: string;
  title: string;
  url: string;
  creator: string;
  creatorUrl: string;
  description: string;
  tags: string[];
  tools: string[];
  screenshot?: string;
  addedAt: string;
  source: string;
  status: GameStatus;
  category?: GameCategory;
  firstSeenAt?: string;
  verified?: GameVerified;
  media?: GameMedia[];
  links?: GameLink[];
  signals?: GameSignals;
  popularity?: GamePopularity;
  buzz?: GameBuzz[];
  scoutAspects?: ScoutAspects;
  hook?: string;
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_SLUGS = new Set(["rate"]);
const SIGNAL_KEYS = [
  "likes",
  "reposts",
  "replies",
  "itchRatings",
  "redditUpvotes",
  "views",
  "hoursSinceFirstPost",
] as const;
const SCOUT_ASPECT_KEYS = ["core", "feel", "visuals", "audio", "story", "ui", "novelty"] as const;

function asString(value: unknown, field: string, slugHint: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Neogrounds game ${slugHint}: ${field} must be a non-empty string`);
  }
  return value.trim();
}

function asStringArray(value: unknown, field: string, slugHint: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`Neogrounds game ${slugHint}: ${field} must be a string array`);
  }
  return value.map((item) => item.trim()).filter(Boolean);
}

function optionalIso(value: unknown, field: string, slug: string): string | undefined {
  if (value === undefined) return undefined;
  const text = asString(value, field, slug);
  if (Number.isNaN(Date.parse(text))) {
    throw new Error(`Neogrounds game ${slug}: ${field} must be an ISO timestamp`);
  }
  return text;
}

function optionalNumberOrNull(value: unknown, field: string, slug: string): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Neogrounds game ${slug}: ${field} must be a number or null`);
  }
  return value;
}

function inRange(value: number, min: number, max: number, field: string, slug: string) {
  if (value < min || value > max) {
    throw new Error(`Neogrounds game ${slug}: ${field} must be between ${min} and ${max}`);
  }
}

function parseVerified(raw: unknown, slug: string): GameVerified | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object") throw new Error(`Neogrounds game ${slug}: verified must be an object`);
  const record = raw as Record<string, unknown>;
  if (typeof record.playable !== "boolean") {
    throw new Error(`Neogrounds game ${slug}: verified.playable must be a boolean`);
  }
  const mobileOk = record.mobileOk;
  if (mobileOk !== null && typeof mobileOk !== "boolean") {
    throw new Error(`Neogrounds game ${slug}: verified.mobileOk must be a boolean or null`);
  }
  return {
    playable: record.playable,
    checkedAt: optionalIso(record.checkedAt, "verified.checkedAt", slug) ?? asString(record.checkedAt, "verified.checkedAt", slug),
    device: asString(record.device, "verified.device", slug),
    mobileOk,
  };
}

function parseMedia(raw: unknown, slug: string): GameMedia[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`Neogrounds game ${slug}: media must be an array`);
  return raw.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`Neogrounds game ${slug}: media[${index}] must be an object`);
    }
    const record = entry as Record<string, unknown>;
    const type = record.type;
    if (type !== "image" && type !== "video" && type !== "gif") {
      throw new Error(`Neogrounds game ${slug}: media[${index}].type must be image, video, or gif`);
    }
    return {
      type,
      url: asString(record.url, `media[${index}].url`, slug),
      from: asString(record.from, `media[${index}].from`, slug),
    };
  });
}

function parseLinks(raw: unknown, slug: string): GameLink[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`Neogrounds game ${slug}: links must be an array`);
  return raw.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`Neogrounds game ${slug}: links[${index}] must be an object`);
    }
    const record = entry as Record<string, unknown>;
    return {
      label: asString(record.label, `links[${index}].label`, slug),
      url: asString(record.url, `links[${index}].url`, slug),
    };
  });
}

function parseSignals(raw: unknown, slug: string): GameSignals | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object") throw new Error(`Neogrounds game ${slug}: signals must be an object`);
  const record = raw as Record<string, unknown>;
  const signals = {} as GameSignals;
  for (const key of SIGNAL_KEYS) {
    signals[key] = optionalNumberOrNull(record[key], `signals.${key}`, slug);
  }
  return signals;
}

function parsePopularity(raw: unknown, slug: string): GamePopularity | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object") throw new Error(`Neogrounds game ${slug}: popularity must be an object`);
  const record = raw as Record<string, unknown>;
  const score = optionalNumberOrNull(record.score, "popularity.score", slug);
  if (score === null) throw new Error(`Neogrounds game ${slug}: popularity.score must be a number`);
  inRange(score, 0, 100, "popularity.score", slug);
  const engagementNorm = optionalNumberOrNull(record.engagementNorm, "popularity.engagementNorm", slug);
  const velocityNorm = optionalNumberOrNull(record.velocityNorm, "popularity.velocityNorm", slug);
  const buzzQuality = optionalNumberOrNull(record.buzzQuality, "popularity.buzzQuality", slug);
  const craft = optionalNumberOrNull(record.craft, "popularity.craft", slug);
  if (engagementNorm === null || velocityNorm === null || buzzQuality === null || craft === null) {
    throw new Error(`Neogrounds game ${slug}: popularity norms must be numbers`);
  }
  return {
    score,
    engagementNorm,
    velocityNorm,
    buzzQuality,
    craft,
    craftWhy: asString(record.craftWhy, "popularity.craftWhy", slug),
  };
}

function parseBuzz(raw: unknown, slug: string): GameBuzz[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw new Error(`Neogrounds game ${slug}: buzz must be an array`);
  return raw.map((entry, index) => {
    if (!entry || typeof entry !== "object") {
      throw new Error(`Neogrounds game ${slug}: buzz[${index}] must be an object`);
    }
    const record = entry as Record<string, unknown>;
    const sentiment = record.sentiment;
    if (sentiment !== "pos" && sentiment !== "mixed" && sentiment !== "neg") {
      throw new Error(`Neogrounds game ${slug}: buzz[${index}].sentiment must be pos, mixed, or neg`);
    }
    return {
      quote: asString(record.quote, `buzz[${index}].quote`, slug),
      author: asString(record.author, `buzz[${index}].author`, slug),
      url: asString(record.url, `buzz[${index}].url`, slug),
      sentiment,
    };
  });
}

function parseScoutAspects(raw: unknown, slug: string): ScoutAspects | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object") throw new Error(`Neogrounds game ${slug}: scoutAspects must be an object`);
  const record = raw as Record<string, unknown>;
  const aspects = {} as ScoutAspects;
  for (const key of SCOUT_ASPECT_KEYS) {
    const value = optionalNumberOrNull(record[key], `scoutAspects.${key}`, slug);
    if (value === null || !Number.isInteger(value)) {
      throw new Error(`Neogrounds game ${slug}: scoutAspects.${key} must be an integer from 1 to 5`);
    }
    inRange(value, 1, 5, `scoutAspects.${key}`, slug);
    aspects[key] = value;
  }
  return aspects;
}

export function parseGame(raw: unknown, index: number): Game {
  if (!raw || typeof raw !== "object") {
    throw new Error(`Neogrounds games.json[${index}] must be an object`);
  }
  const record = raw as Record<string, unknown>;
  const slugHint = typeof record.slug === "string" ? record.slug : `#${index}`;
  const slug = asString(record.slug, "slug", slugHint);
  if (!SLUG_RE.test(slug) || RESERVED_SLUGS.has(slug)) {
    throw new Error(`Neogrounds game ${slug}: invalid or reserved slug`);
  }
  const status = record.status;
  if (status !== "live" && status !== "pending") {
    throw new Error(`Neogrounds game ${slug}: status must be 'live' or 'pending'`);
  }
  const addedAt = asString(record.addedAt, "addedAt", slug);
  if (Number.isNaN(Date.parse(addedAt))) {
    throw new Error(`Neogrounds game ${slug}: addedAt must be an ISO timestamp`);
  }
  const screenshot =
    typeof record.screenshot === "string" && record.screenshot.trim() ? record.screenshot.trim() : undefined;

  let category: GameCategory | undefined;
  if (record.category !== undefined) {
    if (record.category !== "space" && record.category !== "adjacent") {
      throw new Error(`Neogrounds game ${slug}: category must be 'space' or 'adjacent'`);
    }
    category = record.category;
  }

  const hook = record.hook === undefined ? undefined : asString(record.hook, "hook", slug);

  return {
    slug,
    title: asString(record.title, "title", slug),
    url: asString(record.url, "url", slug),
    creator: asString(record.creator, "creator", slug),
    creatorUrl: asString(record.creatorUrl, "creatorUrl", slug),
    description: asString(record.description, "description", slug),
    tags: asStringArray(record.tags, "tags", slug),
    tools: asStringArray(record.tools, "tools", slug),
    screenshot,
    addedAt,
    source: asString(record.source, "source", slug),
    status,
    category,
    firstSeenAt: optionalIso(record.firstSeenAt, "firstSeenAt", slug),
    verified: parseVerified(record.verified, slug),
    media: parseMedia(record.media, slug),
    links: parseLinks(record.links, slug),
    signals: parseSignals(record.signals, slug),
    popularity: parsePopularity(record.popularity, slug),
    buzz: parseBuzz(record.buzz, slug),
    scoutAspects: parseScoutAspects(record.scoutAspects, slug),
    hook,
  };
}

export function parseGameList(raw: unknown): Game[] {
  if (!Array.isArray(raw)) throw new Error("Neogrounds games.json must be an array");
  const games = raw.map((entry, index) => parseGame(entry, index));
  const seen = new Set<string>();
  for (const game of games) {
    if (seen.has(game.slug)) throw new Error(`Neogrounds duplicate slug: ${game.slug}`);
    seen.add(game.slug);
  }
  return games;
}

function isHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isScreenshotUrl(value: string): boolean {
  return value.startsWith("/") || isHttpsUrl(value);
}

/** Tiny catalog checks used by the validation script: unique kebab slugs, https URLs, score range. */
export function validateCatalog(games: Game[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const game of games) {
    if (!SLUG_RE.test(game.slug) || RESERVED_SLUGS.has(game.slug)) {
      errors.push(`${game.slug}: slug must be unique kebab-case`);
    }
    if (seen.has(game.slug)) errors.push(`${game.slug}: duplicate slug`);
    seen.add(game.slug);
    if (!isHttpsUrl(game.url)) errors.push(`${game.slug}: url must be https`);
    if (!isHttpsUrl(game.creatorUrl)) errors.push(`${game.slug}: creatorUrl must be https`);
    if (game.screenshot && !isScreenshotUrl(game.screenshot)) {
      errors.push(`${game.slug}: screenshot must be a site path or https URL`);
    }
    for (const item of game.media ?? []) {
      if (!isHttpsUrl(item.url)) errors.push(`${game.slug}: media url must be https (${item.url})`);
      if (!isHttpsUrl(item.from)) errors.push(`${game.slug}: media from must be https (${item.from})`);
    }
    for (const item of game.links ?? []) {
      if (!isHttpsUrl(item.url)) errors.push(`${game.slug}: link must be https (${item.url})`);
    }
    for (const item of game.buzz ?? []) {
      if (!isHttpsUrl(item.url)) errors.push(`${game.slug}: buzz url must be https (${item.url})`);
    }
    if (game.popularity && (game.popularity.score < 0 || game.popularity.score > 100)) {
      errors.push(`${game.slug}: popularity.score must be 0-100`);
    }
  }
  return errors;
}

const ALL_GAMES = parseGameList(rawGames);

export function getAllGames(): Game[] {
  return ALL_GAMES;
}

/** Live games in editorial order (the order of games.json). */
export function getLiveGames(): Game[] {
  return ALL_GAMES.filter((game) => game.status === "live");
}

export function getLiveGameBySlug(slug: string): Game | null {
  return getLiveGames().find((game) => game.slug === slug) ?? null;
}

export function getNewestLiveGames(): Game[] {
  return [...getLiveGames()].sort((a, b) => Date.parse(b.addedAt) - Date.parse(a.addedAt));
}

export function editorialIndex(slug: string): number {
  return getLiveGames().findIndex((game) => game.slug === slug);
}

export function isScoutGame(game: Game): boolean {
  return Boolean(game.popularity || game.hook || game.scoutAspects || game.firstSeenAt);
}

function utcDay(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

function byPopularityDesc(a: Game, b: Game): number {
  const scoreDiff = (b.popularity?.score ?? -1) - (a.popularity?.score ?? -1);
  if (scoreDiff !== 0) return scoreDiff;
  return Date.parse(b.addedAt) - Date.parse(a.addedAt);
}

/**
 * Live scout games for the Today strip.
 * Uses the UTC day of the latest live scout addedAt; if that set is empty, falls back to the last 7 days.
 */
export function getTodayLiveGames(now = new Date()): Game[] {
  const scout = getLiveGames().filter(isScoutGame);
  if (scout.length === 0) return [];
  const latest = scout.reduce((max, game) => (game.addedAt > max ? game.addedAt : max), scout[0].addedAt);
  const day = utcDay(latest);
  const sameDay = scout.filter((game) => utcDay(game.addedAt) === day).sort(byPopularityDesc);
  if (sameDay.length) return sameDay;
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  return scout.filter((game) => Date.parse(game.addedAt) >= weekAgo).sort(byPopularityDesc);
}

export function cardImageSrc(game: Game): string | undefined {
  if (game.screenshot) return game.screenshot;
  return game.media?.find((item) => item.type === "image" || item.type === "gif")?.url;
}

export function cardVideoSrc(game: Game): string | undefined {
  if (cardImageSrc(game)) return undefined;
  return game.media?.find((item) => item.type === "video")?.url;
}
