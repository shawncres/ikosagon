"use client";

import Link from "next/link";
import { useId, useState, type KeyboardEvent } from "react";

export type LeaderboardRow = {
  slug: string;
  title: string;
  creator: string;
  display: string;
  count: number;
};

export type LeaderboardTab = {
  id: string;
  label: string;
  rows: LeaderboardRow[];
};

export function LeaderboardTabs({ tabs, ratingsEnabled }: { tabs: LeaderboardTab[]; ratingsEnabled: boolean }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "overall");
  const baseId = useId();
  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((tab) => tab.id === active);
    if (index < 0) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      const next = tabs[(index + delta + tabs.length) % tabs.length];
      setActive(next.id);
      document.getElementById(`${baseId}-${next.id}`)?.focus();
    }
  }

  if (!current) return null;

  return (
    <div>
      <div className="ng-tabs" role="tablist" aria-label="Leaderboard aspects" onKeyDown={onKeyDown}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            id={`${baseId}-${tab.id}`}
            className="ng-tab"
            type="button"
            role="tab"
            aria-selected={tab.id === current.id}
            aria-controls={`${baseId}-panel`}
            tabIndex={tab.id === current.id ? 0 : -1}
            onClick={() => setActive(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div
        className="ng-frame"
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-${current.id}`}
        style={{ padding: "0.4rem 0.7rem 0.8rem" }}
      >
        <p className="ng-muted" style={{ margin: "0.6rem 0.2rem 0.2rem", fontSize: "0.85rem" }}>
          {ratingsEnabled
            ? "Averages appear after 3 votes. Until then a row reads needs votes."
            : "Ratings open soon. This board follows the editorial catalog order."}
        </p>
        <table className="ng-table">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Game</th>
              <th scope="col">Score</th>
              <th scope="col">Votes</th>
            </tr>
          </thead>
          <tbody>
            {current.rows.map((row, index) => (
              <tr key={row.slug}>
                <td>{index + 1}</td>
                <td>
                  <Link href={`/neogrounds/${row.slug}`}>{row.title}</Link>
                  <div className="ng-muted" style={{ fontSize: "0.8rem" }}>
                    {row.creator}
                  </div>
                </td>
                <td className="ng-score">{row.display}</td>
                <td>{ratingsEnabled ? row.count : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
