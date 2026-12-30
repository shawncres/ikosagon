import type { ScoutAspects } from "@/lib/neogrounds/games";

const LABELS: { key: keyof ScoutAspects; label: string }[] = [
  { key: "core", label: "Core" },
  { key: "feel", label: "Feel" },
  { key: "visuals", label: "Visuals" },
  { key: "audio", label: "Audio" },
  { key: "story", label: "Story" },
  { key: "ui", label: "UI" },
  { key: "novelty", label: "Novelty" },
];

export function ScoutAspectBars({ aspects }: { aspects: ScoutAspects }) {
  return (
    <div className="ng-scout">
      <p className="ng-kicker">Scout estimate</p>
      <ul className="ng-scout-bars">
        {LABELS.map(({ key, label }) => {
          const value = aspects[key];
          return (
            <li key={key}>
              <span>{label}</span>
              <span className="ng-scout-track" aria-hidden="true">
                <span className="ng-scout-fill" style={{ width: `${(value / 5) * 100}%` }} />
              </span>
              <span className="ng-score">{value}/5</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
