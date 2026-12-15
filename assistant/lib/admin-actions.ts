import { isSuperAdminModule, type SuperAdminModule } from "./super-admin-navigation";

export type AdminUIAction = { kind: "click" | "select" | "input" | "scroll" | "navigate"; target: string; value?: string; say: string };
export type UIControl = { id: string; kind: "click" | "select" | "input"; label: string; disabled: boolean; value?: string; options?: { value: string; label: string; disabled: boolean }[] };
const controls: Partial<Record<SuperAdminModule, Record<string, UIControl["kind"]>>> = {
  "Executive Dashboard": { period: "select", "metric-requests": "click", "metric-equipmentLoans": "click", "metric-eventAttendance": "click" },
  "Performance Analytics": { "source-club": "click", "source-equipment": "click", "source-maintenance": "click", scope: "select", period: "select", refresh: "click" },
  "Data Warehouse": { system: "select", search: "input", next: "click", previous: "click" },
  "Club Event Facilitation": { scope: "select", search: "input", next: "click", previous: "click" },
  "Equipment Borrowing": { "view-requests": "click", "view-inventory": "click", search: "input", searchApply: "click", next: "click", previous: "click" },
  "Maintenance and Repairs": { status: "select", search: "input", searchApply: "click", next: "click", previous: "click" },
  "OLAP Explorer": { system: "select", category: "select", status: "select", measure: "select", rows: "select", columns: "select", from: "input", to: "input", apply: "click", swap: "click", rollup: "click", drill: "click" },
  "Reports and Exports": { kind: "select", scope: "select", from: "input", to: "input", apply: "click", download: "click" },
};
export function allowedControl(moduleName: unknown, id: string, kind: string) {
  return isSuperAdminModule(moduleName) && controls[moduleName]?.[id] === kind;
}
export function validateControls(moduleName: unknown, value: unknown): UIControl[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 32).flatMap((item) => {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !allowedControl(moduleName, item.id, item.kind) || typeof item.label !== "string") return [];
    return [{ id: item.id, kind: item.kind, label: item.label.slice(0, 120), disabled: item.disabled === true,
      value: typeof item.value === "string" ? item.value.slice(0, 100) : undefined,
      options: Array.isArray(item.options) ? item.options.slice(0, 40).flatMap((option: Record<string, unknown>) => option && typeof option.value === "string" && typeof option.label === "string"
        ? [{ value: option.value.slice(0, 100), label: option.label.slice(0, 100), disabled: option.disabled === true }] : []) : undefined } as UIControl];
  });
}
export function validateActions(moduleName: unknown, value: unknown, catalog: UIControl[]): AdminUIAction[] {
  if (!Array.isArray(value) || !value.length || value.length > 8) return [];
  const actions: AdminUIAction[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || typeof item.target !== "string" || typeof item.say !== "string" || item.say.length < 20 || item.say.length > 600 || item.say.split(/\s+/).length > 100) return [];
    if (item.kind === "navigate") {
      if (!isSuperAdminModule(item.target) || value.length !== 1) return [];
    } else if (item.kind === "scroll") {
      if (!["main", "records"].includes(item.target) || !["up", "down", "top", "bottom"].includes(item.value)) return [];
    } else {
      const control = catalog.find((control) => control.id === item.target && control.kind === item.kind && !control.disabled);
      if (!control || !allowedControl(moduleName, item.target, item.kind)) return [];
      if (item.kind === "select" && !control.options?.some((option) => !option.disabled && option.value === item.value)) return [];
      if (item.kind === "input" && (typeof item.value !== "string" || item.value.length > 100
        || (["from", "to"].includes(item.target) && item.value !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(item.value)))) return [];
      if (item.kind === "input" && ["from", "to"].includes(item.target) && item.value) {
        const date = new Date(`${item.value}T00:00:00Z`);
        if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== item.value) return [];
      }
    }
    actions.push({ kind: item.kind, target: item.target, value: typeof item.value === "string" ? item.value : undefined, say: item.say });
  }
  return actions;
}

