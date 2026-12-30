import Link from "next/link";
import { BuzzQuotes } from "@/components/neogrounds/BuzzQuotes";
import { GameMedia } from "@/components/neogrounds/GameMedia";
import { ScoutAspectBars } from "@/components/neogrounds/ScoutAspectBars";
import type { Game } from "@/lib/neogrounds/games";

export function TodayStrip({ games }: { games: Game[] }) {
  if (games.length === 0) return null;

  return (
    <section className="ng-section" aria-labelledby="today-heading">
      <h2 id="today-heading" className="ng-title">
        Today
      </h2>
      <p className="ng-soft" style={{ marginTop: 0 }}>
        Latest scout batch, ranked by popularity score. Scout estimates stay separate from public aspect ratings.
      </p>
      <div className="ng-today">
        {games.map((game) => (
          <article key={game.slug} className="ng-frame ng-today-card">
            <GameMedia game={game} />
            <div className="ng-today-body">
              <div className="ng-today-top">
                <h3>
                  <Link href={`/neogrounds/${game.slug}`}>{game.title}</Link>
                </h3>
                {game.popularity ? (
                  <details className="ng-pop">
                    <summary className="ng-pop-badge" title={game.popularity.craftWhy}>
                      Popularity {game.popularity.score}
                    </summary>
                    <div className="ng-pop-panel">
                      <p>engagementNorm {game.popularity.engagementNorm}</p>
                      <p>velocityNorm {game.popularity.velocityNorm}</p>
                      <p>buzzQuality {game.popularity.buzzQuality}</p>
                      <p>craft {game.popularity.craft}</p>
                      <p>{game.popularity.craftWhy}</p>
                    </div>
                  </details>
                ) : null}
              </div>
              <p className="ng-muted" style={{ margin: "0.2rem 0 0.5rem" }}>
                <a href={game.creatorUrl} target="_blank" rel="noopener noreferrer">
                  {game.creator}
                </a>
              </p>
              {game.hook ? <p className="ng-soft">{game.hook}</p> : <p className="ng-soft">{game.description}</p>}
              <div className="ng-today-actions">
                <a className="ng-btn ng-btn-solid" href={game.url} target="_blank" rel="noopener noreferrer">
                  Play
                </a>
                {(game.links ?? [])
                  .filter((link) => link.url !== game.url)
                  .map((link) => (
                    <a key={link.url} className="ng-chip" href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.label}
                    </a>
                  ))}
              </div>
              <BuzzQuotes buzz={game.buzz} />
              {game.scoutAspects ? <ScoutAspectBars aspects={game.scoutAspects} /> : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
