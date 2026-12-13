"use client";

import { Fragment, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

const subscribe = (callback: () => void) => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};

export function StreamingReply({ text, active, streaming, onProgress }: { text: string; active: boolean; streaming: boolean; onProgress?: () => void }) {
  const words = useMemo(() => text.match(/\S+\s*|\s+/g) ?? [], [text]);
  const [count, setCount] = useState(0);
  const shown = useRef(0), target = useRef(0);
  const frame = useRef<number | null>(null);
  const reduced = useSyncExternalStore(subscribe, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);

  useEffect(() => {
    target.current = active ? words.length : 0;
    if (!active || frame.current !== null) return;
    let previous = performance.now();
    const tick = (time: number) => {
      // About 125 words/sec, with catch-up for bursty provider chunks. Tokens
      // already on screen keep their DOM keys and do not replay animations.
      const step = reduced ? target.current : Math.max(1, Math.min(12, Math.floor((time - previous) / 8)));
      previous = time;
      shown.current = Math.min(target.current, shown.current + step);
      setCount(shown.current);
      if (shown.current < target.current) frame.current = requestAnimationFrame(tick);
      else frame.current = null;
    };
    frame.current = requestAnimationFrame(tick);
  }, [words.length, active, reduced]);

  useEffect(() => () => { if (frame.current !== null) cancelAnimationFrame(frame.current); frame.current = null; }, []);
  useEffect(() => { if (active && count) onProgress?.(); }, [active, count, onProgress]);

  const visible = active ? (reduced ? words : words.slice(0, count)) : [];
  return <>
    <span className="jdjs-assistant-sr-only">{streaming ? "The assistant is replying." : text}</span>
    <span aria-hidden="true">{visible.map((word, index) => {
      // Keep spaces and paragraph breaks in the normal text flow. Putting
      // trailing whitespace inside animated inline blocks creates broken lines.
      const content = word.trimEnd();
      return <Fragment key={index}>{content && <span className="jdjs-assistant-token">{content}</span>}{word.slice(content.length)}</Fragment>;
    })}{active && (streaming || count < words.length) && <span className="jdjs-assistant-stream-caret" />}</span>
  </>;
}
