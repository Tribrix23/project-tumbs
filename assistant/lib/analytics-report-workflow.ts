import type { AdminUIAction, UIControl } from "./admin-actions";
import { reportActions, type ReportPlan } from "./report-workflow";
import { combineAnalyticsSnapshots, type AnalyticsSnapshot, type CapturedAnalyticsReport } from "../../lib/analytics-summary";
import type { ConnectedSite } from "../../lib/connected-site-admins";

export type AnalyticsReadStep = { kind: "read-analytics"; source: ConnectedSite };
export type AnalyticsReportStep = AdminUIAction | AnalyticsReadStep;
export async function* analyticsReportActions(startModule: string, readControls: (module: "Performance Analytics" | "Reports and Exports") => UIControl[], readSnapshot: (source: ConnectedSite) => AnalyticsSnapshot,
  capture: (report: CapturedAnalyticsReport) => void, verify: () => number, onResult: (rows: number) => void, startSource: ConnectedSite = "clubs"): AsyncGenerator<AnalyticsReportStep> {
  if (startModule !== "Performance Analytics") yield { kind: "navigate", target: "Performance Analytics", say: "I’ll open Performance Analytics, read each of its three source tabs, then combine those readings into a summary report." };
  const snapshots: AnalyticsSnapshot[] = [];
  const tabs = [["clubs", "source-club"], ["equipment", "source-equipment"], ["maintenance", "source-maintenance"]] as const;
  const ordered = [...tabs].sort(([a], [b]) => Number(b === startSource) - Number(a === startSource));
  for (const [source, control] of ordered) {
    yield { kind: "click", target: control, say: `I’ll open the ${source === "clubs" ? "Club Event" : source === "equipment" ? "Equipment Borrowing" : "Maintenance and Repairs"} Analytics tab and wait for its current figures.` };
    const filter = source === "clubs" ? "scope" : "period";
    const selection = readControls("Performance Analytics").find(item => item.id === filter);
    if (!selection?.options?.some(option => option.value === "all" && !option.disabled)) throw new Error("The analytics period control is unavailable.");
    if (selection.value !== "all") yield { kind: "select", target: filter, value: "all", say: "I’ll use All dates so each tab’s activity is read on the same basis. Inventory figures remain current inventory." };
    yield { kind: "click", target: "refresh", say: "I’ll refresh this Analytics source and wait for its data before recording the figures for the combined summary." };
    yield { kind: "read-analytics", source };
    const snapshot = readSnapshot(source);
    if (snapshot.system !== source || snapshot.period !== "All dates") throw new Error("That tab did not provide the expected analytics reading.");
    snapshots.push(snapshot);
  }
  capture(combineAnalyticsSnapshots(snapshots));
  const plan: ReportPlan = { kind: "summary", scope: "all", from: "", to: "" };
  yield* reportActions(plan, "Performance Analytics", () => readControls("Reports and Exports"), verify, onResult);
}
