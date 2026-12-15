import { isOperationDate, type OperationRecord } from "./operations-data";
import { CONNECTED_SITES } from "./connected-site-admins";
import type { ReportCell } from "./operations-reports";

/** Independent distributions, not additive sections of a single grand total. */
export function analyticsReportRows(records: OperationRecord[]): ReportCell[][] {
  const groups = new Map<string, { system: OperationRecord["system"]; breakdown: string; label: string; count: number; target: number; targets: number }>();
  for (const record of records) {
    for (const [breakdown, label] of [["Total", "All matching records"], ["Status", record.status || "Unknown"], ["Category", record.category || "Uncategorized"], ["Month", record.date && isOperationDate(record.date) ? record.date.slice(0, 7) : "Undated"]]) {
      const key = JSON.stringify([record.system, breakdown, label]);
      const group = groups.get(key) ?? { system: record.system, breakdown, label, count: 0, target: 0, targets: 0 };
      group.count++;
      if (record.system === "clubs" && typeof record.participantTarget === "number" && Number.isFinite(record.participantTarget) && record.participantTarget >= 0) {
        group.target += record.participantTarget; group.targets++;
      }
      groups.set(key, group);
    }
  }
  const order = ["Total", "Status", "Category", "Month"];
  return [...groups.values()].sort((a, b) => order.indexOf(a.breakdown) - order.indexOf(b.breakdown) || a.system.localeCompare(b.system) || a.label.localeCompare(b.label))
    .map(group => [CONNECTED_SITES[group.system], group.breakdown, group.label, group.count, group.targets ? group.target : null, group.system === "clubs" ? group.targets : null]);
}
