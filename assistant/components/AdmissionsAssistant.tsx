"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import headerLogo from "@/assistant/logo.png";
import { AssistantMascot } from "./AssistantMascot";
import { TypewriterText } from "./TypewriterText";
import { StreamingReply } from "./StreamingReply";
import { useMascotGreeting } from "./useMascotGreeting";
import { useMobileChatViewport } from "./useMobileChatViewport";
import { readChatEvents, ChatStreamError } from "../lib/chat-stream";
import { replyActions, contextualReplyActions, conversationTicketPhase, extractTicketDraft, type TicketPhase } from "../lib/reply-actions";
import { MASCOT_TRAVEL_MS, OPENING_FLIGHT_MS, OPENING_SPIN_MS, REPLY_RISE_MS, TOUR_JUMP_MS, tourJumpFrames } from "./assistant-motion";
import { isSuperAdminModule, requestedAdminNavigation, type SuperAdminModule } from "../lib/super-admin-navigation";
import { planGuidedTour, selectTourSteps, type TourStep } from "../lib/guided-tours";
import { narratedTour } from "../lib/tour-narration";
import { GuidedTour } from "./GuidedTour";
import { useCapturedAnalyticsReport, useVinDataView } from "./AdminDataProvider";
import type { ChatEvent } from "../lib/chat-stream";
import { directViewActions, type AdminUIAction } from "../lib/admin-actions";
import { actionTarget, executeUIAction, readUIControls, readOlapDemoResult, readViewOutcome, waitForUI } from "./admin-ui";
import { actionUpdatesResults } from "../lib/view-outcome";
import { olapDemoActions } from "../lib/olap-demo";
import { loadOlapFocus } from "./olap-focus";
import { analyticsReportActions, type AnalyticsReportStep } from "../lib/analytics-report-workflow";
import { analyticsSnapshotText, type CapturedAnalyticsReport } from "../../lib/analytics-summary";
import { readAnalyticsSnapshot } from "./admin-ui";
import { reportActions, requestsReport } from "../lib/report-workflow";
import { readReportDownload, verifyReportResult } from "./admin-ui";
import { withControlImpact } from "./control-impact";
import { explainUpdatedPivot, groundOlapExplanation } from "./olap-explanation";
import "./admissions-assistant.css";

const admissionsSuggestions = ["How do I apply?", "What are the application steps?", "I already have an account"];
const adminSuggestions = ["Analyze this data and recommend actions", "Open OLAP Explorer", "Explain this section"];
const subscribePortal = () => () => {};
type Message = { id: number; role: "user" | "assistant"; text: string; status?: "streaming" | "complete" | "error"; actions?: string[]; truncated?: boolean };
class AssistantRequestError extends Error {}

