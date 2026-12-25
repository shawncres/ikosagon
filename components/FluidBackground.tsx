"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type WebGLFluidEnhanced from "webgl-fluid-enhanced";
import { useNightMode } from "@/lib/theme";

/** Brand dyes from the old dark theme: teal, grey, near-white. */
const BRAND_PALETTE = ["#2bffe8", "#9ca3af", "#fafafa"] as const;

function subscribeReducedMotion(onChange: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Same gating as the original smoke: desktop widths, motion allowed, more than 4 cores. */
function canMountFluid() {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (window.innerWidth < 768) return false;
  if ((navigator.hardwareConcurrency ?? 0) > 0 && navigator.hardwareConcurrency <= 4) return false;
  return true;
}

function pinInnerLayer(el: HTMLDivElement) {
  // webgl-fluid-enhanced sets position:relative on its container; keep it filling the fixed shell.
  el.style.position = "absolute";
  el.style.inset = "0";
  el.style.width = "100%";
  el.style.height = "100%";
  el.style.margin = "0";
  el.style.overflow = "hidden";
}

/** The original animated smoke. Only mounted in Night mode; unmounting runs the cleanup below. */
function NightSmoke() {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => true);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const sync = () => setEnabled(canMountFluid());
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    if (!enabled || prefersReducedMotion) return;
    const el = containerRef.current;
    if (!el) return;

    let disposed = false;
    let fluid: WebGLFluidEnhanced | null = null;
    let lastX = 0;
    let lastY = 0;
    let hasLast = false;
    let pausedByVisibility = false;

    const onMove = (event: MouseEvent) => {
      if (!fluid) return;
      if (!hasLast) {
        lastX = event.clientX;
        lastY = event.clientY;
        hasLast = true;
        return;
      }
      const dx = (event.clientX - lastX) * 8;
      const dy = (event.clientY - lastY) * 8;
      lastX = event.clientX;
      lastY = event.clientY;
      fluid.splatAtLocation(event.clientX, event.clientY, dx, dy);
    };

    const onVisibility = () => {
      if (!fluid) return;
      const hidden = document.visibilityState === "hidden";
      if (hidden && !pausedByVisibility) {
        fluid.togglePause(false);
        pausedByVisibility = true;
      } else if (!hidden && pausedByVisibility) {
        fluid.togglePause(false);
        pausedByVisibility = false;
      }
    };

    // Loaded on demand so Light-mode visitors never download the WebGL fluid code.
    import("webgl-fluid-enhanced")
      .then(({ default: Fluid }) => {
        if (disposed) return;
        try {
          fluid = new Fluid(el);
          pinInnerLayer(el);
          fluid.setConfig({
            simResolution: 128,
            dyeResolution: 512,
            densityDissipation: 2.0,
            velocityDissipation: 0.55,
            pressure: 0.2,
            pressureIterations: 16,
            curl: 6,
            splatRadius: 0.14,
            splatForce: 3200,
            shading: false,
            colorful: false,
            colorPalette: [...BRAND_PALETTE],
            hover: true,
            backgroundColor: "#000000",
            transparent: true,
            brightness: 0.25,
            bloom: false,
            sunrays: false,
          });
          fluid.start();
          pinInnerLayer(el);
          // pointer-events:none on the layer; drive hover trails from window moves
          window.addEventListener("mousemove", onMove, { passive: true });
          document.addEventListener("visibilitychange", onVisibility);
        } catch {
          el.replaceChildren();
        }
      })
      .catch(() => {
        // fail silent
      });

    return () => {
      disposed = true;
      window.removeEventListener("mousemove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
      try {
        fluid?.stop();
      } catch {
        // fail silent
      }
      fluid = null;
      el.replaceChildren();
    };
  }, [enabled, prefersReducedMotion]);

  if (!enabled || prefersReducedMotion) return null;

  return (
    <div
      aria-hidden
      data-night-smoke
      className="pointer-events-none fixed inset-0 z-0 h-screen w-screen overflow-hidden opacity-25 mix-blend-screen"
    >
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

/**
 * Light mode (default): one soft, static colour wash. No canvas.
 * Night mode: the wash is hidden by CSS and the original animated smoke mounts instead.
 */
export function FluidBackground() {
  const night = useNightMode();
  return (
    <>
      <div
        aria-hidden
        className="sunny-wash pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(40rem 28rem at 92% -4%, color-mix(in srgb, var(--pop) 28%, transparent), transparent 70%)",
        }}
      />
      {night ? <NightSmoke /> : null}
    </>
  );
}
