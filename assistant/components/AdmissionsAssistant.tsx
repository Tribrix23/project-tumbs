"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Image from "next/image";
import headerLogo from "@/assistant/logo.png";
import { AssistantMascot } from "./AssistantMascot";
import { TypewriterText } from "./TypewriterText";
import { StreamingReply } from "./StreamingReply";
import { useMascotGreeting } from "./useMascotGreeting";
import { useMobileChatViewport } from "./useMobileChatViewport";
import { readChatEvents, ChatStreamError } from "../lib/chat-stream";
import { replyActions, contextualReplyActions, conversationTicketPhase, extractTicketDraft, type TicketPhase } from "../lib/reply-actions";
import { MASCOT_TRAVEL_MS, OPENING_FLIGHT_MS, OPENING_SPIN_MS, REPLY_RISE_MS } from "./assistant-motion";
import "./admissions-assistant.css";

const suggestions = ["How do I apply?", "What are the application steps?", "I already have an account"];
const welcomeTitle = "Hello, future JDJS student!";
const welcomeDescription = "I’m here to help with your application. What would you like to know?";
type Message = { id: number; role: "user" | "assistant"; text: string; status?: "streaming" | "complete" | "error"; actions?: string[]; truncated?: boolean };
class AssistantRequestError extends Error {}