export default function AdmissionsAssistant({ audience = "admissions", activeModule, onNavigate, onRevealNavigation }: {
  audience?: "admissions" | "super-admin";
  activeModule?: string;
  onNavigate?: (destination: SuperAdminModule, expectedModule?: string) => boolean;
  onRevealNavigation?: () => void;
} = {}) {
  const isSuperAdmin = audience === "super-admin";
  const dataView = useVinDataView();
  const capturedAnalytics = useCapturedAnalyticsReport();
  const portalHost = useSyncExternalStore<HTMLElement | null>(subscribePortal, () => document.body, () => null);
  const [dataStatus, setDataStatus] = useState<Extract<ChatEvent, { type: "context" }> | null>(null);
  const suggestions = isSuperAdmin ? adminSuggestions : admissionsSuggestions;
  const welcomeTitle = isSuperAdmin ? "Hi, I’m Vin." : "Hello, future JDJS student!";
  const welcomeDescription = isSuperAdmin ? "Ask me to explain this section’s figures, walk through its containers, recommend next checks, or open another section." : "I’m here to help with your application. What would you like to know?";
  const navigate = useRef(onNavigate);
  const revealNavigation = useRef(onRevealNavigation);
  const liveDataView = useRef(dataView);
  const actionRun = useRef<AbortController | null>(null);
  const actionWait = useRef<((completed: boolean) => void) | null>(null);
  const applyingAction = useRef(false);
  useEffect(() => { liveDataView.current = dataView; revealNavigation.current = onRevealNavigation; }, [dataView, onRevealNavigation]);
  const [navigationNotice, setNavigationNotice] = useState<string | null>(null);
  useEffect(() => { navigate.current = onNavigate; }, [onNavigate]);
  const [tour, setTour] = useState<{ moduleName: SuperAdminModule; steps: TourStep[] } | null>(null);
  const activeTour = tour?.moduleName === activeModule ? tour : null;
  const [tourRevision, setTourRevision] = useState(0);
  const [tourStep, updateTourStep] = useState("");
  const currentTourStep = useRef("");
  const setTourStep = useCallback((id: string) => {
    currentTourStep.current = id;
    updateTourStep(id);
  }, []);
  const [tourLoading, setTourLoading] = useState(false);
  const tourPreparation = useRef<AbortController | null>(null);
  const preparationModule = useRef<SuperAdminModule | null>(null);
  const narrationView = useRef<string | null>(null);
  const viewKey = dataView ? JSON.stringify({ module: dataView.module, filters: dataView.filters, pendingChanges: !!dataView.pendingChanges }) : null;
  const currentModule = useRef(activeModule);
  const currentViewKey = useRef(viewKey);
  useEffect(() => { currentViewKey.current = viewKey; }, [viewKey]);
  useEffect(() => {
    currentModule.current = activeModule;
    if (preparationModule.current !== activeModule) tourPreparation.current?.abort();
  }, [activeModule]);
  const tourDock = useRef<HTMLDivElement>(null);
  const lastTourHop = useRef<string | null>(null);
  const tourTravelUntil = useRef(0);
  const refreshTourDock = useCallback(() => setTourRevision((value) => value + 1), []);
  const [open, setOpen] = useState(false);
  const hoverGreeting = useMascotGreeting(open || !!activeTour);
  const [expanded, setExpanded] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(true);
  const [instant, setInstant] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [ticketPhase, setTicketPhase] = useState<TicketPhase>("idle");
  const [presentedReplies, setPresentedReplies] = useState<Set<number>>(() => new Set());
  const [pending, setPending] = useState(false);
  const [streamingId, setStreamingId] = useState<number | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [mascotTarget, setMascotTarget] = useState<"composer" | "reply">("composer");
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const widget = useRef<HTMLElement>(null);
  const isMobile = useMobileChatViewport(open, widget);
  const panel = useRef<HTMLElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const flight = useRef<HTMLDivElement>(null);
  const pose = useRef<HTMLDivElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const replyDock = useRef<HTMLDivElement>(null);
  const history = useRef<HTMLDivElement>(null);
  const speech = useRef<HTMLDivElement>(null);
  const hop = useRef<Animation | null>(null);
  const sequence = useRef(0);
  const wasOpen = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const followLatest = useRef(true);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftValue = useRef("");
  const revealTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const animatedReplies = useRef<Set<number>>(new Set());
  const latestReplyId = messages.reduce<number | null>((last, message) => message.role === "assistant" ? message.id : last, null);
  const latestMessage = messages[messages.length - 1];
  const latestMessageId = latestMessage?.id;
  const activeReplyActions = !isSuperAdmin && latestMessage?.role === "assistant" && latestMessage.status === "complete" && !pending
    ? contextualReplyActions(latestMessage.actions, latestMessage.text, messages.slice(0, -1).map(message => ({ role: message.role, content: message.text })), ticketPhase, latestMessage.truncated)
    : [];
  const latestRole = messages[messages.length - 1]?.role;
  const panelId = useId(), titleId = useId(), inputId = useId(), suggestionsId = useId();

  useEffect(() => {
    if (applyingAction.current || !narrationView.current || narrationView.current === viewKey) return;
    narrationView.current = null;
    tourPreparation.current?.abort();
    queueMicrotask(() => {
      if (!mounted.current) return;
      setTour(null); setOpen(true);
      setNavigationNotice("The page selections changed. Say “explain it” again for an updated walkthrough.");
    });
  }, [viewKey]);

  const finishTour = useCallback((completed: boolean, stepId?: string) => {
    if (stepId && stepId !== currentTourStep.current) return;
    if (actionWait.current) {
      const finish = actionWait.current; actionWait.current = null; finish(completed); return;
    }
    if (actionRun.current) { if (!completed) actionRun.current.abort(); return; }
    if (!currentTourStep.current) return;
    currentTourStep.current = "";
    tourPreparation.current?.abort();
    narrationView.current = null;
    setTour(null); setOpen(true); setInstant(false); setMascotTarget("composer"); setShowSuggestions(false);
    const id = ++sequence.current;
    setMessages((previous) => [...previous, { id, role: "assistant", status: "complete", text: completed
      ? `Finished exploring ${currentModule.current ?? "this section"}. You’re back in chat.`
      : "Walkthrough stopped. We can continue here in chat." }]);
    setPresentedReplies((previous) => new Set([...previous, id]));
  }, []);

  const applyWalkthroughAction = useCallback(async (action: AdminUIAction, signal: AbortSignal) => {
    const moduleName = currentModule.current;
    if (!isSuperAdminModule(moduleName)) throw new Error("Open a Super Admin section first.");
    applyingAction.current = true;
    try {
      await withControlImpact(action.kind === "scroll" ? null : pose.current, signal, window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        () => executeUIAction(moduleName, action, signal), (animation) => { hop.current?.cancel(); hop.current = animation; });
      narrationView.current = currentViewKey.current;
      if (readViewOutcome(moduleName)?.state === "empty") return "There are no records in this updated view for the selected source, period or filters. There is no data here to drill into. Choose a broader view when you want to continue.";
    } catch (error) { if (!signal.aborted) setRequestError(error instanceof Error ? error.message : "That view could not be updated."); throw error; }
    finally { applyingAction.current = false; }
  }, []);

  async function performActions(moduleName: SuperAdminModule, actions: AdminUIAction[] | ((signal: AbortSignal) => AsyncIterable<AnalyticsReportStep>), explainAfter: boolean | (() => boolean), summary?: () => string, explanation = "explain this", explanationStepIds?: string[], explanationFallback?: () => string, preparedExplanation?: () => TourStep) {
    if (actionRun.current || currentModule.current !== moduleName) throw new Error("The view changed. Please ask again.");
    const controller = new AbortController(); actionRun.current = controller;
    let continueTour = false;
    let stoppedOnEmpty = false;
    let explainedResults = false;
    narrationView.current = null;
    const summaries: string[] = [];
    const interrupt = (event: Event) => {
      if (event.isTrusted && event.target instanceof Element && !event.target.closest(".vin-tour-guide,.jdjs-assistant-widget")) {
        controller.abort(); actionWait.current?.(false); actionWait.current = null;
      }
    };
    document.addEventListener("pointerdown", interrupt, true); document.addEventListener("keydown", interrupt, true); document.addEventListener("wheel", interrupt, { capture: true, passive: true });
    try {
      let index = 0;
      for await (const action of typeof actions === "function" ? actions(controller.signal) : actions) {
        if (controller.signal.aborted || currentModule.current !== moduleName) throw new Error("Action stopped because the view changed.");
        if (action.kind === "read-analytics") {
          if (moduleName !== "Performance Analytics") throw new Error("Analytics reading requires its source tab to be open.");
          const snapshot = readAnalyticsSnapshot(action.source);
          const step: TourStep = { id: `read-${action.source}-${index}`, anchors: ["analytics-content"], title: "Reading this system’s analytics", text: analyticsSnapshotText(snapshot), evidence: `Read from this tab at ${new Date(snapshot.readAt).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila" })} PHT`, topics: [] };
          const finished = new Promise<boolean>(resolve => { actionWait.current = resolve; });
          setTourStep(step.id); setTour({ moduleName, steps: [step] }); setOpen(false);
          if (!await finished || controller.signal.aborted) throw new Error("The three-system summary was stopped. No incomplete summary was downloaded.");
          index++; continue;
        }
        if (action.kind === "navigate") {
          revealNavigation.current?.();
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
        const target = actionTarget(moduleName, action);
        if (!target || target.matches(":disabled") || target.closest("[inert]")) throw new Error("That control is unavailable in the current view.");
        const label = action.kind === "navigate" ? action.target : readUIControls(moduleName).find((control) => control.id === action.target)?.label ?? action.target;
        const finished = new Promise<boolean>((resolve) => { actionWait.current = resolve; });
        const step: TourStep = { id: `action-${index}-${action.target}`, anchors: [], title: label, text: action.say, topics: [], uiAction: action };
        setTourStep(step.id); setTour({ moduleName, steps: [step] }); setOpen(false); setInstant(false);
        const proceed = await finished;
        if (!proceed || controller.signal.aborted) throw new Error("Action stopped. Your completed view changes were kept.");
        const heldStep = { ...step, holding: explainAfter ? "Preparing the next explanation…" : "Updating this view…" };
        setTour({ moduleName, steps: [heldStep] });
        // Contact and the real UI operation share the same animation beat.
        await withControlImpact(action.kind === "scroll" ? null : pose.current, controller.signal, window.matchMedia("(prefers-reduced-motion: reduce)").matches, async () => {
          if (action.kind === "navigate") {
            if (!isSuperAdminModule(action.target) || !navigate.current?.(action.target, moduleName)) throw new Error("The destination could not be opened.");
            setTour({ moduleName: action.target, steps: [heldStep] });
            await waitForUI(action.target, controller.signal);
            moduleName = action.target;
          } else await executeUIAction(moduleName, action, controller.signal);
        }, (animation) => { hop.current?.cancel(); hop.current = animation; });
        const option = readUIControls(moduleName).find((control) => control.id === action.target)?.options?.find((option) => option.value === action.value)?.label;
        summaries.push(action.kind === "navigate" ? `Opened ${action.target}.` : action.kind === "select" ? `${label}: ${option ?? action.value}.` : action.kind === "scroll" ? `Scrolled ${action.value}.` : action.kind === "input" ? `Updated ${label}.` : `Selected ${label}.`);
        if (moduleName === "OLAP Explorer" && action.kind !== "navigate" && actionUpdatesResults(moduleName, action)) {
          setTour({ moduleName, steps: [{ ...heldStep, holding: "Reading the updated pivot and preparing its explanation…" }] });
          await explainUpdatedPivot({ view: liveDataView.current, readResult: readOlapDemoResult, signal: controller.signal,
            present: async (step) => {
              if (currentModule.current !== moduleName) throw new Error("The view changed before its results could be explained.");
              const resultStep = { ...step, id: `${step.id}-after-${index}`, continueLabel: "Continue" };
              const explained = new Promise<boolean>((resolve) => { actionWait.current = resolve; });
              setTourStep(resultStep.id); setTour({ moduleName, steps: [resultStep] });
              return explained;
            } });
          explainedResults = true;
        }
        index++;
        if (Array.isArray(actions) && actionUpdatesResults(moduleName, action)) {
          const resultModule = action.kind === "navigate" && isSuperAdminModule(action.target) ? action.target : moduleName;
          if (readViewOutcome(resultModule)?.state === "empty") {
            stoppedOnEmpty = true;
            summaries.push("The updated view has no matching records. I stopped the remaining actions instead of continuing through empty results.");
            break;
          }
        }
      }
      const id = ++sequence.current;
      setMessages((previous) => [...previous, { id, role: "assistant", status: "complete", text: summary?.() ?? summaries.join(" ") }]);
      setPresentedReplies((previous) => new Set([...previous, id]));
      continueTour = (typeof explainAfter === "function" ? explainAfter() : explainAfter) && !explainedResults && !stoppedOnEmpty && !controller.signal.aborted;
    } catch (error) {
      throw new AssistantRequestError(error instanceof Error ? error.message : "The view action could not finish.");
    } finally {
      actionWait.current = null; if (actionRun.current === controller) actionRun.current = null;
      document.removeEventListener("pointerdown", interrupt, true); document.removeEventListener("keydown", interrupt, true); document.removeEventListener("wheel", interrupt, true);
      if (mounted.current) {
        if (!continueTour) { setTour(null); setOpen(true); }
        setShowSuggestions(false);
      }
    }
    if (continueTour && mounted.current && preparedExplanation) {
      const step = preparedExplanation(); setTourStep(step.id); setTour({ moduleName, steps: [step] }); setOpen(false); return;
    }
    if (continueTour && mounted.current && !beginTour(currentModule.current, explanation, true, explanationStepIds, explanationFallback?.())) {
      setTour(null); setOpen(true); setRequestError("The page opened, but its walkthrough could not start. Please ask again.");
    }
  }

  useEffect(() => {
    if (actionRun.current || !tour || tour.moduleName === activeModule) return;
    const frame = requestAnimationFrame(() => setTour(null));
    return () => cancelAnimationFrame(frame);
  }, [activeModule, tour]);

  function beginTour(moduleName: unknown, question: string, keepGuide = false, stepIds?: string[], fallbackText?: string) {
    if (!isSuperAdmin || !isSuperAdminModule(moduleName)) return false;
    const steps = stepIds ? selectTourSteps(moduleName, stepIds) : planGuidedTour(moduleName, question);
    if (!steps.length) return false;
    tourPreparation.current?.abort();
    const controller = new AbortController();
    preparationModule.current = moduleName;
    const registeredView = liveDataView.current;
    narrationView.current = registeredView?.module === moduleName ? currentViewKey.current : null;
    tourPreparation.current = controller;
    hoverGreeting.stop(); setDataStatus(null); setTourLoading(true);
    if (!keepGuide) { setTour(null); setOpen(true); }
    setShowSuggestions(false); setInstant(false); setRequestError(null); setNavigationNotice(null);
    void (async () => {
      try {
        const response = await fetch("/api/faculty/assistant", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ module: moduleName, tour: true, ...(stepIds ? { tourStepIds: stepIds } : {}), view: registeredView?.module === moduleName ? registeredView : null,
            messages: [{ role: "user", content: question }] }), signal: controller.signal });
        if (!response.ok || !response.body) throw new Error("Walkthrough unavailable");
        let answer = "", completed = false;
        let context: Extract<ChatEvent, { type: "context" }> | null = null;
        for await (const event of readChatEvents(response.body)) {
          if (event.type === "error") throw new Error("Walkthrough interrupted");
          if (event.type === "context") { context = event; continue; }
          if (event.type === "token") { answer += event.text; if (answer.length > 24000) throw new Error("Walkthrough too long"); }
          if (event.type === "done") { completed = !event.truncated; break; }
        }
        if (!completed || !context) throw new Error("Incomplete walkthrough");
        const evidence = context.status === "available"
          ? `${context.sourceMode === "warehouse-snapshot" ? "Warehouse snapshot" : "Server data"} read at ${new Date(context.fetchedAt).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila" })} PHT`
          : "Current figures unavailable; this stop explains controls only.";
        const prepared = narratedTour(steps, answer, evidence).map((step) => moduleName === "OLAP Explorer" && step.id === "olap-results" ? groundOlapExplanation(step, readOlapDemoResult()) : step);
        if (controller.signal.aborted || !mounted.current || currentModule.current !== moduleName) return;
        setDataStatus(context); setTourStep(prepared[0].id); setTour({ moduleName, steps: prepared }); setOpen(false);
      } catch {
        if (tourPreparation.current === controller) narrationView.current = null;
        if (!controller.signal.aborted && mounted.current) {
          if (fallbackText && currentModule.current === moduleName) {
            narrationView.current = currentViewKey.current;
            const prepared = steps.map(step => ({ ...step, text: fallbackText, evidence: "Verified report preview and download response. AI narration was unavailable." }));
            setTourStep(prepared[0].id); setTour({ moduleName, steps: prepared }); setOpen(false); return;
          }
          setTour(null); setOpen(true);
          setRequestError("Vin could not prepare the data walkthrough. Please try “explain it” again.");
        }
      } finally {
        if (tourPreparation.current === controller) { tourPreparation.current = null; if (mounted.current) setTourLoading(false); }
      }
    })();
    return true;
  }

  useEffect(() => { draftValue.current = draft; }, [draft]);
  useLayoutEffect(() => {
    if (!input.current) return;
    if (!isMobile) { input.current.style.removeProperty("height"); return; }
    input.current.style.height = "auto";
    input.current.style.height = `${Math.min(96, input.current.scrollHeight)}px`;
  }, [draft, isMobile]);
  const followReplyProgress = useCallback(() => {
    if (!followLatest.current || scrollTimer.current !== null) return;
    scrollTimer.current = setTimeout(() => {
      scrollTimer.current = null;
      const scroller = history.current;
      if (!scroller || !followLatest.current) return;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: reduced ? "instant" : "smooth" });
    }, 80);
  }, []);

  // One persistent WebGL canvas moves into the composer without reloading.
  useLayoutEffect(() => {
    const origin = base.current, destination = activeTour ? tourDock.current : mascotTarget === "reply" ? replyDock.current : dock.current, element = flight.current;
    if (!origin || !destination || !element) return;
    if (activeTour && getComputedStyle(destination).visibility === "hidden") return;
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    // A held navigation step belongs to the new page without a second takeoff.
    const tourKey = activeTour ? tourStep : null;
    const newTourStep = !!tourKey && tourKey !== lastTourHop.current;
    if (newTourStep) tourTravelUntil.current = performance.now() + TOUR_JUMP_MS;
    const duration = motion.matches || instant ? 0 : activeTour ? Math.max(0, tourTravelUntil.current - performance.now()) : opening ? OPENING_FLIGHT_MS : MASCOT_TRAVEL_MS;
    element.style.transitionDuration = `${duration}ms`;
    const place = () => {
      if (!open && !activeTour) { element.style.visibility = "visible"; element.style.transform = "translate3d(0,0,0) scale(1)"; return; }
      const from = origin.getBoundingClientRect(), to = destination.getBoundingClientRect();
      const transform = !activeTour && mascotTarget === "reply" && destination.parentElement ? getComputedStyle(destination.parentElement).transform : "none";
      const riseOffset = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
      const viewport = history.current?.getBoundingClientRect();
      const clipped = history.current?.contains(destination) && viewport && (to.top < viewport.top || to.bottom > viewport.bottom);
      element.style.visibility = clipped ? "hidden" : "visible";
      element.style.transform = `translate3d(${to.left - from.left}px,${to.top - riseOffset - from.top}px,0) scale(${to.width / from.width})`;
    };
    place();
    if (!activeTour || newTourStep) hop.current?.cancel();
    if (newTourStep && !motion.matches && pose.current) {
      const target = destination.getBoundingClientRect();
      const start = element.getBoundingClientRect();
      const scale = target.width / origin.getBoundingClientRect().width;
      const lift = Math.min(96, Math.max(32, Math.min(start.top, target.top) - 16));
      hop.current = pose.current.animate(tourJumpFrames(scale, lift), {
        duration: TOUR_JUMP_MS, easing: "cubic-bezier(.77,0,.175,1)",
      });
    } else if (opening && !motion.matches && !instant && pose.current) {
      hop.current = pose.current.animate([
        { transform: "translateY(0) rotate(0deg)" },
        { transform: "translateY(-12px) rotate(-5deg)", offset: .45 },
        { transform: "translateY(0) rotate(0deg)" },
      ], { duration: 260, delay: OPENING_SPIN_MS, easing: "cubic-bezier(0.23,1,0.32,1)" });
    }
    lastTourHop.current = tourKey;
    const observer = new ResizeObserver(place);
    observer.observe(origin); observer.observe(destination);
    if (panel.current) observer.observe(panel.current);
    if (history.current) observer.observe(history.current);
    window.addEventListener("resize", place);
    const scroller = history.current;
    const followScroll = () => { if (history.current?.contains(destination)) element.style.transitionDuration = "0ms"; place(); };
    scroller?.addEventListener("scroll", followScroll, { passive: true });
    if (activeTour) document.addEventListener("scroll", place, true);
    const motionChanged = () => { hop.current?.cancel(); if (motion.matches) element.style.transitionDuration = "0ms"; place(); };
    motion.addEventListener("change", motionChanged);
    return () => { observer.disconnect(); window.removeEventListener("resize", place); scroller?.removeEventListener("scroll", followScroll); document.removeEventListener("scroll", place, true); motion.removeEventListener("change", motionChanged); if (!activeTour) hop.current?.cancel(); };
  }, [open, expanded, showSuggestions, instant, mascotTarget, latestReplyId, isMobile, activeTour, tourRevision, tourStep]);

  useLayoutEffect(() => {
    const turn = replyDock.current?.parentElement;
    if (!open || !turn || latestReplyId === null || !presentedReplies.has(latestReplyId) || animatedReplies.current.has(latestReplyId)) return;
    animatedReplies.current.add(latestReplyId);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const keyframes = reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
      { opacity: 0, transform: "translateY(18px)" },
      { opacity: 1, transform: "translateY(0)" },
    ];
    const options: KeyframeAnimationOptions = { duration: reduced ? 150 : REPLY_RISE_MS, easing: "cubic-bezier(.23,1,.32,1)", fill: "both" };
    const animations = [turn.animate(keyframes, options)];
    if (mascotTarget === "reply" && pose.current && !reduced) {
      hop.current?.cancel();
      // The avatar's feet and the reply's upper edge share the same rise.
      animations.push(pose.current.animate([
        { transform: "translateY(18px)" }, { transform: "translateY(0)" },
      ], options));
    }
    return () => animations.forEach((animation) => animation.cancel());
  }, [open, presentedReplies, latestReplyId, mascotTarget]);

  useLayoutEffect(() => {
    if (!open || !showSuggestions || instant || !speech.current) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animations = [speech.current.animate(reduced ? [
      { opacity: 0 }, { opacity: 1 },
    ] : [
      { opacity: 0, transform: "translateY(14px) scale(.97)" },
      { opacity: 1, transform: "translateY(-4px) scale(1)", offset: .72 },
      { opacity: 1, transform: "translateY(0) scale(1)" },
    ], { duration: reduced ? 150 : 280, delay: reduced ? 0 : OPENING_FLIGHT_MS, easing: "cubic-bezier(.23,1,.32,1)", fill: "both" })];
    if (!reduced) speech.current.querySelectorAll("button").forEach((button, index) => {
      animations.push(button.animate([
        { opacity: 0, transform: "translateY(5px)" },
        { opacity: 1, transform: "translateY(0)" },
      ], { duration: 180, delay: OPENING_FLIGHT_MS + 80 + index * 50, easing: "cubic-bezier(.23,1,.32,1)", fill: "both" }));
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [open, showSuggestions, instant]);

  useEffect(() => {
    if (!open) return;
    const focusFrame = requestAnimationFrame(() => {
      if (!isMobile) input.current?.focus({ preventScroll: true });
      else panel.current?.querySelector<HTMLButtonElement>('[data-assistant-close]')?.focus({ preventScroll: true });
    });
    const keydown = (event: KeyboardEvent) => {
      if (isMobile && event.key === "Tab") {
        const controls = Array.from(widget.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], textarea:not(:disabled)') ?? []).filter(element => element.getClientRects().length && !element.closest('[inert]') && getComputedStyle(element).visibility !== "hidden");
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
      if (event.key !== "Escape" || !widget.current?.contains(document.activeElement)) return;
      setInstant(true); setOpen(false); launcher.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", keydown);
    return () => { cancelAnimationFrame(focusFrame); document.removeEventListener("keydown", keydown); };
  }, [open, isMobile]);

  useEffect(() => {
    const scroller = history.current;
    if (!open || !scroller || latestMessageId === undefined) return;
    const shouldDock = latestRole === "assistant";
    let timer: ReturnType<typeof setTimeout>;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (shouldDock) {
        if (!draftValue.current.trim()) setMascotTarget("reply");
        const id = latestMessageId;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const reveal = setTimeout(() => {
          setPresentedReplies((previous) => previous.has(id) ? previous : new Set([...previous, id]));
          revealTimers.current.delete(reveal);
        }, reduced || instant ? 0 : MASCOT_TRAVEL_MS);
        revealTimers.current.add(reveal);
      }
    };
    const scrolling = () => { if (!done) { clearTimeout(timer); timer = setTimeout(finish, 100); } };
    scroller.addEventListener("scroll", scrolling, { passive: true });
    scroller.addEventListener("scrollend", finish);
    const frame = requestAnimationFrame(() => {
      const maximum = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
      const response = replyDock.current?.parentElement;
      const target = shouldDock && response ? Math.max(0, Math.min(maximum, response.offsetTop - 12)) : maximum;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const smooth = !reduced && Math.abs(scroller.scrollTop - target) > 1;
      scroller.scrollTo({ top: target, behavior: smooth ? "smooth" : "instant" });
      if (smooth) scrolling(); else finish();
    });
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); scroller.removeEventListener("scroll", scrolling); scroller.removeEventListener("scrollend", finish); };
  }, [latestMessageId, latestRole, open, instant]);

  useEffect(() => {
    const timers = revealTimers.current;
    mounted.current = true;
    return () => { mounted.current = false; request.current?.abort(); tourPreparation.current?.abort(); actionRun.current?.abort(); actionWait.current?.(false); if (scrollTimer.current) clearTimeout(scrollTimer.current); timers.forEach(clearTimeout); timers.clear(); };
  }, []);

  const close = (event?: MouseEvent<HTMLButtonElement>) => {
    setInstant(event ? event.detail === 0 : true); setOpen(false);
    launcher.current?.focus({ preventScroll: true });
  };
  const send = async (question: string) => {
    const text = question.trim().slice(0, 600);
    if (!text || pending || request.current || tourPreparation.current || actionRun.current) return;
    const destination = isSuperAdmin ? requestedAdminNavigation([{ role: "user", content: text }]) : null;
    const requestsControlAction = isSuperAdmin && directViewActions(activeModule, text, readUIControls(activeModule)).length > 0;
    if (!requestsReport(text) && !requestsControlAction && (!destination || destination === activeModule) && beginTour(activeModule, text)) {
      const userId = ++sequence.current, replyId = ++sequence.current;
      setMessages((previous) => [...previous, { id: userId, role: "user", text }, {
        id: replyId, role: "assistant", status: "complete", text: "I’ll read this section’s data and prepare a separate explanation for each stop, including the available figures and what they mean.",
      }]);
      setPresentedReplies((previous) => new Set([...previous, replyId]));
      setDraft(""); return;
    }
    const nextTicketPhase = conversationTicketPhase([...messages.filter(message => message.status !== "error").map(message => ({ role: message.role, content: message.text })), { role: "user", content: text }], ticketPhase);
    setTicketPhase(nextTicketPhase);
    const userId = ++sequence.current, replyId = ++sequence.current;
    const controller = new AbortController();
    const moduleAtRequest = activeModule;
    const viewAtRequest = dataView?.module === activeModule ? viewKey : null;
    request.current = controller;
    followLatest.current = true;
    const conversation: Array<{ role: "user" | "assistant"; content: string }> = [...messages.filter((message) => message.text.trim() && message.status !== "error").slice(-9).map((message) => ({ role: message.role, content: message.text.slice(0, 1800) })), { role: "user", content: text }];
    setPresentedReplies((previous) => new Set([...previous, ...messages.filter((message) => message.role === "assistant").map((message) => message.id)]));
    setMascotTarget("composer"); setShowSuggestions(false); setPending(true); setStreamingId(null); setRequestError(null); setNavigationNotice(null); setDataStatus(null);
    setMessages((previous) => [...previous.map(message => ({ ...message, actions: [] })), { id: userId, role: "user", text }]);
    setDraft(""); if (!isMobile) input.current?.focus({ preventScroll: true });
    let started = false, answer = "";
    let inferredTour: { moduleName: SuperAdminModule; steps: TourStep[] } | null = null;
    let readContext: Extract<ChatEvent, { type: "context" }> | null = null;
    let requestedActions: Extract<ChatEvent, { type: "actions" }> | null = null;
    let requestedDemo = false;
    let requestedReport: Extract<ChatEvent, { type: "report" }> | null = null;
    try {
      const response = await fetch(isSuperAdmin ? "/api/faculty/assistant" : "/api/assistant/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: conversation, ticketPhase: nextTicketPhase, ...(isSuperAdmin ? { module: activeModule, controls: readUIControls(activeModule), tourMode: "auto", view: dataView?.module === activeModule ? dataView : null } : {}) }), signal: controller.signal });
      if (!response.ok) {
        const problem = await response.json().catch(() => ({}));
        throw new AssistantRequestError(typeof problem.error === "string" ? problem.error : "The assistant could not connect. Please try again.");
      }
      if (!response.body) throw new Error("Missing stream");
      for await (const event of readChatEvents(response.body)) {
        if (!mounted.current) return;
        if (event.type === "error") throw new AssistantRequestError(event.message);
        if (event.type === "demo") {
          if (!isSuperAdmin || event.module !== moduleAtRequest || answer) throw new Error("Unexpected demo request");
          requestedDemo = true; continue;
        }
        if (event.type === "report") {
          if (!isSuperAdmin || event.module !== moduleAtRequest || answer) throw new Error("Unexpected report request");
          requestedReport = event; continue;
        }
        if (event.type === "actions") {
          if (!isSuperAdmin || event.module !== moduleAtRequest || answer) throw new Error("Unexpected action plan");
          requestedActions = event; continue;
        }
        if (event.type === "tour") {
          if (!isSuperAdmin || event.module !== moduleAtRequest || answer) throw new Error("Unexpected walkthrough");
          inferredTour = { moduleName: event.module, steps: selectTourSteps(event.module, event.stepIds) };
          setTourLoading(true);
          continue;
        }
        if (event.type === "context") { readContext = event; setDataStatus(event); continue; }
        if (event.type === "done") {
          if (requestedReport) {
            if (event.truncated || controller.signal.aborted || currentModule.current !== moduleAtRequest || (viewAtRequest && currentViewKey.current !== viewAtRequest)) throw new AssistantRequestError("The view changed. Please ask again.");
            const { module: sourceModule } = requestedReport;
            const visitThreeTabs = requestedReport.plan.kind === "summary" || (requestedReport.plan.kind === "analytics" && requestedReport.plan.scope === "all" && !requestedReport.plan.from && !requestedReport.plan.to);
            const plan = visitThreeTabs ? { ...requestedReport.plan, kind: "summary" as const } : requestedReport.plan;
            let combined: CapturedAnalyticsReport | null = null;
            let reportRows = 0;
            const selectedAnalyticsSource = liveDataView.current?.module === "Performance Analytics" ? liveDataView.current.filters.source : undefined;
            const startingSource = selectedAnalyticsSource === "equipment" || selectedAnalyticsSource === "maintenance" ? selectedAnalyticsSource : "clubs";
            await performActions(sourceModule, () => visitThreeTabs ? analyticsReportActions(sourceModule, readUIControls, readAnalyticsSnapshot,
              report => { if (!capturedAnalytics) throw new Error("The summary store is unavailable."); combined = report; capturedAnalytics.captureReport(report); },
              () => verifyReportResult(plan), rows => { reportRows = rows; }, startingSource) : reportActions(plan, sourceModule,
              () => readUIControls("Reports and Exports"), () => verifyReportResult(plan), (rows) => { reportRows = rows; }), true,
              () => {
                if (!reportRows) return "The report preview has no matching rows for these filters. No CSV was downloaded. I’ll explain the empty result.";
                const download = readReportDownload();
                return `Prepared the filtered CSV with ${download?.rows ?? reportRows} rows and sent it to your browser’s downloads${download?.partial ? " using the sources that responded; some coverage is unavailable" : ""}. I’ll explain the preview and its selected source and dates next.${combined ? `\n\n${combined.text}` : ""}`;
              },
              "Explain the preview results and actual numbers, selected system and date range, any missing source coverage, and whether there are zero matches. Do not repeat instructions or make claims about a file on disk.",
              ["report-preview"], () => {
                const source = plan.scope === "all" ? plan.kind === "audit" ? "all available modules" : "all three connected systems" : plan.scope;
                const format = plan.kind === "analytics" ? "analytics breakdown" : plan.kind === "monthly" ? "monthly summary" : plan.kind === "audit" ? "audit activity" : "individual record";
                return `${reportRows ? `The ${format} preview contains ${reportRows} rows for ${source}.` : `No rows match this ${format} for ${source}; no CSV was downloaded.`} The date range is ${plan.from || "all earlier dates"} through ${plan.to || "all later dates"}. ${reportRows ? "The CSV response was received and sent to your browser. The preview may show only its first 12 rows." : "Broaden the date range or choose another source to try again."} ${plan.kind === "analytics" ? "Totals, status, category and month are separate breakdowns of the same records; do not add those sections together." : ""} Check the coverage badges for sources that could not respond.`;
              }, visitThreeTabs ? () => ({ id: "three-system-summary", anchors: ["report-preview"], title: "Combined summary of the three systems", text: combined?.text ?? "The combined summary is unavailable.", topics: [], evidence: "Built from the readings captured on each Analytics tab; read times are included in the CSV." }) : undefined);
            answer = "Report workflow completed."; break;
          }
          if (requestedDemo) {
            if (controller.signal.aborted || event.truncated || currentModule.current !== "OLAP Explorer") throw new AssistantRequestError("The view changed. Please ask again.");
            const checks: string[] = [];
            const assessment = await loadOlapFocus(text, readUIControls("OLAP Explorer"), controller.signal);
            if (currentModule.current !== "OLAP Explorer" || controller.signal.aborted) throw new AssistantRequestError("The view changed. Please ask again.");
            checks.push(`Compared ${assessment.sourceMode}: ${assessment.comparison}.`);
            await performActions("OLAP Explorer", (signal) => olapDemoActions(() => readUIControls("OLAP Explorer"), readOlapDemoResult, signal, (note) => checks.push(note), assessment.focus), () => readOlapDemoResult().records > 0,
              () => `OLAP view demo finished using warehouse results. ${checks.join(" ")} This checks these view interactions, not the entire system.`, "explain the results");
            answer = "OLAP demonstration completed."; break;
          }
          if (requestedActions) {
            if (event.truncated || controller.signal.aborted || (viewAtRequest && currentViewKey.current !== viewAtRequest)) throw new AssistantRequestError("The view changed. Please ask again.");
            await performActions(requestedActions.module, requestedActions.actions, requestedActions.explainAfter);
            answer = "View actions completed.";
            break;
          }
          if (inferredTour) {
            if (event.truncated || !readContext || controller.signal.aborted) throw new Error("Incomplete walkthrough");
            if (currentModule.current !== moduleAtRequest || (viewAtRequest && currentViewKey.current !== viewAtRequest)) {
              setNavigationNotice("The page changed while I was preparing the walkthrough. Ask again for the current view.");
              break;
            }
            const evidence = readContext.status === "available"
              ? `${readContext.sourceMode === "warehouse-snapshot" ? "Warehouse snapshot" : "Server data"} read at ${new Date(readContext.fetchedAt).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila" })} PHT`
              : "Current figures unavailable; this stop explains controls only.";
            const steps = narratedTour(inferredTour.steps, answer, evidence).map((step) => inferredTour?.moduleName === "OLAP Explorer" && step.id === "olap-results" ? groundOlapExplanation(step, readOlapDemoResult()) : step);
            const narratedModule = inferredTour.moduleName;
            narrationView.current = viewAtRequest;
            hoverGreeting.stop(); setTourStep(steps[0].id); setTour({ moduleName: inferredTour.moduleName, steps });
            setOpen(false); setInstant(false);
            setMessages((previous) => [...previous, { id: replyId, role: "assistant", status: "complete", text: `I’ll walk through ${narratedModule}, explaining the relevant containers and their available figures.` }]);
            setPresentedReplies((previous) => new Set([...previous, replyId]));
            break;
          }
          const actions = isSuperAdmin ? [] : contextualReplyActions(event.actions, answer, conversation, nextTicketPhase, event.truncated);
          setMessages((previous) => previous.map((message) => message.id === replyId ? { ...message, actions, truncated: !!event.truncated } : message));
          if (actions.includes("proceed_send_ticket")) setTicketPhase("collecting");
          if (event.truncated) setRequestError("The reply reached its length limit. You can ask me to continue.");
          if (isSuperAdmin && !controller.signal.aborted && !event.truncated && isSuperAdminModule(event.navigation) && navigate.current) {
            if (!isSuperAdminModule(moduleAtRequest)) throw new AssistantRequestError("The section changed. Please ask again.");
            await performActions(moduleAtRequest, [{ kind: "navigate", target: event.navigation, say: `I’ll open ${event.navigation} from the sidebar so we can work with that section.` }], planGuidedTour(event.navigation, text).length > 0);
          }
          break;
        }
        answer += event.text;
        if (answer.length > 24000) throw new Error("Response too long");
        if (inferredTour) continue;
        if (!started) {
          started = true;
          setStreamingId(replyId);
          setMessages((previous) => [...previous, { id: replyId, role: "assistant", text: event.text, status: "streaming" }]);
        } else setMessages((previous) => previous.map((message) => message.id === replyId ? { ...message, text: message.text + event.text } : message));
      }
      if (!answer.trim()) throw new Error("Empty reply");
      if (mounted.current) setMessages((previous) => previous.map((message) => message.id === replyId ? { ...message, status: "complete" } : message));
    } catch (error) {
      if (!mounted.current) return;
      const stopped = controller.signal.aborted;
      setRequestError(stopped ? "Response stopped. You can send another question." : error instanceof AssistantRequestError ? error.message : error instanceof ChatStreamError ? "The connection ended before the reply finished. Please try again." : "The assistant could not connect. Please try again shortly.");
      if (started) setMessages((previous) => previous.map((message) => message.id === replyId ? { ...message, actions: [], truncated: true, status: stopped ? "complete" : "error" } : message));
    } finally {
      if (request.current === controller) request.current = null;
      if (mounted.current) { setPending(false); setStreamingId(null); setTourLoading(false); }
    }
  };
  const sendTicket = async (sourceMessageId: number, draftText: string) => {
    if (isSuperAdmin) return;
    const source = messages[messages.length - 1];
    const completeDraft = extractTicketDraft(draftText);
    if (pending || request.current || source?.id !== sourceMessageId || source.status !== "complete" || !activeReplyActions.includes("proceed_send_ticket") || !completeDraft) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setRequestError(null);
    const confirmId = ++sequence.current;
    try {
      const response = await fetch("/api/assistant/ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftText: completeDraft,
          messages: messages.map((m) => ({ role: m.role, text: m.text })),
        }), signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.sent !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not send request ticket.");
      }
      if (!mounted.current) return;
      setTicketPhase("submitted");
      setMessages((previous) => [
        ...previous.map((m) => ({ ...m, actions: [] })),
        {
          id: confirmId,
          role: "assistant",
          text: "Your request ticket has been sent to JDJS University Admissions Support. Our team will review it and reach out to you via email.",
          status: "complete",
          actions: [],
        },
      ]);
      setPresentedReplies((previous) => new Set([...previous, confirmId]));
    } catch (error) {
      if (mounted.current) setRequestError(error instanceof Error ? error.message : "Could not send request ticket.");
    } finally {
      if (request.current === controller) request.current = null;
      if (mounted.current) setPending(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); send(draft); };
  const dockRow = <div className="jdjs-assistant-dock-row" data-active={showSuggestions || mascotTarget === "composer"}>
    <div ref={dock} className="jdjs-assistant-dock" aria-hidden="true" />
    {showSuggestions ? <div ref={speech} className="jdjs-assistant-speech" id={suggestionsId}><p>Where shall we start?</p><div className="jdjs-assistant-suggestions">{suggestions.map((question) => <button key={question} type="button" disabled={pending} onClick={() => void send(question)}>{question}<span aria-hidden="true">↗</span></button>)}</div></div> : <p className="jdjs-assistant-dock-note">{pending ? "Your JDJS assistant" : "Ask me about JDJS"}</p>}
  </div>;

  return portalHost ? createPortal(
    <aside ref={widget} className="jdjs-assistant-widget" data-open={open} data-touring={!!activeTour} data-expanded={expanded} data-instant={instant} data-mascot-target={mascotTarget} aria-label={isSuperAdmin ? "Vin Super Admin help" : "Admissions help"}>
      <section ref={panel} className="jdjs-assistant-panel" id={panelId} role="dialog" aria-modal={isMobile && open} aria-labelledby={titleId} aria-hidden={!open} inert={!open}>
        <header className="jdjs-assistant-header">
          <div className="jdjs-assistant-identity">
            <span className="jdjs-assistant-crest"><Image src={headerLogo} alt="JDJS University logo" width={36} height={38} /></span>
            <div><h2 id={titleId}>{isSuperAdmin ? "Vin · Super Admin" : "JDJS Assistant"}</h2><span className="jdjs-assistant-subtitle">{isSuperAdmin ? activeModule ?? "Your dashboard guide" : "Your admissions guide"}</span></div>
          </div>
          <div className="jdjs-assistant-controls">
            {!isMobile && <button type="button" className="jdjs-assistant-control" aria-label={expanded ? "Restore chat size" : "Expand chat"} aria-pressed={expanded} onClick={(event) => { setInstant(event.detail === 0); setExpanded(!expanded); }}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">{expanded ? <path d="M9 3v6H3m12 12v-6h6M9 9 3 3m12 12 6 6" /> : <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />}</svg></button>}
            <button type="button" className="jdjs-assistant-control" aria-label="Minimize chat" onClick={close}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 16h14" /></svg></button>
            <button type="button" data-assistant-close className="jdjs-assistant-control" aria-label={isSuperAdmin ? "Close Super Admin chat" : "Close admissions chat"} onClick={close}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
          </div>
        </header>
        <div ref={history} className="jdjs-assistant-history" onWheel={(event) => { if (event.deltaY < 0) followLatest.current = false; }} onTouchStart={() => { followLatest.current = false; }}>
          <div className="jdjs-assistant-welcome"><h3><TypewriterText key={`title-${open}`} text={welcomeTitle} active={open} instant={instant} /></h3><p><TypewriterText key={`description-${open}`} text={welcomeDescription} active={open} instant={instant} delay={welcomeTitle.length * 18 + 100} /></p></div>
          {isMobile && showSuggestions && dockRow}
          <div className="jdjs-assistant-messages" role="log" aria-label={isSuperAdmin ? "Super Admin conversation" : "Admissions conversation"} aria-live="polite" aria-relevant="additions text">
            {messages.map((message) => <div key={message.id} className={`jdjs-assistant-turn jdjs-assistant-turn--${message.role}`} data-presented={message.role === "user" || presentedReplies.has(message.id)} aria-hidden={message.role === "assistant" && !presentedReplies.has(message.id)} inert={message.role === "assistant" && !presentedReplies.has(message.id)}>
              {message.id === latestReplyId && <div ref={replyDock} className="jdjs-assistant-reply-dock" aria-hidden="true" />}
              {message.id === latestReplyId && mascotTarget === "reply" && presentedReplies.has(message.id) && <p className="jdjs-assistant-reply-note">{pending ? "Your assistant is replying…" : "Have another question?"}</p>}
              <div className={`jdjs-assistant-message jdjs-assistant-message--${message.role}`}><span className="jdjs-assistant-sr-only">{message.role === "user" ? "You" : "JDJS Assistant"}: </span><p>{message.role === "user" ? message.text : <StreamingReply text={message.text} active={presentedReplies.has(message.id)} streaming={message.status === "streaming"} onProgress={message.id === latestReplyId ? followReplyProgress : undefined} />}</p>
                {message.id === latestMessageId && !!activeReplyActions.length && <div className="jdjs-assistant-reply-actions" role="group" aria-label="Suggested next steps">{activeReplyActions.map((id) => {
                  const action = replyActions[id];
                  if (!action) return null;
                  return "href" in action ? <a key={id} href={action.href} onClick={() => { if (isMobile) close(); }}>{action.label}<span aria-hidden="true">↗</span></a> : "sendTicket" in action ? <button key={id} type="button" disabled={pending} onClick={() => void sendTicket(message.id, message.text)}>{action.label}<span aria-hidden="true">↗</span></button> : <button key={id} type="button" disabled={pending} onClick={() => void send(action.question)}>{action.label}<span aria-hidden="true">↗</span></button>;
                })}</div>}
              </div>
            </div>)}
          </div>
          {pending && streamingId === null && !tourLoading && <p className="jdjs-assistant-pending" role="status">Thinking about your question…</p>}
          {tourLoading && <p className="jdjs-assistant-pending" role="status">Reading the data and preparing each walkthrough stop… <button type="button" onClick={() => { tourPreparation.current?.abort(); request.current?.abort(); }}>Cancel</button></p>}
          {requestError && <p className="jdjs-assistant-error" role="alert">{requestError}</p>}
          {navigationNotice && <p className="jdjs-assistant-pending" role="status">{navigationNotice}</p>}
          {isSuperAdmin && dataStatus && <p className="jdjs-assistant-pending" role="status">{dataStatus.status === "available"
            ? `${dataStatus.sourceMode === "warehouse-snapshot" ? "Warehouse snapshot" : "Server data"} read for ${dataStatus.module} at ${new Date(dataStatus.fetchedAt).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila" })} PHT`
            : dataStatus.status === "unsupported" ? "This section currently provides interface guidance, without a data summary." : "The current data read failed; figures could not be verified."}</p>}
        </div>
        <div className="jdjs-assistant-composer-area">
          {(!isMobile || !showSuggestions) && dockRow}
          <form className="jdjs-assistant-composer" onSubmit={submit}>
            <label className="jdjs-assistant-sr-only" htmlFor={inputId}>{isSuperAdmin ? "Your Super Admin question" : "Your admissions question"}</label>
            <textarea ref={input} id={inputId} rows={isMobile ? 1 : 2} enterKeyHint="send" maxLength={600} value={draft} onFocus={() => { setMascotTarget("composer"); if (isMobile) setShowSuggestions(false); }} onChange={(event) => { setDraft(event.target.value); setMascotTarget("composer"); }} placeholder="Ask about JDJS…" onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(draft); } }} />
            <div className="jdjs-assistant-composer-footer"><span><i aria-hidden="true" />{isSuperAdmin ? "AI dashboard guide" : "AI admissions assistant"}</span>{pending ? <button type="button" className="jdjs-assistant-send" onClick={() => request.current?.abort()} aria-label="Stop response"><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="2" /></svg></button> : <button type="submit" className="jdjs-assistant-send" disabled={!draft.trim()} aria-label="Send message"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg></button>}</div>
          </form>
        </div>
      </section>
      {activeTour && <GuidedTour moduleName={activeTour.moduleName} steps={activeTour.steps} dockRef={tourDock} onDockMoved={refreshTourDock} onStep={setTourStep} onFinish={finishTour} onAction={applyWalkthroughAction} />}
      <div ref={base} className="jdjs-assistant-launcher-base"><div ref={flight} className="jdjs-assistant-flight" onPointerEnter={(event) => { if (event.pointerType === "mouse" || event.pointerType === "pen") hoverGreeting.start(); }} onPointerLeave={hoverGreeting.stop} onFocus={hoverGreeting.start} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hoverGreeting.stop(); }}><button ref={launcher} type="button" className="jdjs-assistant-launcher" aria-label={activeTour ? "Stop walkthrough and open chat" : isSuperAdmin ? open ? "Show suggested Super Admin questions" : "Open Vin Super Admin assistant" : open ? "Show suggested admissions questions" : "Open admissions assistant"} aria-expanded={activeTour ? true : open ? showSuggestions : false} aria-controls={activeTour ? "vin-guided-tour" : open ? (showSuggestions ? suggestionsId : undefined) : panelId} onClick={(event) => { if (activeTour) { finishTour(false); return; } hoverGreeting.stop(); setInstant(event.detail === 0); if (open) { setMascotTarget("composer"); setShowSuggestions(!showSuggestions); } else { setShowSuggestions(true); setMascotTarget("composer"); setOpen(true); } }}>
        {!open && !activeTour && <span className="jdjs-assistant-hint">{hoverGreeting.greeting}</span>}
        <div ref={pose} className="jdjs-assistant-pose"><AssistantMascot docked={open || !!activeTour} animateTransition={!instant} /></div>
      </button>{!open && hoverGreeting.needsVoiceClick && <button type="button" className="jdjs-assistant-voice-enable" onClick={hoverGreeting.play} aria-label="Play Vin’s greeting">Hear Vin <span aria-hidden="true">♪</span></button>}</div></div>
    </aside>, portalHost
  ) : null;
}
