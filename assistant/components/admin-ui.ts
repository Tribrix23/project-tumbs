import { allowedControl, validateControls, type AdminUIAction, type UIControl } from "../lib/admin-actions";
import { isSuperAdminModule, type SuperAdminModule } from "../lib/super-admin-navigation";
import type { OlapDemoResult } from "../lib/olap-demo";
import { parseViewOutcome } from "../lib/view-outcome";
import { validateReportPlan, type ReportPlan } from "../lib/report-workflow";
import type { AnalyticsSnapshot } from "../../lib/analytics-summary";
import type { ConnectedSite } from "../../lib/connected-site-admins";

export function readAnalyticsSnapshot(source: ConnectedSite): AnalyticsSnapshot {
  const raw = document.querySelector('[data-vin-page="Performance Analytics"] [data-vin-analytics-result]')?.getAttribute("data-vin-analytics-result");
  if (!raw) throw new Error("The selected Analytics tab has not finished loading.");
  const snapshot = JSON.parse(raw);
  if (snapshot.system !== source || typeof snapshot.period !== "string" || !Number.isFinite(Date.parse(snapshot.readAt))
    || !Array.isArray(snapshot.metrics) || !snapshot.metrics.length || !snapshot.metrics.every((item: AnalyticsSnapshot["metrics"][number]) => typeof item.label === "string" && typeof item.unit === "string" && (item.value === null || (Number.isFinite(item.value) && item.value >= 0)))
    || !Array.isArray(snapshot.breakdowns) || snapshot.breakdowns.length > 5000 || !snapshot.breakdowns.every((item: AnalyticsSnapshot["breakdowns"][number]) => typeof item.section === "string" && typeof item.label === "string" && Number.isFinite(item.count) && item.count >= 0)) throw new Error("The selected tab’s analytics could not be verified.");
  return snapshot as AnalyticsSnapshot;
}

export function verifyReportResult(plan: ReportPlan) {
  const raw = document.querySelector('[data-vin-page="Reports and Exports"] [data-vin-report-result]')?.getAttribute("data-vin-report-result");
  if (!raw) throw new Error("The report preview did not finish loading.");
  const result = JSON.parse(raw);
  const query = validateReportPlan(result.query);
  if (!query || Object.keys(plan).some(key => query[key as keyof ReportPlan] !== plan[key as keyof ReportPlan])
    || !Number.isSafeInteger(result.totalRows) || result.totalRows < 0) throw new Error("The report preview does not match the requested filters. Please review the on-page selections.");
  return result.totalRows as number;
}

export function readReportDownload() {
  const raw = document.querySelector('[data-vin-page="Reports and Exports"] [data-vin-report-download]')?.getAttribute("data-vin-report-download");
  if (!raw) return null;
  const value = JSON.parse(raw);
  if (!value || !Number.isSafeInteger(value.id) || value.id < 1 || !["loading", "ready", "error"].includes(value.status)
    || !validateReportPlan(value.query)) throw new Error("The CSV download status could not be verified.");
  return value as { id: number; status: "loading" | "ready" | "error"; query: ReportPlan; rows?: number; partial?: boolean; message?: string };
}

export async function waitForReportDownload(previousId: number | undefined, plan: ReportPlan, signal: AbortSignal, timeoutMs = 60_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    await delay(150, signal);
    const state = readReportDownload();
    if (!state || state.id === previousId) continue;
    if (Object.keys(plan).some(key => state.query[key as keyof ReportPlan] !== plan[key as keyof ReportPlan])) throw new Error("The downloaded report did not match the requested filters.");
    if (state.status === "error") throw new Error(state.message || "The CSV download failed. Try the Download CSV button again.");
    if (state.status === "ready") {
      if (!Number.isSafeInteger(state.rows) || !state.rows || state.rows < 0) throw new Error("The CSV row count could not be verified.");
      return state;
    }
  }
  throw new Error("The CSV download did not finish in time. I have not confirmed a downloaded file.");
}

export function readViewOutcome(moduleName: SuperAdminModule) {
  return parseViewOutcome(document.querySelector(`[data-vin-page="${moduleName}"] [data-vin-view-result]`)?.getAttribute("data-vin-view-result"));
}

export function readOlapDemoResult(): OlapDemoResult {
  const raw = document.querySelector('[data-vin-page="OLAP Explorer"] [data-vin-olap-result]')?.getAttribute("data-vin-olap-result");
  if (!raw) throw new Error("The OLAP results are not ready for verification.");
  const result = JSON.parse(raw);
  if (!result || typeof result.query !== "object" || !Number.isSafeInteger(result.records) || result.records < 0
    || (result.total !== null && (typeof result.total !== "number" || !Number.isFinite(result.total)))) throw new Error("The OLAP results could not be verified.");
  return result;
}

