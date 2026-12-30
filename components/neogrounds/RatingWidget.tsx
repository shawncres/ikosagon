"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { ASPECTS, type AspectId } from "@/lib/neogrounds/aspects";

export type AspectView = {
  count: number;
  display: string;
};

type Props = {
  slug: string;
  enabled: boolean;
  aspects: Record<AspectId, AspectView>;
  yours: Partial<Record<AspectId, number>>;
};

export function RatingWidget({ slug, enabled, aspects, yours }: Props) {
  const [scores, setScores] = useState(aspects);
  const [mine, setMine] = useState(yours);
  const [busy, setBusy] = useState<AspectId | null>(null);
  const [message, setMessage] = useState("");

  const rows = useMemo(() => ASPECTS, []);

  async function rate(aspect: AspectId, score: number) {
    if (!enabled || busy) return;
    setBusy(aspect);
    setMessage("");
    try {
      const response = await fetch("/neogrounds/rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, aspect, score }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        display?: string;
        count?: number;
      };
      if (!response.ok || !data.ok) {
        setMessage(data.error || "Could not save that rating.");
        return;
      }
      setMine((current) => ({ ...current, [aspect]: score }));
      setScores((current) => ({
        ...current,
        [aspect]: { count: data.count ?? current[aspect].count, display: data.display ?? current[aspect].display },
      }));
      setMessage("Rating saved.");
    } catch {
      setMessage("Could not save that rating.");
    } finally {
      setBusy(null);
    }
  }

  function onScaleKey(event: KeyboardEvent<HTMLDivElement>, aspect: AspectId) {
    if (!enabled) return;
    const current = mine[aspect] ?? 0;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      void rate(aspect, Math.min(5, Math.max(1, current + 1 || 1)));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      void rate(aspect, Math.min(5, Math.max(1, (current || 2) - 1)));
    } else if (/^[1-5]$/.test(event.key)) {
      event.preventDefault();
      void rate(aspect, Number(event.key));
    }
  }

  return (
    <section className="ng-frame ng-rating" style={{ padding: "1rem 1.05rem 1.15rem" }} aria-labelledby="rate-heading">
      <h2 id="rate-heading" className="ng-title" style={{ fontSize: "1.05rem", margin: 0 }}>
        Rate the aspects
      </h2>
      {!enabled ? (
        <p className="ng-score" role="status">
          Ratings open soon
        </p>
      ) : (
        <p className="ng-muted" style={{ margin: 0 }}>
          Score each aspect from 1 to 5. A new vote replaces your earlier one.
        </p>
      )}
      {rows.map((aspect) => {
        const view = scores[aspect.id];
        const selected = mine[aspect.id];
        return (
          <fieldset key={aspect.id} className="ng-aspect-row" disabled={!enabled || busy === aspect.id}>
            <legend className="ng-kicker">{aspect.label}</legend>
            <div className="ng-soft" style={{ fontSize: "0.9rem" }}>
              Average: <span className="ng-score">{enabled ? view.display : "needs votes"}</span>
              {enabled ? ` · ${view.count} ${view.count === 1 ? "vote" : "votes"}` : null}
            </div>
            <div
              className="ng-scale"
              role="radiogroup"
              aria-label={`${aspect.label} rating, 1 to 5`}
              onKeyDown={(event) => onScaleKey(event, aspect.id)}
            >
              {[1, 2, 3, 4, 5].map((score) => (
                <button
                  key={score}
                  type="button"
                  role="radio"
                  aria-checked={selected === score}
                  aria-label={`${aspect.label}: ${score} of 5`}
                  disabled={!enabled || busy !== null}
                  onClick={() => void rate(aspect.id, score)}
                >
                  {score}
                </button>
              ))}
            </div>
          </fieldset>
        );
      })}
      {message ? (
        <p className="ng-muted" role="status">
          {message}
        </p>
      ) : null}
    </section>
  );
}
