"use client";

import { useSyncExternalStore } from "react";

/** Saved theme choice. Absent or anything other than "dark" means Light (Sunny Workshop). */
export const THEME_KEY = "ikosagon-theme";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function getSnapshot() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

/** True while Night mode is active. Server and hydration snapshot is Light, so markup always matches. */
export function useNightMode() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}

export function setNightMode(dark: boolean) {
  const root = document.documentElement;
  if (dark) root.setAttribute("data-theme", "dark");
  else root.removeAttribute("data-theme");
  try {
    localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
  } catch {
    // Storage blocked: the choice still applies for this page view.
  }
}
