"use client";

import { useRef } from "react";

export function HoverVideo({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  function play() {
    void ref.current?.play();
  }

  function stop() {
    const node = ref.current;
    if (!node) return;
    node.pause();
    node.currentTime = 0;
  }

  return (
    <video
      ref={ref}
      className="ng-shot"
      src={src}
      muted
      playsInline
      loop
      preload="metadata"
      tabIndex={0}
      aria-label={`${title} video preview`}
      onMouseEnter={play}
      onMouseLeave={stop}
      onFocus={play}
      onBlur={stop}
    />
  );
}