export function actionTarget(moduleName: SuperAdminModule, action: AdminUIAction): HTMLElement | null {
  if (action.kind === "navigate") return Array.from(document.querySelectorAll<HTMLElement>("[data-vin-nav]")).find((node) => node.dataset.vinNav === action.target) ?? null;
  const root = document.querySelector<HTMLElement>(`[data-vin-page="${moduleName}"]`);
  if (action.kind === "scroll") return action.target === "main" ? root?.closest("main") ?? null
    : root?.querySelector<HTMLElement>('[data-vin-scroll="records"]') ?? null;
  if (!allowedControl(moduleName, action.target, action.kind)) return null;
  return Array.from(root?.querySelectorAll<HTMLElement>("[data-vin-control]") ?? []).find((node) => node.dataset.vinControl === action.target) ?? null;
}
export function readUIControls(moduleName: unknown): UIControl[] {
  if (!isSuperAdminModule(moduleName)) return [];
  const root = document.querySelector(`[data-vin-page="${moduleName}"]`);
  const result: UIControl[] = [];
  for (const node of root?.querySelectorAll<HTMLElement>("[data-vin-control]") ?? []) {
    const id = node.dataset.vinControl ?? "";
    const kind = node instanceof HTMLSelectElement ? "select" : node instanceof HTMLInputElement ? "input" : "click";
    if (!allowedControl(moduleName, id, kind)) continue;
    const label = node.getAttribute("aria-label") ?? (node instanceof HTMLSelectElement || node instanceof HTMLInputElement ? node.labels?.[0]?.firstChild?.textContent?.trim() : node.textContent?.trim()) ?? id;
    const control: UIControl = { id, kind, label, disabled: node.matches(":disabled") || !!node.closest("[inert]"),
      value: node instanceof HTMLSelectElement || node instanceof HTMLInputElement ? node.value : undefined,
      options: node instanceof HTMLSelectElement ? Array.from(node.options).slice(0, 40).map((option) => ({ value: option.value, label: option.label, disabled: option.disabled })) : undefined };
    if (JSON.stringify([...result, control]).length < 12000) result.push(control);
  }
  return validateControls(moduleName, result);
}
const delay = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal.aborted) { reject(new Error("Action stopped")); return; }
  const aborted = () => { clearTimeout(timer); reject(new Error("Action stopped")); };
  const timer = setTimeout(() => { signal.removeEventListener("abort", aborted); resolve(); }, ms);
  signal.addEventListener("abort", aborted, { once: true });
});
export async function waitForUI(moduleName: SuperAdminModule, signal: AbortSignal) {
  await delay(500, signal);
  const until = Date.now() + 15_000;
  while (Date.now() < until) {
    const root = document.querySelector(`[data-vin-page="${moduleName}"]`);
    const outcome = readViewOutcome(moduleName);
    if (root && outcome?.state !== "loading" && !root.querySelector('[aria-busy="true"]') && !Array.from(root.querySelectorAll('[role="status"]')).some((node) => /^loading/i.test(node.textContent?.trim() ?? ""))) {
      if (outcome?.state === "error" || outcome?.state === "unavailable") throw new Error("The updated view's data is unavailable. Remaining actions were stopped.");
      if (root.querySelector('[role="alert"]')) throw new Error("That view could not finish loading. Check its on-page error and try again.");
      return;
    }
    await delay(150, signal);
  }
  throw new Error("The view is still loading. Try again when it finishes.");
}
export async function executeUIAction(moduleName: SuperAdminModule, action: AdminUIAction, signal: AbortSignal) {
  if (signal.aborted) throw new Error("Action stopped");
  const node = actionTarget(moduleName, action);
  if (!node || !node.getClientRects().length || node.closest("[inert]") || node.matches(":disabled")) throw new Error("That control is unavailable in the current view.");
  if (moduleName === "Reports and Exports" && action.kind === "click" && action.target === "download") {
    const previousId = readReportDownload()?.id;
    const raw = document.querySelector('[data-vin-page="Reports and Exports"] [data-vin-report-result]')?.getAttribute("data-vin-report-result");
    const plan = raw ? validateReportPlan(JSON.parse(raw).query) : null;
    if (!plan || !verifyReportResult(plan)) throw new Error("There are no verified rows to download.");
    const cancel = () => document.dispatchEvent(new Event("vin:cancel-report-download"));
    signal.addEventListener("abort", cancel, { once: true });
    try { node.click(); await waitForReportDownload(previousId, plan, signal); }
    finally { signal.removeEventListener("abort", cancel); }
    return;
  }
  if (action.kind === "scroll") {
    node.scrollTo({ top: action.value === "top" ? 0 : action.value === "bottom" ? node.scrollHeight : node.scrollTop + (action.value === "up" ? -1 : 1) * node.clientHeight * 0.75, behavior: "smooth" });
    await delay(450, signal); return;
  }
  if (action.kind === "select") {
    if (!(node instanceof HTMLSelectElement) || !Array.from(node.options).some((option) => option.value === action.value && !option.disabled)) throw new Error("That filter option is no longer available.");
    node.focus({ preventScroll: true });
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(node, action.value);
    node.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (action.kind === "input") {
    if (!(node instanceof HTMLInputElement)) throw new Error("Input is unavailable.");
    if (node.type === "date" && action.value && ((node.min && action.value < node.min) || (node.max && action.value > node.max))) throw new Error("Choose a date within the page's allowed range.");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, action.value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
    node.dispatchEvent(new Event("change", { bubbles: true }));
  } else if (action.kind === "click") node.click();
  else throw new Error("Navigation must use the dashboard's registered navigator.");
  await waitForUI(moduleName, signal);
}