// Resolve unambiguous view commands from the current control catalog immediately.
// Semantic inference remains available for requests this cannot resolve safely.
export function directViewActions(moduleName: unknown, question: string, catalog: UIControl[]): AdminUIAction[] {
  const text = question.toLowerCase().replace(/[’]/g, "'").trim();
  if (/\b(?:don't|do not|never|cancel|stop|hypothetical|if i|how (?:do|can|would)|how to|what does|why|tell me how|explain how)\b/.test(text)) return [];
  if (moduleName === "OLAP Explorer" && /^(?:(?:please|can you|could you)\s+)*run (?:the )?pivot(?=$|[.!?]|\s+(?:and|then)\b)/.test(text)) {
    return validateActions(moduleName, [{ kind: "click", target: "apply", say: "I’ll run the pivot, then explain the updated result before continuing." }], catalog);
  }
  const requested = /\b(?:show|select|choose|set|switch|filter|focus|narrow|go|move|scroll|next|previous|search)\b/.test(text);
  if (!requested) return [];
  // Leave compound requests to the semantic planner rather than silently
  // applying only the first of several requested changes.
  if (/\b(?:and|then|also)\b/.test(text) && !/\b(?:and|then)\s+(?:explain|interpret|help me understand)\b/.test(text)) return [];
  if (/\b(?:open|switch|go|change|navigate)\b/.test(text)
    && /\b(?:equipment borrowing|club event facilitation|maintenance and repairs|performance analytics)\b/.test(text)
    && !/\b(?:chart|filter|source)\b/.test(text)) return [];
  const say = (label: string) => `I’ll use ${label} to update the current view.`;
  if (/\bscroll\b/.test(text)) {
    const direction = /\b(bottom|end)\b/.test(text) ? "bottom" : /\b(top|beginning)\b/.test(text) ? "top" : /\bup\b/.test(text) ? "up" : /\bdown\b/.test(text) ? "down" : null;
    if (direction) return validateActions(moduleName, [{ kind: "scroll", target: /\b(table|records|list)\b/.test(text) ? "records" : "main", value: direction, say: `I’ll scroll ${direction} so you can see the next part of this view.` }], catalog);
  }
  if (/\b(next|previous|prev)\b.*\bpage\b|\bpage\b.*\b(next|previous|prev)\b/.test(text)) {
    const id = /\b(next)\b/.test(text) ? "next" : "previous";
    return validateActions(moduleName, [{ kind: "click", target: id, say: `I’ll open the ${id} page of records in this view.` }], catalog);
  }
  // An explicit request to open a page belongs to the navigation resolver.
  if (/\b(?:open|navigate|go to)\b/.test(text) && !/\b(?:chart|filter|source|tab)\b/.test(text)) return [];
  const sourceMatches = [
    { value: "clubs", pattern: /\bclub(?:s| events?)?\b/, button: "eventAttendance", analytics: "club" },
    { value: "equipment", pattern: /\bequipment\b/, button: "equipmentLoans", analytics: "equipment" },
    { value: "maintenance", pattern: /\b(?:maintenance|repairs?)\b/, button: "requests", analytics: "maintenance" },
  ].filter(({ pattern }) => pattern.test(text));
  if (sourceMatches.length === 1) {
    const source = sourceMatches[0];
    const id = moduleName === "Executive Dashboard" ? `metric-${source.button}` : moduleName === "Performance Analytics" ? `source-${source.analytics}` : "";
    const button = catalog.find((control) => control.id === id && control.kind === "click" && !control.disabled);
    if (button) return validateActions(moduleName, [{ kind: "click", target: id, say: say(button.label) }], catalog);
    const system = catalog.find((control) => control.id === "system" && control.kind === "select");
    const option = system?.options?.find((option) => option.value === source.value && !option.disabled);
    if (system && option) {
      const actions: AdminUIAction[] = [{ kind: "select", target: system.id, value: option.value, say: `I’ll select ${option.label} in the System filter so this view focuses on that source.` }];
      if (catalog.some((control) => control.id === "apply" && !control.disabled)) actions.push({ kind: "click", target: "apply", say: "I’ll apply those selections and wait for the results to update." });
      return validateActions(moduleName, actions, catalog);
    }
  }
  const status = catalog.find((control) => control.id === "status" && control.kind === "select");
  if (status) {
    const options = status.options?.filter((option) => option.value && !option.disabled && new RegExp(`\\b${option.label.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) ?? [];
    if (options.length === 1) {
      const actions: AdminUIAction[] = [{ kind: "select", target: status.id, value: options[0].value, say: `I’ll select ${options[0].label} in the Status filter.` }];
      const apply = catalog.find((control) => ["apply", "searchApply"].includes(control.id) && !control.disabled);
      if (apply) actions.push({ kind: "click", target: apply.id, say: "I’ll apply this filter and wait for the records to update." });
      return validateActions(moduleName, actions, catalog);
    }
  }
  return [];
}
