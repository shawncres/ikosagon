"use client";

import { useState } from "react";
import { MARK_WEDGES } from "@/lib/ikosagonMark";

/** The 20-sided mark. With onRoll it is a button that turns the shape; without it, a still picture. */
export function IkosagonMark({ onRoll }: { onRoll?: () => void }) {
  const [turn, setTurn] = useState(0);

  const mark = (
    <svg viewBox="0 0 200 200" className="h-56 w-56 md:h-72 md:w-72" aria-hidden>
      <g
        className="transition-transform duration-700 ease-out motion-reduce:transition-none"
        style={{ transform: `rotate(${turn * 126}deg)`, transformOrigin: "100px 100px" }}
      >
        {MARK_WEDGES.map((wedge) => (
          <polygon
            key={wedge.points}
            points={wedge.points}
            fill={wedge.fill}
            stroke="var(--background)"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        ))}
      </g>
    </svg>
  );

  if (!onRoll) return mark;

  return (
    <button
      type="button"
      aria-label="Roll the icosagon to show the next headline"
      onClick={() => {
        setTurn((current) => current + 1);
        onRoll();
      }}
      className="block cursor-pointer rounded-full transition-transform hover:scale-[1.03] motion-reduce:transform-none"
    >
      {mark}
    </button>
  );
}
