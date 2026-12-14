"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { TOUR_JUMP_MS } from "./assistant-motion";
import { createTourPlayback } from "../lib/tour-playback";
import { createTourSpeech, type SpeechState } from "../lib/tour-speech";
import { tourPlacement, tourReadingMs, type TourRect, type TourStep } from "../lib/guided-tours";
import type { SuperAdminModule } from "../lib/super-admin-navigation";
import "./guided-tour.css";

type Layout = { x: number; y: number; width: number; highlight: TourRect };
type Props = {
  moduleName: SuperAdminModule;
  steps: TourStep[];
  dockRef: RefObject<HTMLDivElement | null>;
  onDockMoved: () => void;
  onStep: (id: string) => void;
  onFinish: (completed: boolean) => void;
};

function targets(moduleName: SuperAdminModule, step: TourStep) {
  const root = document.querySelector<HTMLElement>(`[data-vin-page="${moduleName}"]`);
  if (!root) return [];
  return step.anchors.flatMap((anchor) => anchor === "vin-page" ? [root]
    : Array.from(root.querySelectorAll<HTMLElement>(`[data-vin-tour="${anchor}"]`)))
    .filter((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden");
}

export function GuidedTour({ moduleName, steps, dockRef, onDockMoved, onStep, onFinish }: Props) {
  const [index, setIndex] = useState(0);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [arrivedId, setArrivedId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const playback = useRef<ReturnType<typeof createTourPlayback> | null>(null);
  const speech = useRef<ReturnType<typeof createTourSpeech> | null>(null);
  const audioCache = useRef(new Map<string, Blob>());
  const [voiceOn, setVoiceOn] = useState(true);
  const [sound, setSound] = useState<{ step: string; state: SpeechState } | null>(null);
  const [clock, setClock] = useState<{ step: string; seconds: number } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const current = steps[index];
  const arrived = arrivedId === current.id;
  const seconds = clock?.step === current.id ? clock.seconds : Math.ceil(tourReadingMs(current.text) / 1000);

  function togglePlayback() {
    const next = !paused;
    pausedRef.current = next;
    setPaused(next);
    if (next) playback.current?.pause();
    else if (!document.hidden) playback.current?.start();
    if (next) speech.current?.pause();
    else if (!document.hidden) speech.current?.resume();
  }

  const move = useCallback((direction: number) => {
    for (let next = index + direction; next >= 0 && next < steps.length; next += direction) {
      if (targets(moduleName, steps[next]).length) { setIndex(next); return; }
    }
    if (direction > 0) onFinish(true);
  }, [index, moduleName, onFinish, steps]);

  useLayoutEffect(() => {
    let frame = 0;
    let setupFrame = 0;
    let arrival: ReturnType<typeof setTimeout>;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const elements = targets(moduleName, current);
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const visible = targets(moduleName, current);
        if (!visible.length) { move(1); return; }
        const rects = visible.map((element) => element.getBoundingClientRect());
        const header = document.getElementById("super-admin-module-title")?.closest("header");
        const top = Math.max(0, header?.getBoundingClientRect().bottom ?? 64);
        const main = visible[0].closest("main")?.getBoundingClientRect();
        const left = Math.max(main?.left ?? 0, 4, Math.min(...rects.map((rect) => rect.left)) - 5);
        const right = Math.min(window.innerWidth - 4, Math.max(...rects.map((rect) => rect.right)) + 5);
        const y = Math.max(top + 4, Math.min(...rects.map((rect) => rect.top)) - 5);
        const bottom = Math.max(y + 1, Math.min(window.innerHeight - 4, Math.max(...rects.map((rect) => rect.bottom)) + 5));
        const highlight = { left, right, top: y, bottom, width: Math.max(1, right - left), height: bottom - y };
        const position = tourPlacement(highlight, { width: document.documentElement.clientWidth, height: window.innerHeight, top }, card.current?.offsetHeight ?? 240);
        const next = { ...position, highlight };
        setLayout((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      });
    };
    setupFrame = requestAnimationFrame(() => {
      if (!elements.length) { move(1); return; }
      setArrivedId(null);
      onStep(current.id);
      elements[0].scrollIntoView({ block: "nearest", inline: "nearest", behavior: motion.matches ? "instant" : "smooth" });
      measure();
      arrival = setTimeout(() => setArrivedId(current.id), motion.matches ? 100 : TOUR_JUMP_MS + 100);
    });
    const observer = new ResizeObserver(measure);
    for (const element of elements) observer.observe(element);
    if (card.current) observer.observe(card.current);
    window.addEventListener("resize", measure);
    document.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame); cancelAnimationFrame(setupFrame); clearTimeout(arrival); observer.disconnect();
      window.removeEventListener("resize", measure); document.removeEventListener("scroll", measure, true);
    };
  }, [current, moduleName, move, onStep]);

  useLayoutEffect(() => { if (layout) onDockMoved(); }, [layout, onDockMoved]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); onFinish(false); } };
    document.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", key); };
  }, [onFinish]);

  useEffect(() => {
    if (!arrived) return;
    let timer: ReturnType<typeof createTourPlayback> | null = null;
    const textPlayback = () => {
      if (timer) return;
      timer = createTourPlayback(tourReadingMs(current.text), (remaining) => {
        const seconds = Math.ceil(remaining / 1000);
        setClock((previous) => previous?.step === current.id && previous.seconds === seconds ? previous : { step: current.id, seconds });
      }, () => move(1));
      playback.current = timer;
      if (!pausedRef.current && !document.hidden) timer.start();
    };
    const narration = createTourSpeech({
      load: async (signal) => {
        const cached = audioCache.current.get(current.text);
        if (cached) return cached;
        const response = await fetch("/api/faculty/assistant/voice", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: current.text }), signal });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) throw new Error("Voice unavailable");
        const blob = await response.blob();
        if (!signal.aborted) audioCache.current.set(current.text, blob);
        return blob;
      },
      onState: (state) => {
        setSound({ step: current.id, state });
        if (state === "unavailable") { narration.stop(); textPlayback(); }
      },
      onEnded: () => move(1),
    });
    speech.current = narration;
    if (voiceOn) {
      if (pausedRef.current || document.hidden) narration.pause();
      void narration.start();
    } else textPlayback();
    const visibility = () => {
      if (document.hidden) { timer?.pause(); narration.pause(); }
      else if (!pausedRef.current) { timer?.start(); if (voiceOn && !timer) narration.resume(); }
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      timer?.stop(); narration.stop(); document.removeEventListener("visibilitychange", visibility);
      if (playback.current === timer) playback.current = null;
      if (speech.current === narration) speech.current = null;
    };
  }, [arrived, current.id, current.text, move, voiceOn]);

  const voiceState = sound?.step === current.id ? sound.state : "loading";
  const speaking = voiceOn && voiceState !== "unavailable";

  return createPortal(<div className="vin-tour-layer">
    {layout && <div className="vin-tour-highlight" aria-hidden="true" style={{ transform: `translate3d(${layout.highlight.left}px,${layout.highlight.top}px,0)`, width: layout.highlight.width, height: layout.highlight.height }} />}
    <section id="vin-guided-tour" ref={panel} role="dialog" aria-modal="false" aria-labelledby="vin-tour-title" tabIndex={-1}
      className="vin-tour-guide" data-arrived={arrived} style={{ visibility: layout ? "visible" : "hidden", width: layout?.width, transform: `translate3d(${layout?.x ?? 0}px,${layout?.y ?? 0}px,0)` }}>
      <div ref={dockRef} className="vin-tour-mascot-dock" aria-hidden="true" />
      <div ref={card} className="vin-tour-speech">
        <div className="vin-tour-heading"><span>Vin’s walkthrough · {index + 1} / {steps.length}</span><button type="button" onClick={() => onFinish(false)} aria-label="Stop walkthrough and return to chat">×</button></div>
        <div aria-live="polite" aria-atomic="true"><h3 id="vin-tour-title">{current.title}</h3><p>{current.text}</p></div>
        {current.evidence && <p className="vin-tour-playback">{current.evidence}</p>}
        <p className="vin-tour-playback" role="status">{!arrived ? "Vin is jumping to this container…" : paused ? "Walkthrough paused" : speaking
          ? voiceState === "blocked" ? "Your browser needs a click to play narration." : voiceState === "playing" ? "Vin is speaking. Moving on when the narration finishes." : "Preparing Vin’s voice…"
          : `${voiceOn ? "Voice unavailable. " : ""}Next ${index === steps.length - 1 ? "back to chat" : "container"} automatically in ${seconds}s`}</p>
        <div className="vin-tour-controls">
          {voiceOn && voiceState === "blocked" && !paused && <button type="button" className="vin-tour-next" onClick={() => speech.current?.resume()}>Play voice</button>}
          <button type="button" aria-pressed={voiceOn} onClick={() => setVoiceOn((value) => !value)}>{voiceOn ? "Mute" : "Voice on"}</button>
          <button type="button" onClick={() => onFinish(false)}>Stop</button>
          <button type="button" onClick={() => move(-1)} disabled={index === 0}>Back</button>
          <button type="button" aria-pressed={paused} onClick={togglePlayback}>{paused ? "Resume" : "Pause"}</button>
          <button type="button" className="vin-tour-next" onClick={() => move(1)}>{index === steps.length - 1 ? "Done" : "Next"}</button>
        </div>
      </div>
    </section>
  </div>, document.body);
}
