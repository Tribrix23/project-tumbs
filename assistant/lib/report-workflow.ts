import { validateActions, type AdminUIAction, type UIControl } from "./admin-actions";
import type { AdminView } from "./admin-data-context";

export type ReportPlan = { kind: "records" | "monthly" | "analytics" | "summary" | "audit"; scope: string; from: string; to: string };
const scopes = ["all", "maintenance", "equipment", "clubs"];
const dateOK = (value: unknown): value is string => {
  if (value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
export function validateReportPlan(value: unknown): ReportPlan | null {
  if (!value || typeof value !== "object") return null;
  const plan = value as ReportPlan;
  // Audit module filters are resolved separately through the existing view controls.
  if (!["records", "monthly", "analytics", "summary", "audit"].includes(plan.kind) || !scopes.includes(plan.scope)
    || (plan.kind === "summary" && (plan.scope !== "all" || plan.from !== "" || plan.to !== ""))
    || (plan.kind === "audit" && plan.scope !== "all") || !dateOK(plan.from) || !dateOK(plan.to)
    || (plan.from && plan.to && plan.from > plan.to)) return null;
  return { kind: plan.kind, scope: plan.scope, from: plan.from, to: plan.to };
}
export function requestsReport(question: string) {
  return !/\b(?:don't|do not|never|stop|cancel|how|why|what|can i|could i|if|text only|chat only|just answer|just reply)\b|[“”"`]/i.test(question)
    && (/\b(?:give|create|generate|prepare|build|make|produce|provide|get|need|want|would like|put together|show)\b.{0,100}\breports?\b/i.test(question)
      && !/^\s*(?:please\s+)?show (?:me )?(?:the )?reports?(?: and exports?)?[.!]?\s*$/i.test(question)
      || /\b(?:download|export)\b.{0,100}\b(?:reports?|csv)\b/i.test(question)
      || /\b(?:summari[sz]\w*|summary)\b.*\b(?:3|three|all)\s+(?:systems?|sources?)\b/i.test(question)
      || /\b(?:3|three|all)\s+(?:systems?|sources?)\b.*\b(?:summari[sz]\w*|summary)\b/i.test(question));
}

export function reportRequestText(messages: readonly { role: string; content: string }[], section: string | null) {
  const latest = messages.at(-1);
  if (latest?.role !== "user") return null;
  if (requestsReport(latest.content)) return latest.content;
  // A correction of the current page continues the immediately preceding report request.
  if (section !== "Performance Analytics" || !/^(?:no\b|actually\b|i mean\b|this is\b|it is\b)/i.test(latest.content.trim()) || !/\bperformance analytics\b/i.test(latest.content)) return null;
  const previous = messages.slice(0, -1).filter(message => message.role === "user").at(-1);
  return previous && requestsReport(previous.content) ? `${previous.content}. Correction: ${latest.content}` : null;
}

/** Resolve common supported requests without asking a model to reinterpret UI names. */
export function directReportPlan(question: string, view: AdminView | null): ReportPlan | null {
  const defaults = defaultReportPlan(view);
  const text = question.split(/\. Correction:/i)[0].trim().toLowerCase().replace(/\{\s*\}/g, "").replace(/[.!?]+$/, "").replace(/\s+/g, " ");
  if (/\b(?:summari[sz]\w*|summary)\b/.test(text) && /\b(?:3|three|all)\s+(?:systems?|sources?)\b/.test(text)
    && !/\b(?:last|past|today|since|between|pending|category|status)\b|\d{4}/.test(text)) return { kind: "summary", scope: "all", from: "", to: "" };
  const command = /^(?:(?:please|kindly)\s+)?(?:(?:can|could|would) you\s+)?(?:give|make|create|generate|prepare|build|download|export|provide|get|show)(?:\s+me)?\s+(?:a\s+|the\s+)?(?:csv\s+)?reports?(?:\s+(?:of|about|for|on))?\s*(.*)$/i.exec(text);
  if (!command) return null;
  const subject = command[1].replace(/\s+please$/, "").trim();
  if (!subject || /^(?:this|it|this page|the current page|current view|this section)$/.test(subject)) return defaults;
  if (/^(?:(?:all|these|those|the)\s+)?(?:(?:3|three)\s+)?(?:connected\s+)?(?:systems|sources)(?:\s+(?:here|in performance analytics))?$/.test(subject)) return { ...defaults, scope: "all" };
  if (/^(?:(?:the|this)\s+)?performance analytics(?:\s+(?:of|for)\s+(?:all|these|the)?\s*(?:3|three)?\s*systems)?$/.test(subject)) return { ...defaults, kind: "analytics", scope: "all" };
  return null;
}
export function defaultReportPlan(view: AdminView | null, now = new Date()): ReportPlan {
  const plan: ReportPlan = { kind: "monthly", scope: "all", from: "", to: "" };
  if (!view) return plan;
  const filters = view.filters;
  if (view.module === "Reports and Exports") return validateReportPlan(filters) ?? plan;
  if (view.module === "Maintenance and Repairs") plan.scope = "maintenance";
  if (view.module === "Equipment Borrowing") plan.scope = "equipment";
  if (view.module === "Club Event Facilitation") plan.scope = "clubs";
  if (view.module === "Performance Analytics") {
    plan.kind = "analytics";
    plan.scope = filters.source === "club" ? "clubs" : scopes.includes(filters.source) ? filters.source : "all";
  }
  if (view.module === "Data Warehouse" || view.module === "OLAP Explorer") {
    plan.scope = scopes.includes(filters.system) ? filters.system : "all";
    plan.from = dateOK(filters.from) ? filters.from : "";
    plan.to = dateOK(filters.to) ? filters.to : "";
  }
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  if ((view.module === "Club Event Facilitation" || (view.module === "Performance Analytics" && filters.source === "clubs")) && filters.scope === "upcoming") plan.from = today;
  if ((view.module === "Club Event Facilitation" || (view.module === "Performance Analytics" && filters.source === "clubs")) && filters.scope === "past") {
    const yesterday = new Date(`${today}T00:00:00Z`); yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    plan.to = yesterday.toISOString().slice(0, 10);
  }
  if (view.module === "Executive Dashboard" && ["3", "6", "12"].includes(filters.period)) {
    const start = new Date(`${today}T00:00:00Z`);
    start.setUTCDate(1); start.setUTCMonth(start.getUTCMonth() - Number(filters.period) + 1);
    plan.from = start.toISOString().slice(0, 10); plan.to = today;
  } else if (["Performance Analytics", "Maintenance and Repairs", "Equipment Borrowing"].includes(view.module) && ["30", "90"].includes(filters.period)) {
    const start = new Date(`${today}T00:00:00Z`);
    start.setUTCDate(start.getUTCDate() - Number(filters.period) + 1);
    plan.from = start.toISOString().slice(0, 10); plan.to = today;
  }
  return plan;
}

/** Re-read the live catalog after every step; never act on another page's controls. */
export async function* reportActions(plan: ReportPlan, startModule: string, readControls: () => UIControl[], verify: () => number, onResult?: (rows: number) => void): AsyncGenerator<AdminUIAction> {
  if (!validateReportPlan(plan)) throw new Error("The report filters could not be validated.");
  if (startModule !== "Reports and Exports") yield { kind: "navigate", target: "Reports and Exports", say: "I’ll open Reports and Exports to build a real report preview using the selected source and dates." };
  const selections: AdminUIAction[] = [
    { kind: "select", target: "kind", value: plan.kind, say: "I’ll choose the report format before applying its system and date filters." },
    { kind: "select", target: "scope", value: plan.scope, say: "I’ll select the requested system. All connected systems combines the available operations sources." },
    // Clear both bounds first so an earlier report's min/max cannot block a new range.
    { kind: "input", target: "from", value: "", say: "I’ll clear the previous start date so it cannot restrict this report’s new date range." },
    { kind: "input", target: "to", value: "", say: "I’ll clear the previous end date before setting the dates for this report." },
    ...(plan.from ? [{ kind: "input" as const, target: "from", value: plan.from, say: `I’ll start the report on ${plan.from}. Records outside the selected dates will be excluded.` }] : []),
    ...(plan.to ? [{ kind: "input" as const, target: "to", value: plan.to, say: `I’ll end the report on ${plan.to} so the preview uses the intended reporting period.` }] : []),
    { kind: "click", target: "apply", say: "I’ll generate the filtered report preview and wait for its rows and source coverage before explaining the result." },
  ];
  for (const action of selections) {
    const controls = readControls();
    if (action.kind !== "click" && controls.find(control => control.id === action.target)?.value === action.value) continue;
    if (!validateActions("Reports and Exports", [action], controls).length) throw new Error("A report filter is unavailable. I stopped without claiming the report was generated.");
    yield action;
  }
  const rows = verify();
  if (!Number.isSafeInteger(rows) || rows < 0) throw new Error("The preview row count could not be verified.");
  onResult?.(rows);
  if (!rows) return;
  const download: AdminUIAction = { kind: "click", target: "download", say: "The filtered preview is ready. I’ll download its CSV now and wait for the file response before finishing." };
  if (!validateActions("Reports and Exports", [download], readControls()).length) throw new Error("The report is ready, but Download CSV is unavailable. I did not download a file.");
  yield download;
}
