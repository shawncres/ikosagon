/** One soft, static colour wash. No canvas, no JavaScript. */
export function FluidBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-0"
      style={{
        background:
          "radial-gradient(40rem 28rem at 92% -4%, color-mix(in srgb, var(--pop) 28%, transparent), transparent 70%)",
      }}
    />
  );
}
