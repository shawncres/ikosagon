/** Geometry for the 20-sided Ikosagon mark, shared by the hero, favicon and share image. viewBox: 0 0 200 200. */
export const MARK_COLORS = ["#0b6e63", "#ffc83d", "#f28b6b", "#bfe3d6"] as const;

const point = (i: number, r: number) => {
  const a = ((i * 18 - 99) * Math.PI) / 180;
  return `${(100 + r * Math.cos(a)).toFixed(2)},${(100 + r * Math.sin(a)).toFixed(2)}`;
};

export const MARK_WEDGES = Array.from({ length: 20 }, (_, i) => ({
  points: `${point(i, 96)} ${point(i + 1, 96)} ${point(i + 1, 52)} ${point(i, 52)}`,
  fill: MARK_COLORS[i % MARK_COLORS.length],
}));
