import { BuzzQuotes } from "@/components/neogrounds/BuzzQuotes";
import { GameShot } from "@/components/neogrounds/GameShot";
import { HoverVideo } from "@/components/neogrounds/HoverVideo";
import { ScoutAspectBars } from "@/components/neogrounds/ScoutAspectBars";
import type { Game } from "@/lib/neogrounds/games";

export function GameScoutDetails({ game }: { game: Game }) {
  const media = game.media ?? [];
  const links = game.links ?? [];
  const hasScout = Boolean(media.length || links.length || game.buzz?.length || game.scoutAspects || game.hook);
  if (!hasScout) return null;

  return (
    <section className="ng-section" aria-labelledby="scout-heading">
      <h2 id="scout-heading" className="ng-title">
        Scout notes
      </h2>
      {game.hook ? <p className="ng-soft">{game.hook}</p> : null}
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
      {links.length ? (
        <div className="ng-today-actions" style={{ marginTop: "0.8rem" }}>
          {links.map((link) => (
            <a key={link.url} className="ng-chip" href={link.url} target="_blank" rel="noopener noreferrer">
              {link.label}
            </a>
          ))}
        </div>
      ) : null}
      {media.length ? (
        <div className="ng-media-grid">
          {media.map((item) =>
            item.type === "video" ? (
              <HoverVideo key={item.url} src={item.url} title={game.title} />
            ) : (
              <GameShot key={item.url} src={item.url} title={game.title} />
            ),
          )}
        </div>
      ) : null}
      <BuzzQuotes buzz={game.buzz} />
      {game.scoutAspects ? <ScoutAspectBars aspects={game.scoutAspects} /> : null}
    </section>
  );
}
