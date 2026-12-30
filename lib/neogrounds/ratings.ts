import {
  MAX_SCORE,
  MIN_SCORE,
  MIN_VOTES_TO_SHOW,
  isAspectId,
  type AspectId,
} from "@/lib/neogrounds/aspects";
import { editorialIndex, type Game } from "@/lib/neogrounds/games";

export type Aggregate = {
  sum: number;
  count: number;
};

export type AspectScore = {
  aspect: AspectId;
  sum: number;
  count: number;
  average: number | null;
  visible: boolean;
};

export type RatingInput = {
  slug: string;
  aspect: AspectId;
  score: number;
};

export type ValidationOk = { ok: true; value: RatingInput };
export type ValidationErr = { ok: false; error: string };
export type ValidationResult = ValidationOk | ValidationErr;

export function emptyAggregate(): Aggregate {
  return { sum: 0, count: 0 };
}

export function averageOf(aggregate: Aggregate): number | null {
  if (aggregate.count <= 0) return null;
  return aggregate.sum / aggregate.count;
}

export function isAverageVisible(aggregate: Aggregate): boolean {
  return aggregate.count >= MIN_VOTES_TO_SHOW && aggregate.count > 0;
}

export function formatAverage(aggregate: Aggregate): string {
  if (!isAverageVisible(aggregate)) return "needs votes";
  const average = averageOf(aggregate);
  return average === null ? "needs votes" : average.toFixed(2);
}

/** Apply a first vote or a re-rate. A re-rate replaces the previous score and leaves count unchanged. */
export function applyVote(aggregate: Aggregate, nextScore: number, previousScore: number | null): Aggregate {
  if (!Number.isInteger(nextScore) || nextScore < MIN_SCORE || nextScore > MAX_SCORE) {
    throw new Error("Score must be an integer from 1 to 5");
  }
  if (previousScore === null) {
    return { sum: aggregate.sum + nextScore, count: aggregate.count + 1 };
  }
  if (!Number.isInteger(previousScore) || previousScore < MIN_SCORE || previousScore > MAX_SCORE) {
    throw new Error("Previous score must be an integer from 1 to 5");
  }
  return { sum: aggregate.sum - previousScore + nextScore, count: aggregate.count };
}

export function validateRatingInput(
  body: unknown,
  liveSlugs: ReadonlySet<string>,
): ValidationResult {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "JSON body required." };
  }
  const record = body as Record<string, unknown>;
  const slug = record.slug;
  const aspect = record.aspect;
  const score = record.score;

  if (typeof slug !== "string" || !liveSlugs.has(slug)) {
    return { ok: false, error: "Unknown or unlisted game." };
  }
  if (!isAspectId(aspect)) {
    return { ok: false, error: "Unknown aspect." };
  }
  if (typeof score !== "number" || !Number.isInteger(score) || score < MIN_SCORE || score > MAX_SCORE) {
    return { ok: false, error: "Score must be an integer from 1 to 5." };
  }
  return { ok: true, value: { slug, aspect, score } };
}

export function scoreFromAggregate(aspect: AspectId, aggregate: Aggregate): AspectScore {
  return {
    aspect,
    sum: aggregate.sum,
    count: aggregate.count,
    average: averageOf(aggregate),
    visible: isAverageVisible(aggregate),
  };
}

export type RankedGame = {
  game: Game;
  aggregate: Aggregate;
  average: number | null;
  visible: boolean;
};

function compareEditorial(a: Game, b: Game): number {
  return editorialIndex(a.slug) - editorialIndex(b.slug);
}

/**
 * Rank live games for one aspect.
 * With ratings off, editorial order wins.
 * With ratings on, games that meet the vote floor sort by average, then vote count, then editorial order.
 * Games below the floor follow in editorial order.
 */
export function rankGamesForAspect(
  games: Game[],
  aggregates: Record<string, Aggregate>,
  ratingsEnabled: boolean,
): RankedGame[] {
  const rows = games.map((game) => {
    const aggregate = aggregates[game.slug] ?? emptyAggregate();
    return {
      game,
      aggregate,
      average: averageOf(aggregate),
      visible: ratingsEnabled && isAverageVisible(aggregate),
    };
  });

  if (!ratingsEnabled) {
    return rows.sort((a, b) => compareEditorial(a.game, b.game));
  }

  return rows.sort((a, b) => {
    if (a.visible !== b.visible) return a.visible ? -1 : 1;
    if (a.visible && b.visible) {
      const avgDiff = (b.average ?? 0) - (a.average ?? 0);
      if (avgDiff !== 0) return avgDiff;
      const countDiff = b.aggregate.count - a.aggregate.count;
      if (countDiff !== 0) return countDiff;
    }
    return compareEditorial(a.game, b.game);
  });
}

export type OverallScore = {
  average: number | null;
  count: number;
  visible: boolean;
};

/** Mean of aspect averages that already meet the vote floor. */
export function overallScore(aspectAggregates: Aggregate[]): OverallScore {
  const visible = aspectAggregates.filter(isAverageVisible);
  const count = aspectAggregates.reduce((total, aggregate) => total + aggregate.count, 0);
  if (visible.length === 0) return { average: null, count, visible: false };
  const averages = visible.map((aggregate) => aggregate.sum / aggregate.count);
  const average = averages.reduce((total, value) => total + value, 0) / averages.length;
  return { average, count, visible: true };
}

export function formatOverall(score: OverallScore): string {
  if (!score.visible || score.average === null) return "needs votes";
  return score.average.toFixed(2);
}

export function rankGamesOverall(
  games: Game[],
  byGame: Record<string, Record<AspectId, Aggregate>>,
  aspects: readonly AspectId[],
  ratingsEnabled: boolean,
): RankedGame[] {
  const rows = games.map((game) => {
    const perAspect = aspects.map((aspect) => byGame[game.slug]?.[aspect] ?? emptyAggregate());
    const overall = ratingsEnabled ? overallScore(perAspect) : { average: null, count: 0, visible: false };
    return {
      game,
      aggregate: { sum: (overall.average ?? 0) * Math.max(overall.count, 1), count: overall.count },
      average: overall.average,
      visible: overall.visible,
    };
  });

  if (!ratingsEnabled) {
    return rows.sort((a, b) => compareEditorial(a.game, b.game));
  }

  return rows.sort((a, b) => {
    if (a.visible !== b.visible) return a.visible ? -1 : 1;
    if (a.visible && b.visible) {
      const avgDiff = (b.average ?? 0) - (a.average ?? 0);
      if (avgDiff !== 0) return avgDiff;
      const countDiff = b.aggregate.count - a.aggregate.count;
      if (countDiff !== 0) return countDiff;
    }
    return compareEditorial(a.game, b.game);
  });
}

export function topGameForAspect(ranked: RankedGame[]): RankedGame | null {
  return ranked[0] ?? null;
}
