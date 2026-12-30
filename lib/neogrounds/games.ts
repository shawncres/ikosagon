import rawGames from "@/data/neogrounds/games.json";

export type GameStatus = "live" | "pending";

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
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_SLUGS = new Set(["rate"]);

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