export default function AdmissionsAssistant() {
  const [open, setOpen] = useState(false);
  const hoverGreeting = useMascotGreeting(open);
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
  const activeReplyActions = latestMessage?.role === "assistant" && latestMessage.status === "complete" && !pending
    ? contextualReplyActions(latestMessage.actions, latestMessage.text, messages.slice(0, -1).map(message => ({ role: message.role, content: message.text })), ticketPhase, latestMessage.truncated)
    : [];
  const latestRole = messages[messages.length - 1]?.role;
  const panelId = useId(), titleId = useId(), inputId = useId(), suggestionsId = useId();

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
    const origin = base.current, destination = mascotTarget === "reply" ? replyDock.current : dock.current, element = flight.current;
    if (!origin || !destination || !element) return;
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const duration = motion.matches || instant ? 0 : opening ? OPENING_FLIGHT_MS : MASCOT_TRAVEL_MS;
    element.style.transitionDuration = `${duration}ms`;
    const place = () => {
      if (!open) { element.style.visibility = "visible"; element.style.transform = "translate3d(0,0,0) scale(1)"; return; }
      const from = origin.getBoundingClientRect(), to = destination.getBoundingClientRect();
      const transform = mascotTarget === "reply" && destination.parentElement ? getComputedStyle(destination.parentElement).transform : "none";
      const riseOffset = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
      const viewport = history.current?.getBoundingClientRect();
      const clipped = history.current?.contains(destination) && viewport && (to.top < viewport.top || to.bottom > viewport.bottom);
      element.style.visibility = clipped ? "hidden" : "visible";
      element.style.transform = `translate3d(${to.left - from.left}px,${to.top - riseOffset - from.top}px,0) scale(${to.width / from.width})`;
    };
    place();
    hop.current?.cancel();
    if (opening && !motion.matches && !instant && pose.current) {
      hop.current = pose.current.animate([
        { transform: "translateY(0) rotate(0deg)" },
        { transform: "translateY(-12px) rotate(-5deg)", offset: .45 },
        { transform: "translateY(0) rotate(0deg)" },
      ], { duration: 260, delay: OPENING_SPIN_MS, easing: "cubic-bezier(0.23,1,0.32,1)" });
    }
    const observer = new ResizeObserver(place);
    observer.observe(origin); observer.observe(destination);
    if (panel.current) observer.observe(panel.current);
    if (history.current) observer.observe(history.current);
    window.addEventListener("resize", place);
    const scroller = history.current;
    const followScroll = () => { if (history.current?.contains(destination)) element.style.transitionDuration = "0ms"; place(); };
    scroller?.addEventListener("scroll", followScroll, { passive: true });
    const motionChanged = () => { hop.current?.cancel(); place(); };
    motion.addEventListener("change", motionChanged);
    return () => { observer.disconnect(); window.removeEventListener("resize", place); scroller?.removeEventListener("scroll", followScroll); motion.removeEventListener("change", motionChanged); hop.current?.cancel(); };
  }, [open, expanded, showSuggestions, instant, mascotTarget, latestReplyId, isMobile]);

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
      else panel.current?.querySelector<HTMLButtonElement>('[aria-label="Close admissions chat"]')?.focus({ preventScroll: true });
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
    return () => { mounted.current = false; request.current?.abort(); if (scrollTimer.current) clearTimeout(scrollTimer.current); timers.forEach(clearTimeout); timers.clear(); };
  }, []);

  const close = (event?: MouseEvent<HTMLButtonElement>) => {
    setInstant(event ? event.detail === 0 : true); setOpen(false);
    launcher.current?.focus({ preventScroll: true });
  };
  const send = async (question: string) => {
    const text = question.trim().slice(0, 600);
    if (!text || pending || request.current) return;
    const nextTicketPhase = conversationTicketPhase([...messages.filter(message => message.status !== "error").map(message => ({ role: message.role, content: message.text })), { role: "user", content: text }], ticketPhase);
    setTicketPhase(nextTicketPhase);
    const userId = ++sequence.current, replyId = ++sequence.current;
    const controller = new AbortController();
    request.current = controller;
    followLatest.current = true;
    const conversation: Array<{ role: "user" | "assistant"; content: string }> = [...messages.filter((message) => message.text.trim() && message.status !== "error").slice(-9).map((message) => ({ role: message.role, content: message.text.slice(0, 1800) })), { role: "user", content: text }];
    setPresentedReplies((previous) => new Set([...previous, ...messages.filter((message) => message.role === "assistant").map((message) => message.id)]));
    setMascotTarget("composer"); setShowSuggestions(false); setPending(true); setStreamingId(null); setRequestError(null);
    setMessages((previous) => [...previous.map(message => ({ ...message, actions: [] })), { id: userId, role: "user", text }]);
    setDraft(""); if (!isMobile) input.current?.focus({ preventScroll: true });
    let started = false, answer = "";
    try {
      const response = await fetch("/api/assistant/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: conversation, ticketPhase: nextTicketPhase }), signal: controller.signal });
      if (!response.ok) {
        const problem = await response.json().catch(() => ({}));
        throw new AssistantRequestError(typeof problem.error === "string" ? problem.error : "The assistant could not connect. Please try again.");
      }
      if (!response.body) throw new Error("Missing stream");
      for await (const event of readChatEvents(response.body)) {
        if (!mounted.current) return;
        if (event.type === "error") throw new AssistantRequestError(event.message);
        if (event.type === "done") {
          const actions = contextualReplyActions(event.actions, answer, conversation, nextTicketPhase, event.truncated);
          setMessages((previous) => previous.map((message) => message.id === replyId ? { ...message, actions, truncated: !!event.truncated } : message));
          if (actions.includes("proceed_send_ticket")) setTicketPhase("collecting");
          if (event.truncated) setRequestError("The reply reached its length limit. You can ask me to continue.");
          break;
        }
        answer += event.text;
        if (answer.length > 24000) throw new Error("Response too long");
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
      if (mounted.current) { setPending(false); setStreamingId(null); }
    }
  };
  const sendTicket = async (sourceMessageId: number, draftText: string) => {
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

  return (
    <aside ref={widget} className="jdjs-assistant-widget" data-open={open} data-expanded={expanded} data-instant={instant} data-mascot-target={mascotTarget} aria-label="Admissions help">
      <section ref={panel} className="jdjs-assistant-panel" id={panelId} role="dialog" aria-modal={isMobile && open} aria-labelledby={titleId} aria-hidden={!open} inert={!open}>
        <header className="jdjs-assistant-header">
          <div className="jdjs-assistant-identity">
            <span className="jdjs-assistant-crest"><Image src={headerLogo} alt="JDJS University logo" width={36} height={38} /></span>
            <div><h2 id={titleId}>JDJS Assistant</h2><span className="jdjs-assistant-subtitle">Your admissions guide</span></div>
          </div>
          <div className="jdjs-assistant-controls">
            {!isMobile && <button type="button" className="jdjs-assistant-control" aria-label={expanded ? "Restore chat size" : "Expand chat"} aria-pressed={expanded} onClick={(event) => { setInstant(event.detail === 0); setExpanded(!expanded); }}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">{expanded ? <path d="M9 3v6H3m12 12v-6h6M9 9 3 3m12 12 6 6" /> : <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />}</svg></button>}
            <button type="button" className="jdjs-assistant-control" aria-label="Minimize chat" onClick={close}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M5 16h14" /></svg></button>
            <button type="button" className="jdjs-assistant-control" aria-label="Close admissions chat" onClick={close}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
          </div>
        </header>
        <div ref={history} className="jdjs-assistant-history" onWheel={(event) => { if (event.deltaY < 0) followLatest.current = false; }} onTouchStart={() => { followLatest.current = false; }}>
          <div className="jdjs-assistant-welcome"><h3><TypewriterText key={`title-${open}`} text={welcomeTitle} active={open} instant={instant} /></h3><p><TypewriterText key={`description-${open}`} text={welcomeDescription} active={open} instant={instant} delay={welcomeTitle.length * 18 + 100} /></p></div>
          {isMobile && showSuggestions && dockRow}
          <div className="jdjs-assistant-messages" role="log" aria-label="Admissions conversation" aria-live="polite" aria-relevant="additions text">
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
          {pending && streamingId === null && <p className="jdjs-assistant-pending" role="status">Thinking about your question…</p>}
          {requestError && <p className="jdjs-assistant-error" role="alert">{requestError}</p>}
        </div>
        <div className="jdjs-assistant-composer-area">
          {(!isMobile || !showSuggestions) && dockRow}
          <form className="jdjs-assistant-composer" onSubmit={submit}>
            <label className="jdjs-assistant-sr-only" htmlFor={inputId}>Your admissions question</label>
            <textarea ref={input} id={inputId} rows={isMobile ? 1 : 2} enterKeyHint="send" maxLength={600} value={draft} onFocus={() => { setMascotTarget("composer"); if (isMobile) setShowSuggestions(false); }} onChange={(event) => { setDraft(event.target.value); setMascotTarget("composer"); }} placeholder="Ask about JDJS…" onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(draft); } }} />
            <div className="jdjs-assistant-composer-footer"><span><i aria-hidden="true" />AI admissions assistant</span>{pending ? <button type="button" className="jdjs-assistant-send" onClick={() => request.current?.abort()} aria-label="Stop response"><svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="2" /></svg></button> : <button type="submit" className="jdjs-assistant-send" disabled={!draft.trim()} aria-label="Send message"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6" /></svg></button>}</div>
          </form>
        </div>
      </section>
      <div ref={base} className="jdjs-assistant-launcher-base"><div ref={flight} className="jdjs-assistant-flight" onPointerEnter={(event) => { if (event.pointerType === "mouse" || event.pointerType === "pen") hoverGreeting.start(); }} onPointerLeave={hoverGreeting.stop} onFocus={hoverGreeting.start} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) hoverGreeting.stop(); }}><button ref={launcher} type="button" className="jdjs-assistant-launcher" aria-label={open ? "Show suggested admissions questions" : "Open admissions assistant"} aria-expanded={open ? showSuggestions : false} aria-controls={open ? (showSuggestions ? suggestionsId : undefined) : panelId} onClick={(event) => { hoverGreeting.stop(); setInstant(event.detail === 0); if (open) { setMascotTarget("composer"); setShowSuggestions(!showSuggestions); } else { setShowSuggestions(true); setMascotTarget("composer"); setOpen(true); } }}>
        {!open && <span className="jdjs-assistant-hint">{hoverGreeting.greeting}</span>}
        <div ref={pose} className="jdjs-assistant-pose"><AssistantMascot docked={open} animateTransition={!instant} /></div>
      </button>{!open && hoverGreeting.needsVoiceClick && <button type="button" className="jdjs-assistant-voice-enable" onClick={hoverGreeting.play} aria-label="Play Vin’s greeting">Hear Vin <span aria-hidden="true">♪</span></button>}</div></div>
    </aside>
  );
}
