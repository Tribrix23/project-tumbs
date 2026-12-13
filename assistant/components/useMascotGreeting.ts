"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const greetings = [
  { text: "Need a hand?", clip: "need-a-hand" },
  { text: "Hi, I’m Vin! Your bot assistant.", clip: "vin" },
  { text: "Having problems?", clip: "having-problems" },
];

export function useMascotGreeting(open: boolean) {
  const [greeting, setGreeting] = useState(greetings[0]);
  const [needsVoiceClick, setNeedsVoiceClick] = useState(false);
  const next = useRef(0);
  const active = useRef(false);
  const selected = useRef(greetings[0]);
  const audio = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    active.current = false;
    if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; }
    audio.current?.pause();
    if (audio.current) audio.current.currentTime = 0;
  }, []);

  const play = useCallback(() => {
    audio.current?.pause();
    const sound = new Audio(`/assistant/voice?clip=${selected.current.clip}`);
    audio.current = sound;
    void sound.play().then(() => {
      if (!active.current || document.hidden) sound.pause();
    }).catch((error: unknown) => {
      if (audio.current === sound && active.current && error instanceof DOMException && error.name === "NotAllowedError") setNeedsVoiceClick(true);
    });
  }, []);

  const start = useCallback(() => {
    if (open || active.current) return;
    active.current = true;
    selected.current = greetings[next.current];
    next.current = (next.current + 1) % greetings.length;
    setGreeting(selected.current);
    timer.current = setTimeout(() => { timer.current = null; if (active.current) play(); }, 180);
  }, [open, play]);

  useEffect(() => {
    if (open) stop();
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { stop(); document.removeEventListener("visibilitychange", onVisibility); };
  }, [open, stop]);

  return { greeting: greeting.text, needsVoiceClick, start, stop, play };
}
