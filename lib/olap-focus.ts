import { CONNECTED_SITES, type ConnectedSite } from "./connected-site-admins";
import type { OperationRecord, OperationSource } from "./operations-data";

export type OlapFocus = { system: ConnectedSite | "all"; category: string; status: string; from: string; to: string; reason: string };
const normalize = (status: string | null) => (status ?? "").toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();
export function statusAttention(status: string | null) {
  const value = normalize(status);
  return value === "pending" ? 3 : value === "on hold" ? 2 : ["assigned", "in progress", "borrowed", "overdue"].includes(value) ? 1 : 0;
}

export function chooseOlapFocus(sources: { source: OperationSource; records: OperationRecord[] }[], from: string, to: string, requested?: string) {
  const systems = Object.keys(CONNECTED_SITES).map(system => {
    const read = sources.find(entry => entry.source.system === system);
    const available = read?.source.status === "connected";
    const records = available ? read.records.filter(record => (!from && !to) || (record.date && (!from || record.date >= from) && (!to || record.date <= to))) : [];
    const pending = records.filter(record => normalize(record.status) === "pending").length;
    const blocked = records.filter(record => normalize(record.status) === "on hold").length;
    const attention = records.reduce((total, record) => total + statusAttention(record.status), 0);
    const categories = [...new Set(records.map(record => record.category ?? ""))].map(category => {
      const group = records.filter(record => (record.category ?? "") === category);
      return { category, count: group.length, attention: group.reduce((sum, record) => sum + statusAttention(record.status), 0) };
    }).sort((a, b) => b.attention - a.attention || b.count - a.count || a.category.localeCompare(b.category));
    const category = categories[0]?.category ?? "";
    const statuses = [...new Set(records.filter(record => (record.category ?? "") === category).map(record => record.status ?? ""))]
      .sort((a, b) => statusAttention(b) - statusAttention(a) || records.filter(r => r.status === b && (r.category ?? "") === category).length - records.filter(r => r.status === a && (r.category ?? "") === category).length || a.localeCompare(b));
    return { system: system as ConnectedSite, available, records: available ? records.length : null, pending: available ? pending : null, blocked: available ? blocked : null,
      attention: available ? attention : null, category, status: statuses[0] ?? "", importedAt: read?.source.importedAt ?? null };
  });
  const eligible = systems.filter(source => source.available && (source.records ?? 0) > 0);
  const ranked = [...eligible].sort((a, b) => (b.attention ?? 0) - (a.attention ?? 0) || (b.records ?? 0) - (a.records ?? 0) || a.system.localeCompare(b.system));
  const selected = requested && requested !== "all" ? eligible.find(source => source.system === requested) : ranked[0];
  const comparison = systems.map(source => source.available ? `${CONNECTED_SITES[source.system]}: ${source.pending} pending, ${source.blocked} on hold, ${source.records} records` : `${CONNECTED_SITES[source.system]}: unavailable`).join("; ");
  let focus: OlapFocus;
  if (requested && requested !== "all" && !selected) {
    focus = { system: requested as ConnectedSite, category: "", status: "", from, to, reason: `I’ll keep your requested source, ${CONNECTED_SITES[requested as ConnectedSite]}. It has no available records in this date range, so I won’t invent a priority or choose a different system.` };
  } else if (selected) {
    focus = { system: selected.system, category: selected.category, status: selected.status, from, to,
      reason: `${requested ? "I’ll keep your requested source" : "I compared the stored sources and will inspect"} ${CONNECTED_SITES[selected.system]}: ${selected.pending} pending, ${selected.blocked} on hold, ${selected.records} records. ${!requested && !selected.attention ? "No attention-status backlog was found; this is the largest available set for comparison." : requested ? "This keeps the source you named." : "It has the highest weighted attention count: pending ×3, on hold ×2, assigned/in progress/borrowed/overdue ×1. This is a comparison rule, not proven urgency."}${selected.importedAt ? " This uses an imported snapshot, which may lag live records." : ""}` };
  } else focus = { system: "all", category: "", status: "", from, to, reason: "No available stored source has matching records in this date range. I’ll check the combined result and stop if it is empty." };
  return { focus, systems, comparison, method: "Pending ×3, On hold ×2, Assigned/In progress/Borrowed/Overdue ×1; ties use record volume. Statuses are source-specific observations, not equivalent severity ratings.", sourceMode: sources.some(entry => entry.source.importedAt) ? "warehouse-snapshot" : "live" };
}
