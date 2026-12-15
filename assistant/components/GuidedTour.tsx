"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { controlPerch, CONTROL_DROP_PX, TOUR_JUMP_MS } from "./assistant-motion";
import { createTourAdvance, createTourPlayback } from "../lib/tour-playback";
import { createTourSpeech, type SpeechState } from "../lib/tour-speech";
import { tourPlacement, tourReadingMs, type TourRect, type TourStep } from "../lib/guided-tours";
import type { SuperAdminModule } from "../lib/super-admin-navigation";
import "./guided-tour.css";
import { actionTarget, readUIControls } from "./admin-ui";
import type { AdminUIAction, UIControl } from "../lib/admin-actions";

type Layout = { x: number; y: number; width: number; maxHeight?: number; highlight: TourRect; perch?: ReturnType<typeof controlPerch> };
type Props = {
  moduleName: SuperAdminModule;
  steps: TourStep[];
  dockRef: RefObject<HTMLDivElement | null>;
  onDockMoved: () => void;
  onStep: (id: string) => void;
  onFinish: (completed: boolean, stepId?: string) => void;
  onAction?: (action: AdminUIAction, signal: AbortSignal) => Promise<string | undefined>;
};

function targets(moduleName: SuperAdminModule, step: TourStep) {
  if (step.uiAction) {
    const node = actionTarget(moduleName, step.uiAction);
    return node && node.getClientRects().length && !node.matches(":disabled") && !node.closest("[inert]") ? [node] : [];
  }
  const root = document.querySelector<HTMLElement>(`[data-vin-page="${moduleName}"]`);
  if (!root) return [];
  return step.anchors.flatMap((anchor) => anchor === "vin-page" ? [root]
    : Array.from(root.querySelectorAll<HTMLElement>(`[data-vin-tour="${anchor}"]`)))
    .filter((element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden");
}

export function GuidedTour({ moduleName, steps, dockRef, onDockMoved, onStep, onFinish, onAction }: Props) {
  const [selectedStep, setSelectedStep] = useState(steps[0].id);
  const index = Math.max(0, steps.findIndex(step => step.id === selectedStep));
  const [layout, setLayout] = useState<Layout | null>(null);
  const [arrivedId, setArrivedId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const playback = useRef<ReturnType<typeof createTourPlayback> | null>(null);
  const speech = useRef<ReturnType<typeof createTourSpeech> | null>(null);
  const audioCache = useRef(new Map<string, Blob>());
  const [voiceOn, setVoiceOn] = useState(true);
  const [sound, setSound] = useState<{ step: string; state: SpeechState } | null>(null);
  const [voiceProblem, setVoiceProblem] = useState<{ step: string; message: string } | null>(null);
  const [voiceRetry, setVoiceRetry] = useState(0);
  const [clock, setClock] = useState<{ step: string; seconds: number } | null>(null);
  const panel = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const current = steps[index];
  const visit = useMemo(() => ({ id: current.id, index, advance: createTourAdvance() }), [current.id, index]);
  const activeVisit = useRef<object | null>(null);
  const advance = visit.advance;
  useLayoutEffect(() => {
    activeVisit.current = visit;
    return () => { if (activeVisit.current === visit) activeVisit.current = null; };
  }, [visit]);
  const [observation, setObservation] = useState<{ step: string; text: string } | null>(null);
  const text = observation?.step === current.id ? observation.text : current.text;
  const arrived = arrivedId === current.id;
  const [executedId, setExecutedId] = useState<string | null>(null);
  const [choices, setChoices] = useState<{ step: string; options: UIControl["options"] } | null>(null);
  const ready = arrived && !current.holding && (!current.executeOnArrival || executedId === current.id);
  const seconds = clock?.step === current.id ? clock.seconds : Math.ceil(tourReadingMs(text) / 1000);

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
    let destination: string | undefined;
    for (let next = index + direction; next >= 0 && next < steps.length; next += direction) {
      if (targets(moduleName, steps[next]).length) { destination = steps[next].id; break; }
    }
    if ((!destination && direction < 0) || current.holding || !advance.claim(activeVisit.current === visit)) return;
    playback.current?.stop(); speech.current?.stop();
    if (destination) setSelectedStep(destination);
    else onFinish(true, current.id);
  }, [advance, current.holding, current.id, index, moduleName, onFinish, steps, visit]);

  const stop = useCallback(() => {
    if (activeVisit.current !== visit) return;
    advance.claim(true);
    playback.current?.stop(); speech.current?.stop();
    onFinish(false, current.id);
  }, [advance, current.id, onFinish, visit]);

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
        if (!visible.length) { if (!current.holding) move(1); return; }
        const rects = visible.map((element) => element.getBoundingClientRect());
        const header = document.getElementById("super-admin-module-title")?.closest("header");
        const top = Math.max(0, header?.getBoundingClientRect().bottom ?? 64);
        const main = visible[0].closest("main")?.getBoundingClientRect();
        const left = Math.max(main?.left ?? 0, 4, Math.min(...rects.map((rect) => rect.left)) - 5);
        const right = Math.min(window.innerWidth - 4, Math.max(...rects.map((rect) => rect.right)) + 5);
        const y = Math.max(top + 4, Math.min(...rects.map((rect) => rect.top)) - 5);
        const bottom = Math.max(y + 1, Math.min(window.innerHeight - 4, Math.max(...rects.map((rect) => rect.bottom)) + 5));
        const highlight = { left, right, top: y, bottom, width: Math.max(1, right - left), height: bottom - y };
        const perch = current.uiAction && current.uiAction.kind !== "scroll" ? controlPerch(rects[0], { width: document.documentElement.clientWidth, height: window.innerHeight }) : undefined;
        const avoid = perch ? { left: perch.x, top: perch.y, right: perch.x + perch.width, bottom: perch.y + perch.height + CONTROL_DROP_PX, width: perch.width, height: perch.height + CONTROL_DROP_PX } : undefined;
        const position = tourPlacement(highlight, { width: document.documentElement.clientWidth, height: window.innerHeight, top }, card.current?.offsetHeight ?? 240, avoid);
        const next = { ...position, highlight, perch };
        setLayout((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      });
    };
    setupFrame = requestAnimationFrame(() => {
      if (!elements.length) { if (!current.holding) move(1); return; }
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
    if (!arrived || paused || current.holding) return;
    const controller = new AbortController();
    if (current.uiAction?.kind === "select") {
      const options = readUIControls(moduleName).find((control) => control.id === current.uiAction?.target)?.options;
      queueMicrotask(() => { if (!controller.signal.aborted) setChoices({ step: current.id, options }); });
    }
    if (current.executeOnArrival && current.uiAction) {
      if (executedId === current.id) return () => controller.abort();
      void onAction?.(current.uiAction, controller.signal).then((message) => {
        if (!controller.signal.aborted) {
          if (message) setObservation({ step: current.id, text: message });
          setExecutedId(current.id);
        }
      }).catch(() => { if (!controller.signal.aborted) stop(); });
    }
    return () => controller.abort();
  }, [arrived, paused, executedId, current, moduleName, onAction, stop]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => panel.current?.focus({ preventScroll: true }));
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); stop(); } };
    document.addEventListener("keydown", key);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", key); };
  }, [stop]);

  useEffect(() => {
    if (!ready || advance.done()) return;
    let timer: ReturnType<typeof createTourPlayback> | null = null;
    const textPlayback = () => {
      if (timer) return;
      timer = createTourPlayback(tourReadingMs(text), (remaining) => {
        const seconds = Math.ceil(remaining / 1000);
        setClock((previous) => previous?.step === current.id && previous.seconds === seconds ? previous : { step: current.id, seconds });
      }, () => move(1));
      playback.current = timer;
      if (!pausedRef.current && !document.hidden) timer.start();
    };
    const narration = createTourSpeech({
      load: async (signal) => {
        const cached = audioCache.current.get(text);
        if (cached) return cached;
        const response = await fetch("/api/faculty/assistant/voice", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }), signal });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("audio/")) {
          const problem = await response.json().catch(() => ({}));
          if (!signal.aborted) setVoiceProblem({ step: current.id, message: typeof problem.error === "string" ? problem.error.slice(0, 260) : "Narration could not connect. Retry voice or continue when you have read the explanation." });
          throw new Error("Voice unavailable");
        }
        const blob = await response.blob();
        if (!signal.aborted) audioCache.current.set(text, blob);
        return blob;
      },
      onState: (state) => {
        setSound({ step: current.id, state });
        // Read-only action prompts can continue on a reading timer when voice
        // fails. Result explanations still wait for Retry or Continue.
        if (state === "unavailable") {
          narration.stop();
          if (current.uiAction) textPlayback();
        }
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
  }, [advance, ready, current.id, current.uiAction, text, move, voiceOn, voiceRetry]);

  const voiceState = sound?.step === current.id ? sound.state : "loading";
  const speaking = voiceOn && voiceState !== "unavailable";

  return createPortal(<div className="vin-tour-layer">
    {layout && <div className="vin-tour-highlight" aria-hidden="true" style={{ transform: `translate3d(${layout.highlight.left}px,${layout.highlight.top}px,0)`, width: layout.highlight.width, height: layout.highlight.height }} />}
    <section id="vin-guided-tour" ref={panel} role="dialog" aria-modal="false" aria-labelledby="vin-tour-title" tabIndex={-1}
      className="vin-tour-guide" data-action={!!current.uiAction} data-arrived={arrived || !!current.holding} style={{ visibility: layout ? "visible" : "hidden", width: layout?.width, transform: `translate3d(${layout?.x ?? 0}px,${layout?.y ?? 0}px,0)` }}>
      <div ref={dockRef} className="vin-tour-mascot-dock" aria-hidden="true" style={layout?.perch ? { position: "absolute", left: layout.perch.x - layout.x, top: layout.perch.y - layout.y, width: layout.perch.width, height: layout.perch.height, marginTop: 0 } : undefined} />
      <div ref={card} className="vin-tour-speech" style={{ gridColumn: layout?.perch ? 2 : undefined, maxHeight: layout?.maxHeight }}>
        <div className="vin-tour-heading"><span>Vin’s walkthrough · {index + 1} / {steps.length}</span><button type="button" onClick={stop} aria-label="Stop walkthrough and return to chat">×</button></div>
        <div aria-live="polite" aria-atomic="true"><h3 id="vin-tour-title">{current.title}</h3><p>{text}</p></div>
        {choices?.step === current.id && choices.options && <ul role="listbox" aria-label="Available filter options" className="vin-tour-options">
          {choices.options.map((option) => <li key={option.value} role="option" aria-selected={option.value === current.uiAction?.value} aria-disabled={option.disabled}>{option.label}</li>)}
        </ul>}
        {current.evidence && <p className="vin-tour-playback">{current.evidence}</p>}
        <p className="vin-tour-playback" role="status">{current.holding ?? (!arrived ? "Vin is jumping to this container…" : !ready ? "Updating this view…" : paused ? "Walkthrough paused" : speaking
          ? voiceState === "blocked" ? "Your browser needs a click to play narration." : voiceState === "playing" ? "Vin is speaking. Moving on when the narration finishes." : "Preparing Vin’s voice…"
          : voiceOn ? `${voiceProblem?.step === current.id ? voiceProblem.message : "Voice could not play. Retry narration or continue after reading."} ${current.uiAction ? `Using this view control automatically in ${seconds}s. You can pause or stop.` : "Staying on this explanation."}`
          : `${current.uiAction ? "Using this control" : current.continueLabel ? "Continuing the demonstration" : index === steps.length - 1 ? "Returning to chat" : "Next container"} automatically in ${seconds}s`)}</p>
        <div className="vin-tour-controls">
          {voiceOn && voiceState === "blocked" && !paused && <button type="button" className="vin-tour-next" onClick={() => speech.current?.resume()}>Play voice</button>}
          {voiceOn && voiceState === "unavailable" && <button type="button" disabled={!ready || paused} onClick={() => setVoiceRetry((value) => value + 1)}>Retry voice</button>}
          <button type="button" aria-pressed={voiceOn} onClick={() => setVoiceOn((value) => !value)}>{voiceOn ? "Mute" : "Voice on"}</button>
          <button type="button" onClick={stop}>Stop</button>
          <button type="button" onClick={() => move(-1)} disabled={index === 0}>Back</button>
          <button type="button" aria-pressed={paused} onClick={togglePlayback}>{paused ? "Resume" : "Pause"}</button>
          <button type="button" disabled={!ready} className="vin-tour-next" onClick={() => move(1)}>{current.uiAction ? "Use control" : current.continueLabel ?? (index === steps.length - 1 ? "Done" : "Next")}</button>
        </div>
      </div>
    </section>
  </div>, document.body);
}
