export const ASPECTS = [
  { id: "core-mechanic", label: "Core mechanic" },
  { id: "game-feel", label: "Game feel" },
  { id: "visuals", label: "Visuals" },
  { id: "audio", label: "Audio" },
  { id: "story-world", label: "Story/World" },
  { id: "ui-ux", label: "UI/UX" },
  { id: "novelty", label: "Novelty" },
] as const;

export type AspectId = (typeof ASPECTS)[number]["id"];

export const ASPECT_IDS: readonly AspectId[] = ASPECTS.map((aspect) => aspect.id);

export const MIN_VOTES_TO_SHOW = 3;
export const MIN_SCORE = 1;
export const MAX_SCORE = 5;
export const RATE_LIMIT_MAX = 30;
export const RATE_LIMIT_WINDOW_SEC = 10 * 60;
export const ANON_COOKIE = "ng_aid";

export function isAspectId(value: unknown): value is AspectId {
  return typeof value === "string" && (ASPECT_IDS as readonly string[]).includes(value);
}

export function aspectLabel(id: AspectId): string {
  return ASPECTS.find((aspect) => aspect.id === id)?.label ?? id;
}
