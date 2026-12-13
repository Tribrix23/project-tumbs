"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const motionQuery = "(prefers-reduced-motion: reduce)";
const subscribe = (callback: () => void) => {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};

export function TypewriterText({ text, active, instant, delay = 0 }: { text: string; active: boolean; instant: boolean; delay?: number }) {
  const [count, setCount] = useState(0);
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia(motionQuery).matches, () => true);
  const typing = active && !instant && !reduced;

  useEffect(() => {
    if (!typing) return;
    const start = performance.now() + delay;
    let frame = 0;
    const tick = (time: number) => {
      const next = Math.min(text.length, Math.floor(Math.max(0, time - start) / 18));
      setCount(next);
      if (next < text.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [typing, text, delay]);

  return <span className="jdjs-assistant-typewriter">
    <span className="jdjs-assistant-typewriter-measure" aria-hidden="true">{text}</span>
    <span className="jdjs-assistant-typewriter-ink" aria-hidden="true">{active ? (typing ? text.slice(0, count) : text) : ""}{typing && count > 0 && count < text.length && <span className="jdjs-assistant-caret" />}</span>
    <span className="jdjs-assistant-sr-only">{text}</span>
  </span>;
}
