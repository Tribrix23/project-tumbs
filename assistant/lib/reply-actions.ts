export type ReplyAction = { label: string; question: string } | { label: string; href: string };

// The model selects IDs; the application owns the actual buttons and URLs.
export const replyActions: Record<string, ReplyAction> = {
  steps: { label: "Application steps", question: "What are the JDJS application steps?" },
  registration_fields: { label: "What do I need to register?", question: "What information does the JDJS registration form ask for?" },
  exams: { label: "About entrance exams", question: "What are the published JDJS entrance exam steps?" },
  account_help: { label: "I already have an account", question: "How do I access my existing JDJS applicant account?" },
  open_registration: { label: "Go to registration", href: "/apply#registration-title" },
  open_steps: { label: "View application steps", href: "/apply#steps" },
  open_applications: { label: "View applications", href: "/apply#applications" },
  open_login: { label: "Open applicant login", href: "/login" },
  open_terms: { label: "Terms & conditions", href: "/terms" },
  open_privacy: { label: "Privacy policy", href: "/privacy" },
};

export function validActionIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && Object.hasOwn(replyActions, id)))].slice(0, 3);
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
    const actions = match ? validActionIds(match[1].split(",").map(id => id.trim())) : ["steps", "registration_fields", "open_login"];
    const text = this.pending.startsWith("[[") ? "" : this.pending;
    this.pending = "";
    return { text, actions };
  }
}
