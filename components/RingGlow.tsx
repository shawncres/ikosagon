"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useNightMode } from "@/lib/theme";

type Particle = {
  angle: number;
  radius: number;
  angularSpeed: number;
  radialSpeed: number;
  size: number;
  opacity: number;
  trail: { x: number; y: number }[];
};

const SIDES = 20;
const ACCENT = { r: 43, g: 255, b: 232 };
/** Matches lib/ikosagonMark.ts: vertex i sits at i * 18 - 99 degrees, outer radius 96 of a 200 viewBox. */
const VERTEX_OFFSET = (-99 * Math.PI) / 180;
const MARK_OUTER = 96 / 200;
/** Gap between the mark's edge and the glowing outline, as a fraction of the mark box. */
const OUTLINE_GAP = 0.035;
/** Canvas is larger than the mark so particles and glow can spill outside it. */
const CANVAS_SCALE = 1.9;

function subscribeReducedMotion(onChange: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function getReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function createParticle(outerRadius: number): Particle {
  return {
    angle: Math.random() * Math.PI * 2,
    radius: outerRadius * (0.92 + Math.random() * 0.08),
    angularSpeed: 0.0012 + Math.random() * 0.0015,
    radialSpeed: 0.032 + Math.random() * 0.024,
    size: 1.4 + Math.random() * 1.6,
    opacity: 0.75 + Math.random() * 0.25,
    trail: [],
  };
}

function sideIndex(angle: number) {
  const step = (Math.PI * 2) / SIDES;
  const normalized = (((angle - VERTEX_OFFSET) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.floor(normalized / step) % SIDES;
}

/** Distance from the centre to the edge of a regular 20-gon (circumradius R) along `angle`. */
function polygonRadius(R: number, angle: number) {
  const step = (Math.PI * 2) / SIDES;
  const half = step / 2;
  let local = (((angle - VERTEX_OFFSET) % step) + step) % step;
  local -= half;
  return (R * Math.cos(half)) / Math.cos(local);
}

function vertex(center: number, R: number, i: number) {
  const a = VERTEX_OFFSET + (i * Math.PI * 2) / SIDES;
  return { x: center + Math.cos(a) * R, y: center + Math.sin(a) * R };
}

function tracePolygon(ctx: CanvasRenderingContext2D, center: number, R: number) {
  ctx.beginPath();
  for (let i = 0; i < SIDES; i++) {
    const p = vertex(center, R, i);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function StaticOutline() {
  return (
    <svg
      aria-hidden
      data-ring-glow="static"
      viewBox="0 0 200 200"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      style={{ filter: "drop-shadow(0 0 10px rgba(43, 255, 232, 0.8))" }}
    >
      <polygon
        points={Array.from({ length: SIDES }, (_, i) => {
          const a = VERTEX_OFFSET + (i * Math.PI * 2) / SIDES;
          const r = 96 + OUTLINE_GAP * 200;
          return `${(100 + r * Math.cos(a)).toFixed(2)},${(100 + r * Math.sin(a)).toFixed(2)}`;
        }).join(" ")}
        fill="none"
        stroke="rgba(43, 255, 232, 0.9)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AnimatedOutline() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const segmentsRef = useRef<number[]>(Array.from({ length: SIDES }, () => 0));
  const particlesRef = useRef<Particle[]>([]);
  const lastSpawnRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frameId = 0;
    let lastTime = performance.now();
    let box = 0;
    let canvasSize = 0;

    const resize = () => {
      box = host.clientWidth;
      canvasSize = box * CANVAS_SCALE;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(canvasSize * dpr);
      canvas.height = Math.round(canvasSize * dpr);
      canvas.style.width = `${canvasSize}px`;
      canvas.style.height = `${canvasSize}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    particlesRef.current = [];
    lastSpawnRef.current = performance.now();

    const flashSide = (angle: number) => {
      const segments = segmentsRef.current;
      const idx = sideIndex(angle);
      const intensity = 0.75 + Math.random() * 0.25;
      segments[idx] = Math.max(segments[idx], intensity);
      segments[(idx + 1) % SIDES] = Math.max(segments[(idx + 1) % SIDES], intensity * 0.5);
      segments[(idx - 1 + SIDES) % SIDES] = Math.max(segments[(idx - 1 + SIDES) % SIDES], intensity * 0.5);
      if (Math.random() > 0.35) {
        const randomIdx = Math.floor(Math.random() * SIDES);
        segments[randomIdx] = Math.max(segments[randomIdx], 0.15 + Math.random() * 0.3);
      }
    };

    const drawOutline = (center: number, R: number) => {
      const segments = segmentsRef.current;
      tracePolygon(ctx, center, R);
      ctx.strokeStyle = `rgba(${ACCENT.r}, ${ACCENT.g}, ${ACCENT.b}, 0.3)`;
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();

      for (let i = 0; i < SIDES; i++) {
        const brightness = segments[i];
        if (brightness <= 0.02) continue;
        const a = vertex(center, R, i);
        const b = vertex(center, R, i + 1);
        // Leave a small gap at each vertex so the 20 sides read as separate segments.
        const t = 0.05;
        ctx.beginPath();
        ctx.moveTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        ctx.lineTo(b.x - (b.x - a.x) * t, b.y - (b.y - a.y) * t);
        ctx.strokeStyle = `rgba(${ACCENT.r}, ${ACCENT.g}, ${ACCENT.b}, ${0.3 + brightness * 0.7})`;
        ctx.lineWidth = 2.5 + brightness * 3;
        ctx.shadowBlur = 8 + brightness * 16;
        ctx.shadowColor = `rgba(${ACCENT.r}, ${ACCENT.g}, ${ACCENT.b}, ${brightness})`;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    };

    const animate = (time: number) => {
      const dt = Math.min(time - lastTime, 32);
      lastTime = time;
      frameId = requestAnimationFrame(animate);
      if (!box) return;

      const center = canvasSize / 2;
      const R = box * (MARK_OUTER + OUTLINE_GAP);
      const outerRadius = R * 1.75;
      const scale = box / 220;

      ctx.clearRect(0, 0, canvasSize, canvasSize);

      const glowGrad = ctx.createRadialGradient(center, center, R * 0.3, center, center, R * 1.55);
      glowGrad.addColorStop(0, "rgba(43, 255, 232, 0.18)");
      glowGrad.addColorStop(0.5, "rgba(43, 255, 232, 0.05)");
      glowGrad.addColorStop(1, "rgba(43, 255, 232, 0)");
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, canvasSize, canvasSize);

      const segments = segmentsRef.current;
      for (let i = 0; i < SIDES; i++) {
        segments[i] *= 0.87;
        if (segments[i] < 0.02) segments[i] = 0;
      }

      if (Math.random() < 0.018) {
        const twinkle = Math.floor(Math.random() * SIDES);
        segments[twinkle] = Math.max(segments[twinkle], 0.1 + Math.random() * 0.15);
      }

      if (particlesRef.current.length === 0) {
        particlesRef.current = Array.from({ length: 7 }, () => createParticle(outerRadius));
      }
      if (time - lastSpawnRef.current > 350 + Math.random() * 550 && particlesRef.current.length < 16) {
        particlesRef.current.push(createParticle(outerRadius));
        lastSpawnRef.current = time;
      }

      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i];
        const edge = polygonRadius(R, particle.angle);
        const vortexBoost = Math.min(3.5, outerRadius / Math.max(particle.radius, edge + 1));

        particle.angle += particle.angularSpeed * vortexBoost * dt;
        particle.radius -= particle.radialSpeed * scale * dt;

        const x = center + Math.cos(particle.angle) * particle.radius;
        const y = center + Math.sin(particle.angle) * particle.radius;

        particle.trail.push({ x, y });
        if (particle.trail.length > 16) particle.trail.shift();

        if (particle.radius <= polygonRadius(R, particle.angle)) {
          flashSide(particle.angle);
          particles.splice(i, 1);
          continue;
        }

        if (particle.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(particle.trail[0].x, particle.trail[0].y);
          for (let t = 1; t < particle.trail.length; t++) {
            ctx.lineTo(particle.trail[t].x, particle.trail[t].y);
          }
          ctx.strokeStyle = `rgba(${ACCENT.r}, ${ACCENT.g}, ${ACCENT.b}, ${particle.opacity * 0.5})`;
          ctx.lineWidth = particle.size;
          ctx.lineCap = "round";
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(x, y, particle.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${particle.opacity})`;
        ctx.shadowBlur = 16;
        ctx.shadowColor = `rgba(${ACCENT.r}, ${ACCENT.g}, ${ACCENT.b}, 1)`;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      drawOutline(center, R);
    };

    frameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      data-ring-glow="animated"
      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
    />
  );
}

/**
 * Night-mode only glow that traces the 20-sided hero mark. Absolutely positioned over its
 * (relative) parent, so it never affects layout. Renders nothing in Light mode.
 * Each roll turns the mark by 126 degrees = 7 sides, so the outline stays aligned.
 */
export function RingGlow() {
  const night = useNightMode();
  const reduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  if (!night) return null;
  return reduced ? <StaticOutline /> : <AnimatedOutline />;
}
