import type { Metadata } from "next";
import Link from "next/link";
import { LeaderboardTabs, type LeaderboardTab } from "@/components/neogrounds/LeaderboardTabs";
import { GameShot } from "@/components/neogrounds/GameShot";
import { TodayStrip } from "@/components/neogrounds/TodayStrip";
import { ASPECTS, ASPECT_IDS } from "@/lib/neogrounds/aspects";
import { getLiveGames, getNewestLiveGames, getTodayLiveGames } from "@/lib/neogrounds/games";
import {
  formatAverage,
  formatOverall,
  overallScore,
  rankGamesForAspect,
  rankGamesOverall,
  topGameForAspect,
} from "@/lib/neogrounds/ratings";
import { loadAllAggregates } from "@/lib/neogrounds/store";

const TITLE = "Neogrounds";
const DESCRIPTION =
  "THE ULTIMATE GAME FOR A BROWSER. Rate the pieces. Crown the best. Build the ultimate game together.";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/neogrounds" },
  openGraph: {
    title: `${TITLE} | Ikosagon`,
    description: DESCRIPTION,
    url: "/neogrounds",
    siteName: "Ikosagon",
    type: "website",
    images: [{ url: "/neogrounds/opengraph-image" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${TITLE} | Ikosagon`,
    description: DESCRIPTION,
    images: ["/neogrounds/opengraph-image"],
  },
};

const APPLY_MAIL =
  "mailto:shawn@ikosagon.com?subject=" +
  encodeURIComponent("Neogrounds: Apply to lead an aspect / join a crew");
const CLAIM_MAIL =
  "mailto:shawn@ikosagon.com?subject=" + encodeURIComponent("Neogrounds: removal or claim request");

export default async function NeogroundsPage() {
  const games = getLiveGames();
  const newest = getNewestLiveGames();
  const today = getTodayLiveGames();
  const { enabled, byGame } = await loadAllAggregates();

  const aspectBoards = ASPECTS.map((aspect) => {
    const aggregates = Object.fromEntries(
      games.map((game) => [game.slug, byGame[game.slug]?.[aspect.id] ?? { sum: 0, count: 0 }]),
    );
    const ranked = rankGamesForAspect(games, aggregates, enabled);
    return { aspect, ranked, top: topGameForAspect(ranked) };
  });

  const overall = rankGamesOverall(games, byGame, ASPECT_IDS, enabled);

  const tabs: LeaderboardTab[] = [
    ...aspectBoards.map(({ aspect, ranked }) => ({
      id: aspect.id,
      label: aspect.label,
      rows: ranked.map((row) => ({
        slug: row.game.slug,
        title: row.game.title,
        creator: row.game.creator,
        display: enabled ? formatAverage(row.aggregate) : "editorial",
        count: row.aggregate.count,
      })),
    })),
    {
      id: "overall",
      label: "Overall",
      rows: overall.map((row) => {
        const perAspect = ASPECT_IDS.map((aspect) => byGame[row.game.slug]?.[aspect] ?? { sum: 0, count: 0 });
        const score = overallScore(perAspect);
        return {
          slug: row.game.slug,
          title: row.game.title,
          creator: row.game.creator,
          display: enabled ? formatOverall(score) : "editorial",
          count: score.count,
        };
      }),
    },
  ];

  return (
    <div className="ng-shell">
      <header className="ng-frame ng-hero">
        <p className="ng-kicker">Neogrounds · crowd hub</p>
        <h1 className="ng-title">THE ULTIMATE GAME FOR A BROWSER</h1>
        <p className="ng-pitch">Rate the pieces. Crown the best. Build the ultimate game together.</p>
      </header>

      <section className="ng-section" aria-labelledby="ultimate-heading">
        <h2 id="ultimate-heading" className="ng-title">
          The Ultimate Game
        </h2>
        <p className="ng-soft" style={{ marginTop: 0 }}>
          Each tile is the current top-rated game for that aspect. Those mechanics become the target for one
          community-built space game, with one lead person per aspect.
        </p>
        <div className="ng-grid-aspects">
          {aspectBoards.map(({ aspect, top }) => (
            <article key={aspect.id} className="ng-frame ng-tile">
              <p className="ng-kicker">{aspect.label}</p>
              {top ? (
                <>
                  <h3>
                    <Link href={`/neogrounds/${top.game.slug}`}>{top.game.title}</Link>
                  </h3>
                  <p className="ng-score" style={{ margin: 0 }}>
                    {enabled ? formatAverage(top.aggregate) : "Awaiting ratings"}
                    {enabled ? ` · ${top.aggregate.count} votes` : ""}
                  </p>
                  <p className="ng-muted" style={{ margin: "0.35rem 0 0", fontSize: "0.88rem" }}>
                    {top.game.creator}
                  </p>
                </>
              ) : (
                <p className="ng-muted">No live games yet.</p>
              )}
              <p className="ng-lead">
                Aspect lead: OPEN,{" "}
                <a href={APPLY_MAIL} style={{ color: "var(--ng-cyan)" }}>
                  apply
                </a>
              </p>
            </article>
          ))}
        </div>
      </section>

      <TodayStrip games={today} />

      <section className="ng-section" aria-labelledby="boards-heading">
        <h2 id="boards-heading" className="ng-title">
          Leaderboards
        </h2>
        <LeaderboardTabs tabs={tabs} ratingsEnabled={enabled} />
      </section>

      <section className="ng-section" aria-labelledby="newest-heading">
        <h2 id="newest-heading" className="ng-title">
          Newest arrivals
        </h2>
        <div className="ng-cards">
          {newest.map((game) => (
            <article key={game.slug} className="ng-frame ng-card">
              <GameShot src={game.screenshot} title={game.title} />
              <div>
                <p className="ng-kicker">{game.addedAt.slice(0, 10)}</p>
                <h3 style={{ margin: "0.25rem 0" }}>
                  <Link href={`/neogrounds/${game.slug}`}>{game.title}</Link>
                </h3>
                <p className="ng-soft" style={{ margin: "0 0 0.5rem" }}>
                  {game.description}
                </p>
                <p className="ng-muted" style={{ margin: 0, fontSize: "0.88rem" }}>
                  {game.creator}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="ng-section" aria-labelledby="crews-heading">
        <h2 id="crews-heading" className="ng-title">
          Crews forming
        </h2>
        <div className="ng-frame" style={{ padding: "1.1rem 1.15rem" }}>
          <p className="ng-soft" style={{ marginTop: 0 }}>
            Crews form around aspects. One lead holds Core mechanic, another holds Audio, and so on. The
            Ultimate Game is a space game assembled from the crowned pieces. v1 is the board and the ratings;
            crew tools come next.
          </p>
          <a className="ng-btn ng-btn-solid" href={APPLY_MAIL}>
            Apply to lead an aspect / join a crew
          </a>
        </div>
      </section>

      <section className="ng-section" aria-labelledby="how-heading">
        <h2 id="how-heading" className="ng-title">
          How it works
        </h2>
        <div className="ng-how">
          <article className="ng-frame">
            <p className="ng-kicker">01</p>
            <h3>Play and rate</h3>
            <p className="ng-soft">Open a game on its own site. Score each aspect from 1 to 5.</p>
          </article>
          <article className="ng-frame">
            <p className="ng-kicker">02</p>
            <h3>Crown the best</h3>
            <p className="ng-soft">The top-rated game in each aspect becomes the target for that piece.</p>
          </article>
          <article className="ng-frame">
            <p className="ng-kicker">03</p>
            <h3>Build together</h3>
            <p className="ng-soft">Aspect leads and crews build one Ultimate Game from those crowned targets.</p>
          </article>
        </div>
        <div className="ng-frame" style={{ marginTop: "0.9rem", padding: "1rem 1.1rem" }}>
          <p className="ng-soft" style={{ margin: 0 }}>
            We link to and credit every game. Mechanics inspire us; we never copy code, art or audio. Creators
            can request removal or claim their page any time.{" "}
            <a href={CLAIM_MAIL} style={{ color: "var(--ng-cyan)" }}>
              Mail Shawn
            </a>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
