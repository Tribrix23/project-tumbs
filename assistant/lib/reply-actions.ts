export type ReplyAction =
  | { label: string; question: string }
  | { label: string; href: string }
  | { label: string; sendTicket: true };

// The model selects IDs; the application owns the actual buttons and URLs.
export const replyActions: Record<string, ReplyAction> = {
  steps: { label: "Application steps", question: "What are the JDJS application steps?" },
  registration_fields: { label: "What do I need to register?", question: "What information does the JDJS registration form ask for?" },
  exams: { label: "About entrance exams", question: "What are the published JDJS entrance exam steps?" },
  account_help: { label: "I already have an account", question: "How do I access my existing JDJS applicant account?" },
  create_ticket: { label: "Create request ticket", question: "Yes, please create a support request ticket for me." },
  proceed_send_ticket: { label: "Proceed & Send", sendTicket: true },
  cancel_ticket: { label: "Do not send", question: "No, do not send the request ticket." },
  open_registration: { label: "Go to registration", href: "/apply#registration-title" },
  open_steps: { label: "View application steps", href: "/apply#steps" },
  open_faq: { label: "View FAQs", href: "/apply#faq" },
  open_applications: { label: "View applications", href: "/apply#applications" },
  open_login: { label: "Open applicant login", href: "/login" },
  open_terms: { label: "Terms & conditions", href: "/terms" },
  open_privacy: { label: "Privacy policy", href: "/privacy" },
};

export function validActionIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && Object.hasOwn(replyActions, id)))].slice(0, 3);
}

export type TicketPhase = "idle" | "collecting" | "submitted" | "cancelled";
type ReplyTurn = { role: "user" | "assistant"; content: string };
const ticketControlIds = new Set(["create_ticket", "proceed_send_ticket", "cancel_ticket"]);
const ticketMention = /\b(?:(?:support|help|assistance)\s+(?:request|ticket|email)|(?:request\s+)?ticket)\b/i;
const ticketOffer = (text: string) => ticketMention.test(text) && /\b(?:would you like|want me to|(?:I|we) can (?:help|create|open|prepare|draft|file|raise)|shall I|should I|can I)\b/i.test(text);
const asksForTicketDetails = (text: string) => /(?:what(?:'s| is| are)|please (?:share|provide)|(?:could|can) you (?:share|provide)|tell me).{0,70}(?:your (?:full )?name|your(?: registered)? email|your applicant|account status)/i.test(text);

export function ticketPhaseAfterMessage(phase: TicketPhase, text: string, previousReply = ""): TicketPhase {
  if (/\b(?:cancel|do not|don't|dont|stop)\b.{0,40}\b(?:ticket|request|email|send)\b|^(?:no(?: thanks)?|cancel|never mind|nevermind)[.!]?$/i.test(text.trim())) return "cancelled";
  const asksHow = /^(?:what|how|where|when|why)\b|^(?:can|could|should|may)\s+I\b|\b(?:how (?:do|can|to)|what (?:is|are)|where (?:do|can))\b/i.test(text.trim());
  const request = /\b(?:create|open|start|file|raise|submit|send|draft|make|prepare)\b.{0,45}\b(?:ticket|support (?:request|email))\b/i.test(text);
  if (!asksHow && request && !/\b(?:already|have|has)\b.{0,15}\b(?:sent|submitted|created|filed)\b/i.test(text)) return "collecting";
  if (phase === "idle" && ticketOffer(previousReply) && /^(?:yes|sure|okay|ok|please do|go ahead)(?:\b|[.!])/i.test(text.trim())) return "collecting";
  return phase;
}

export function conversationTicketPhase(messages: readonly ReplyTurn[], hint?: unknown): TicketPhase {
  const latest = messages[messages.length - 1];
  const previous = messages.slice(0, -1).reverse().find(turn => turn.role === "assistant")?.content ?? "";
  if (["collecting", "submitted", "cancelled"].includes(hint as string)) return ticketPhaseAfterMessage(hint as TicketPhase, latest?.content ?? "", previous);
  let phase: TicketPhase = "idle", previousReply = "";
  for (const turn of messages) {
    if (turn.role === "user") phase = ticketPhaseAfterMessage(phase, turn.content, previousReply);
    else {
      previousReply = turn.content;
      if (/your request ticket has been sent to JDJS University Admissions Support/i.test(turn.content)) phase = "submitted";
      else if (phase === "idle" && extractTicketDraft(turn.content)) phase = "collecting";
    }
  }
  return phase;
}

export function extractTicketDraft(answer: string): string | null {
  const start = answer.search(/(?:^|\n)\s*Subject\s*:/i);
  if (start < 0) return null;
  const draft = answer.slice(start).split(/\n\s*(?:would you like me to|shall I|should I|do you want me to|please confirm|ready to (?:send|submit)|would you like to proceed)/i)[0].trim();
  if (!/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(draft)
    || !/(?:^|\n)\s*(?:Dear\b|Hello\b|To (?:the )?JDJS)/i.test(draft)
    || draft.split(/\s+/).length < 30) return null;
  if (asksForTicketDetails(answer)) return null;
  return draft;
}

export function contextualReplyActions(value: unknown, answer: string, messages: readonly ReplyTurn[], phase: TicketPhase, truncated = false): string[] {
  if (truncated) return [];
  // The completed draft itself is the review step. A missing prior phase or
  // missing model metadata must not hide the user's explicit send/cancel choice.
  if (phase !== "submitted" && phase !== "cancelled" && extractTicketDraft(answer)) return ["proceed_send_ticket", "cancel_ticket"];
  // A collection question needs a typed reply, never another submission button.
  if (phase === "collecting") return [];
  if (asksForTicketDetails(answer)) return [];
  const actions = validActionIds(value).filter(id => !ticketControlIds.has(id));
  if (phase !== "idle") return actions;
  const question = messages[messages.length - 1]?.content ?? "";
  const unresolvedProblem = /\b(?:can(?:not|'t)|unable|fail(?:ed|ing)?|error|issue|problem|disqualified|blocked|stuck|not working|forgot|lost|rejected)\b/i.test(question);
  // A clear support offer is enough to provide its action even when the model
  // omits metadata or calls it a support request/email instead of a ticket.
  if (unresolvedProblem && ticketOffer(answer)) return ["create_ticket", ...actions].slice(0, 3);
  return actions;
}

const marker = "[[JDJS_ACTIONS:";
export class ReplyActionParser {
  private pending = "";
  private metadata: string | null = null;

  push(text: string): string {
    if (this.metadata !== null) { this.metadata = (this.metadata + text).slice(0, 1024); return ""; }
    this.pending += text;
    const start = this.pending.indexOf(marker);
    if (start >= 0) {
      const visible = this.pending.slice(0, start);
      this.metadata = this.pending.slice(start, start + 1024);
      this.pending = "";
      return visible;
    }
    // Hold only the suffix that might be a marker split across network chunks.
    let held = Math.min(marker.length - 1, this.pending.length);
    while (held > 0 && !marker.startsWith(this.pending.slice(-held))) held--;
    const visible = this.pending.slice(0, this.pending.length - held);
    this.pending = this.pending.slice(this.pending.length - held);
    return visible;
  }

  finish(): { text: string; actions: string[] } {
    const match = this.metadata?.match(/^\[\[JDJS_ACTIONS:([a-z_,\s]*)\]\]\s*$/);
    const actions = match ? validActionIds(match[1].split(",").map(id => id.trim())) : [];
    const text = this.pending.startsWith("[[") ? "" : this.pending;
    this.pending = "";
    return { text, actions };
  }
}
