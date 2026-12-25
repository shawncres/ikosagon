"use client";

import { Moon, Sun } from "lucide-react";
import { setNightMode, useNightMode } from "@/lib/theme";

/** Header switch between Sunny Workshop (Light, default) and the old black/teal Night mode. */
export function ThemeToggle() {
  const night = useNightMode();

  return (
    <button
      type="button"
      onClick={() => setNightMode(!night)}
      aria-pressed={night}
      aria-label="Night mode"
      title={night ? "Switch to light mode" : "Switch to night mode"}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-control px-2.5 text-xs text-soft transition-colors hover:border-accent hover:text-accent"
    >
      {night ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
      <span className="hidden sm:inline">{night ? "Light" : "Night"}</span>
    </button>
  );
}
