import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { GameMedia } from "@/components/neogrounds/GameMedia";
import { GameScoutDetails } from "@/components/neogrounds/GameScoutDetails";
import { RatingWidget } from "@/components/neogrounds/RatingWidget";
import { ASPECT_IDS } from "@/lib/neogrounds/aspects";
import { getLiveGameBySlug, getLiveGames } from "@/lib/neogrounds/games";
import { formatAverage } from "@/lib/neogrounds/ratings";
import { ANON_COOKIE, loadGameAggregates, loadVotesForAnon, readAnonId } from "@/lib/neogrounds/store";

type Params = { slug: string };

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return getLiveGames().map((game) => ({ slug: game.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { slug } = await params;
  const game = getLiveGameBySlug(slug);
  if (!game) return {};
  const url = `/neogrounds/${game.slug}`;
  const image = `/neogrounds/${game.slug}/opengraph-image`;
  return {
    title: game.title,
    description: game.description,
    alternates: { canonical: url },
    openGraph: {
      title: `${game.title} | Neogrounds`,
      description: game.description,
      url,
      siteName: "Ikosagon",
      type: "website",
      images: [{ url: image }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${game.title} | Neogrounds`,
      description: game.description,
      images: [image],
    },
  };
}

export default async function NeogroundsGamePage({ params }: { params: Promise<Params> }) {
  const { slug } = await params;
  const game = getLiveGameBySlug(slug);
  if (!game) notFound();

  const jar = await cookies();
  const anonId = readAnonId(jar.get(ANON_COOKIE)?.value);
  const [{ enabled, aspects }, yours] = await Promise.all([
    loadGameAggregates(game.slug),
    loadVotesForAnon(anonId, game.slug),
  ]);

  const aspectViews = Object.fromEntries(
    ASPECT_IDS.map((aspect) => [
      aspect,
      { count: aspects[aspect].count, display: formatAverage(aspects[aspect]) },
    ]),
  ) as Record<(typeof ASPECT_IDS)[number], { count: number; display: string }>;

  return (
    <div className="ng-shell">
      <Link className="ng-back" href="/neogrounds">
        ← Neogrounds
      </Link>
      <article className="ng-game-head">
        <div className="ng-frame" style={{ padding: "1.15rem" }}>
          <p className="ng-kicker">Live catalog</p>
          <h1 className="ng-title" style={{ fontSize: "clamp(1.8rem, 4vw, 2.8rem)", margin: "0.4rem 0 0.6rem" }}>
            {game.title}
          </h1>
          <p className="ng-soft">{game.description}</p>
          <p>
            Credit:{" "}
            <a href={game.creatorUrl} rel="noopener noreferrer" target="_blank" style={{ color: "var(--ng-cyan)" }}>
              {game.creator}
            </a>
          </p>
          <p className="ng-muted" style={{ fontSize: "0.88rem" }}>
            Found via {game.source}
          </p>
          {game.tools.length ? (
            <p className="ng-soft">
              Tools: {game.tools.join(", ")}
            </p>
          ) : null}
          <div className="ng-tags" style={{ margin: "0.7rem 0 1rem" }}>
            {game.tags.map((tag) => (
              <span key={tag} className="ng-tag">
                {tag}
              </span>
            ))}
          </div>
          <a className="ng-btn ng-btn-solid" href={game.url} target="_blank" rel="noopener noreferrer">
            Play
          </a>
        </div>
        <GameMedia game={game} />
      </article>

      <GameScoutDetails game={game} />

      <div style={{ marginTop: "1.2rem" }}>
        <RatingWidget slug={game.slug} enabled={enabled} aspects={aspectViews} yours={yours} />
      </div>
    </div>
  );
}
