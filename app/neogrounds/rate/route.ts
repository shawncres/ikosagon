import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ASPECT_IDS, isAspectId } from "@/lib/neogrounds/aspects";
import { getLiveGameBySlug, getLiveGames } from "@/lib/neogrounds/games";
import { formatAverage, validateRatingInput } from "@/lib/neogrounds/ratings";
import {
  ANON_COOKIE,
  anonCookieOptions,
  loadGameAggregates,
  loadVotesForAnon,
  newAnonId,
  readAnonId,
  submitRating,
} from "@/lib/neogrounds/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

async function ensureAnonId(): Promise<string> {
  const jar = await cookies();
  const existing = readAnonId(jar.get(ANON_COOKIE)?.value);
  if (existing) return existing;
  const created = newAnonId();
  jar.set(ANON_COOKIE, created, anonCookieOptions());
  return created;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const game = getLiveGameBySlug(slug);
  if (!game) {
    return NextResponse.json({ ok: false, error: "Unknown or unlisted game." }, { status: 404 });
  }

  const anonId = await ensureAnonId();
  const [{ enabled, aspects }, yours] = await Promise.all([
    loadGameAggregates(slug),
    loadVotesForAnon(anonId, slug),
  ]);

  return NextResponse.json({
    ok: true,
    enabled,
    slug,
    aspects: Object.fromEntries(
      ASPECT_IDS.map((aspect) => {
        const aggregate = aspects[aspect];
        return [
          aspect,
          {
            count: aggregate.count,
            average: aggregate.count > 0 ? aggregate.sum / aggregate.count : null,
            display: formatAverage(aggregate),
          },
        ];
      }),
    ),
    yours,
  });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "JSON body required." }, { status: 400 });
  }

  const liveSlugs = new Set(getLiveGames().map((game) => game.slug));
  const parsed = validateRatingInput(body, liveSlugs);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  if (!isAspectId(parsed.value.aspect)) {
    return NextResponse.json({ ok: false, error: "Unknown aspect." }, { status: 400 });
  }

  const anonId = await ensureAnonId();
  const result = await submitRating({
    slug: parsed.value.slug,
    aspect: parsed.value.aspect,
    score: parsed.value.score,
    anonId,
    ip: clientIp(request),
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }

  return NextResponse.json({
    ok: true,
    slug: parsed.value.slug,
    aspect: parsed.value.aspect,
    score: parsed.value.score,
    replaced: result.replaced,
    count: result.aggregate.count,
    average: result.aggregate.count > 0 ? result.aggregate.sum / result.aggregate.count : null,
    display: formatAverage(result.aggregate),
  });
}
