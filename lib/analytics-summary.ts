import { CONNECTED_SITES, type ConnectedSite } from "./connected-site-admins";
import type { ReportCell, ReportPreview } from "./operations-reports";

export type AnalyticsSnapshot = {
  system: ConnectedSite; readAt: string; period: string;
  metrics: { label: string; value: number | null; unit: string }[];
  breakdowns: { section: string; label: string; count: number }[];
};
const count = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" ? value as Record<string, unknown> : {};
export function analyticsSnapshot(system: ConnectedSite, data: unknown, period = "All dates", readAt = new Date().toISOString()): AnalyticsSnapshot {
  const row = object(data);
  const definitions = system === "clubs" ? [["eventCount", "Event records", "records"], ["clubCount", "Club records", "clubs (all dates)"], ["participantTarget", "Participant target", "planned participants"], ["eventsWithTarget", "Events reporting a target", "events"]]
    : system === "equipment" ? [["requestCount", "Requests", "records"], ["pendingCount", "Pending requests", "records"], ["inventoryCount", "Inventory entries", "current inventory entries"], ["availableUnits", "Available units", "current units"], ["totalUnits", "Total units", "current units"]]
      : [["total", "Reports", "records"], ["pending", "Pending reports", "records"], ["completed", "Completed reports", "records"]];
  const breakdowns: AnalyticsSnapshot["breakdowns"] = [];
  for (const [section, entries] of [["Month", row.months], ["Status", row.statuses ?? row.reviews], ["Category", row.categories ?? row.inventoryCategories], ["Priority", row.priorities], ["Request type", row.requestTypes]] as const) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      const value = object(entry); const amount = count(value.count); const label = section === "Month" ? value.month : value.label;
      if (amount !== null && typeof label === "string" && label.length <= 500) breakdowns.push({ section, label, count: amount });
    }
  }
  return { system, readAt, period, metrics: definitions.map(([key, label, unit]) => ({ label, value: count(row[key]), unit })), breakdowns };
}
export function analyticsSnapshotText(snapshot: AnalyticsSnapshot) {
  const values = snapshot.metrics.filter(metric => metric.value !== null).map(metric => `${metric.label}: ${metric.value!.toLocaleString("en-PH")}`).join("; ");
  const top = snapshot.breakdowns.filter(item => item.section === "Status").sort((a, b) => b.count - a.count)[0];
  return `${CONNECTED_SITES[snapshot.system]} — ${snapshot.period}. ${values || "The current metrics are unavailable"}.${top ? ` The largest recorded status group is ${top.label}, with ${top.count} records.` : ""} ${snapshot.system === "clubs" ? "Participant targets are plans, not actual attendance." : snapshot.system === "equipment" ? "Inventory counts describe the current inventory, separate from request activity." : "These recorded statuses do not establish the cause of a delay."}`;
}
export type CapturedAnalyticsReport = { snapshots: AnalyticsSnapshot[]; rows: ReportCell[][]; sources: ReportPreview["sources"]; text: string };
export function combineAnalyticsSnapshots(snapshots: AnalyticsSnapshot[]): CapturedAnalyticsReport {
  if (snapshots.length !== 3 || new Set(snapshots.map(snapshot => snapshot.system)).size !== 3) throw new Error("All three systems must be read before building the summary.");
  const rows: ReportCell[][] = [];
  for (const snapshot of snapshots) {
    for (const metric of snapshot.metrics) rows.push([CONNECTED_SITES[snapshot.system], "Metric", metric.label, metric.value, metric.unit, snapshot.period, snapshot.readAt]);
    for (const entry of snapshot.breakdowns) rows.push([CONNECTED_SITES[snapshot.system], entry.section, entry.label, entry.count, entry.section === "Category" && snapshot.system === "equipment" ? "inventory entries" : "records", snapshot.period, snapshot.readAt]);
  }
  return { snapshots, rows, sources: snapshots.map(snapshot => ({ label: CONNECTED_SITES[snapshot.system], status: "available" })),
    text: `${snapshots.map(analyticsSnapshotText).join("\n\n")}\n\nThe report combines the three readings above. Monthly, status and category figures are separate breakdowns; do not add them together. Read times are recorded in the CSV.` };
}
export function analyticsSummaryCsv(report: CapturedAnalyticsReport, columns: readonly string[]) {
  const cell = (value: ReportCell) => {
    if (value === null) return "";
    if (typeof value === "number") return String(value);
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + [columns, ...report.rows].map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
