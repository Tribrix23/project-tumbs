import { NextResponse } from "next/server";
import { loadAuditActivity } from "@/lib/audit-activity-data";
import { AUDIT_MODULES } from "@/lib/audit-activity";
import { CONNECTED_SITES, isConnectedSite, type ConnectedSite } from "@/lib/connected-site-admins";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { isOperationDate, type OperationRecord } from "@/lib/operations-data";
import { REPORTS, type ReportCell, type ReportKind, type ReportPreview } from "@/lib/operations-reports";
import { loadOperationSources } from "@/lib/operations-sources";
import { analyticsReportRows } from "@/lib/report-analytics";
import { analyticsSnapshot, combineAnalyticsSnapshots } from "@/lib/analytics-summary";

const headers = { "Cache-Control": "private, no-store" };
const previewLimit = 12;
const manilaDate = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Manila",
});

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

function inRange(date: string | null, from: string, to: string) {
  if (!from && !to) return true;
  return Boolean(date && isOperationDate(date) && (!from || date >= from) && (!to || date <= to));
}

function participantTarget(record: OperationRecord) {
  const value = record.participantTarget;
  return record.system === "clubs" && typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function monthRows(records: OperationRecord[]): ReportCell[][] {
  const groups = new Map<string, { system: ConnectedSite; month: string; count: number; target: number; reports: number }>();
  for (const record of records) {
    const month = record.date && isOperationDate(record.date) ? record.date.slice(0, 7) : "Undated";
    const key = `${record.system}:${month}`;
    const group = groups.get(key) ?? { system: record.system, month, count: 0, target: 0, reports: 0 };
    group.count++;
    const target = participantTarget(record);
    if (target !== null) {
      group.target += target;
      group.reports++;
    }
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (a.month === b.month) return a.system.localeCompare(b.system);
    if (a.month === "Undated") return 1;
    if (b.month === "Undated") return -1;
    return b.month.localeCompare(a.month);
  }).map(({ system, month, count, target, reports }) => [
    CONNECTED_SITES[system], month, count, reports ? target : null, system === "clubs" ? reports : null,
  ]);
}

async function buildReport(kind: ReportKind, scope: string, from: string, to: string, signal: AbortSignal) {
  if (kind === "summary") {
    const readers = [
      ["clubs", () => import("@/app/api/faculty/club-events/route"), "scope=all"],
      ["equipment", () => import("@/app/api/faculty/equipment-borrowing/route"), "period=all"],
      ["maintenance", () => import("@/app/api/faculty/maintenance-repairs/route"), "period=all"],
    ] as const;
    const snapshots = await Promise.all(readers.map(async ([system, reader, params]) => {
      const route = await reader();
      const response = await route.GET(new Request(`https://vin.internal/analytics?view=analytics&${params}`, { signal }));
      if (!response.ok) throw new Error("An Analytics source is unavailable.");
      return analyticsSnapshot(system, await response.json());
    }));
    return combineAnalyticsSnapshots(snapshots);
  }
  if (kind === "audit") {
    const activity = await loadAuditActivity(signal);
    const rows = activity.events.filter((event) => (scope === "all" || event.module === scope) &&
      inRange(manilaDate.format(new Date(event.timestamp)), from, to))
      .map((event) => [event.timestamp, event.module, event.action, event.actor ?? "Not recorded", event.record, event.outcome, event.id]);
    return {
      rows,
      sources: activity.sources.filter(({ module }) => scope === "all" || module === scope)
        .map(({ module, status }) => ({ label: module, status })),
    };
  }

  const reads = (await loadOperationSources(signal)).filter(({ source }) => scope === "all" || source.system === scope);
  const records = reads.flatMap(({ records }) => records).filter((record) => inRange(record.date, from, to));
  const rows = kind === "analytics" ? analyticsReportRows(records) : kind === "monthly" ? monthRows(records)
    : records.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || a.system.localeCompare(b.system) || a.id.localeCompare(b.id))
      .map((record) => [
        CONNECTED_SITES[record.system], record.title, record.group, record.date, record.category, record.status, participantTarget(record),
      ]);
  const sources: ReportPreview["sources"] = reads.map(({ source }) => ({
    label: CONNECTED_SITES[source.system],
    status: source.status === "connected" ? "available" : source.status,
  }));
  return { rows, sources };
}

function csvCell(value: ReportCell) {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  // Neutralize formula prefixes, including after whitespace some spreadsheet apps trim.
  const safe = /^[\t\r\n]|^[\s\uFEFF]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to use Reports and Exports.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("Reports and Exports requires an active Super Administrator account with a personal password.", 403);
    }

    const params = new URL(request.url).searchParams;
    const kind = params.get("kind") ?? "records";
    const scope = params.get("scope") ?? "all";
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    const format = params.get("format") ?? "preview";
    const validScope = scope === "all" || (kind === "audit" ? AUDIT_MODULES.some((module) => module === scope) : isConnectedSite(scope));
    if (!Object.hasOwn(REPORTS, kind) || !validScope || (kind === "summary" && (scope !== "all" || from || to)) || (format !== "preview" && format !== "csv") ||
      (from && !isOperationDate(from)) || (to && !isOperationDate(to)) || (from && to && from > to)) {
      return fail("Check the report type, source, and date range.", 400);
    }

    const reportKind = kind as ReportKind;
    const { rows, sources } = await buildReport(reportKind, scope, from, to, request.signal);
    if (format === "preview") {
      return NextResponse.json({ rows: rows.slice(0, previewLimit), totalRows: rows.length, sources } satisfies ReportPreview, { headers });
    }
    if (!sources.some(({ status }) => status === "available" || status === "partial")) {
      return fail("No selected sources are available for export.", 503);
    }
    if (!rows.length) return fail("No records match the selected filters.", 404);

    const csv = "\uFEFF" + [REPORTS[reportKind].columns, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
    return new Response(csv, {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="jdjs-${reportKind}-${manilaDate.format(new Date())}.csv"`,
        "X-Content-Type-Options": "nosniff",
        "X-Report-Rows": String(rows.length),
        "X-Report-Partial": sources.some(({ status }) => status === "partial" || status === "unavailable") ? "1" : "0",
      },
    });
  } catch {
    return fail("The report could not be generated. Try again.", 503);
  }
}
