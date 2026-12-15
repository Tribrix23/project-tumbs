import type { AdminDataContext } from "../lib/admin-data-context";
import { isSuperAdminModule, type SuperAdminModule } from "../lib/super-admin-navigation";
import { isPercentageMeasure, pivotMeasureHelp, type PivotMeasure } from "../../lib/pivot-measures";

type Input = { section: SuperAdminModule | null; view: unknown; question: string; signal: AbortSignal };
type Route = "executive" | "clubs" | "equipment" | "repairs" | "olap" | "warehouse" | "etl" | "etl-freshness" | "reports" | "audit" | "users" | "school";
type Read = (route: Route, filters: Record<string, string>, signal: AbortSignal) => Promise<unknown>;

function abortableRead(read: Read, route: Route, filters: Record<string, string>, signal: AbortSignal): Promise<unknown> {
  if (signal.aborted) return Promise.reject(new Error("Data read aborted"));
  return new Promise((resolve, reject) => {
    const aborted = () => reject(new Error("Data read aborted"));
    signal.addEventListener("abort", aborted, { once: true });
    Promise.resolve().then(() => read(route, filters, signal)).then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", aborted));
  });
}

async function readRoute(route: Route, filters: Record<string, string>, signal: AbortSignal): Promise<unknown> {
  if (route === "etl-freshness") {
    const { checkEtlFreshness } = await import("@/lib/etl-server");
    return checkEtlFreshness(signal);
  }
  // Fixed local GET handlers retain their existing session/role checks. There
  // is no HTTP fetch to a browser-provided URL and no general SQL capability.
  const routes = {
    executive: () => import("@/app/api/faculty/executive-overview/route"),
    clubs: () => import("@/app/api/faculty/club-events/route"),
    equipment: () => import("@/app/api/faculty/equipment-borrowing/route"),
    repairs: () => import("@/app/api/faculty/maintenance-repairs/route"),
    olap: () => import("@/app/api/faculty/olap/route"),
    warehouse: () => import("@/app/api/faculty/data-warehouse/route"),
    etl: () => import("@/app/api/faculty/etl-monitoring/route"),
    reports: () => import("@/app/api/faculty/reports/route"),
    audit: () => import("@/app/api/faculty/audit-logs/route"),
    users: () => import("@/app/api/faculty/user-management/route"),
    school: () => import("@/app/api/faculty/school-management/route"),
  };
  const { GET } = await routes[route]();
  const response = await GET(new Request(`https://vin.internal/data?${new URLSearchParams(filters)}`, { signal }));
  if (!response.ok) throw new Error("Data source unavailable");
  return response.json();
}

const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const array = (value: unknown) => Array.isArray(value) ? value : [];
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
const text = (value: unknown) => typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").slice(0, 140) : null;
const pick = (value: unknown, keys: string[]) => Object.fromEntries(keys.map((key) => [key, object(value)[key]]).filter(([, value]) => value !== undefined));
const counts = (value: unknown, limit = 15) => array(value).slice(0, limit).map((entry) => ({ label: text(object(entry).label), count: number(object(entry).count) }));
const months = (value: unknown) => array(value).slice(-24).map((entry) => ({ month: text(object(entry).month), count: number(object(entry).count) }));
function frequencies(rows: unknown[], field: string) {
  const result = new Map<string, number>();
  for (const row of rows) { const label = text(object(row)[field]) ?? "Unspecified"; result.set(label, (result.get(label) ?? 0) + 1); }
  return [...result].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count).slice(0, 15);
}
const sources = (value: unknown) => array(value).map((entry) => pick(entry, ["system", "module", "label", "status", "importedAt", "count", "firstDate", "lastDate"]));

function readView(section: SuperAdminModule, value: unknown) {
  const view = object(value);
  const filters: Record<string, string> = {};
  if (view.module === section) for (const [key, entry] of Object.entries(object(view.filters)).slice(0, 16)) {
    if (typeof entry === "string" && entry.length <= (key === "path" ? 4000 : 500)) filters[key] = entry;
  }
  return { filters, pendingChanges: view.module === section && view.pendingChanges === true };
}

export async function loadAdminDataContext(input: Input, read: Read = readRoute): Promise<AdminDataContext | null> {
  if (!isSuperAdminModule(input.section)) return null;
  const section = input.section;
  const view = readView(section, input.view);
  const filters = view.filters;
  const context: AdminDataContext = {
    module: section, status: "available", fetchedAt: new Date().toISOString(), sourceMode: "live", filters: {}, facts: {},
    notes: ["Structured data read on the server for this question. No screenshots or DOM text were used. Source reads can be newer than the page's last refresh."],
  };
  if (object(input.view).module !== section) context.notes.push("Active view filters were not supplied for this section; server defaults are used. Do not claim these are the administrator's current selections.");
  if (view.pendingChanges) context.notes.push("The page has unapplied changes. This read uses the applied filters, not the draft selections.");
  const select = (keys: string[], defaults: Record<string, string> = {}) => {
    const query = { ...defaults };
    for (const key of keys) if (filters[key] !== undefined) query[key] = filters[key];
    context.filters = { ...query };
    if (context.filters.q) context.filters.q = "Search applied; text withheld";
    return query;
  };
  const get = async (route: Route, query: Record<string, string>) => object(await abortableRead(read, route, query, input.signal));
  try {
    if (section === "Executive Dashboard") {
      const data = await get("executive", select(["period"], { period: "6" }));
      const metric = ["requests", "equipmentLoans", "eventAttendance"].includes(filters.metric) ? filters.metric : "requests";
      const system = metric === "equipmentLoans" ? "equipment" : metric === "eventAttendance" ? "clubs" : "maintenance";
      const activity = object(data.activity);
      const summaries = Object.fromEntries(["maintenance", "equipment", "clubs"].map((key) => {
        const group = object(activity[key]);
        return [key, { count: number(group.count), undated: number(group.undated), statuses: counts(group.statuses) }];
      }));
      const timeline = array(data.months).slice(-24).map((entry) => ({ month: text(object(entry).key), counts: pick(object(entry).counts, ["maintenance", "equipment", "clubs"]) }));
      context.filters.metric = metric;
      context.facts = { asOf: text(data.asOf), activity: summaries, repairsCompletedByCompletionDate: number(data.repairsCompleted),
        futureDatedClubEventsAcrossAllDates: number(data.upcomingClubEvents), monthlyActivity: timeline, selectedChartSystem: system, sources: sources(data.sources) };
      const selected = object(activity[system]);
      const pending = array(selected.statuses).find((entry) => String(object(entry).label).toLowerCase() === "pending");
      context.facts.selectedChartPendingSharePercent = number(selected.count) && pending ? Math.round(Number(object(pending).count) / Number(selected.count) * 1000) / 10 : null;
      context.notes.push("Monthly series includes at most the latest 24 months. Totals cover the selected reporting period. For period all, future-dated records are included in activity; for a bounded period, activity ends at asOf. Future-dated club count is across all dates. Completion counts use completion dates, not submission dates.");
    } else if (section === "Performance Analytics") {
      const source = filters.source ?? "clubs";
      if (!["clubs", "equipment", "maintenance"].includes(source)) throw new Error("Invalid source");
      const query = source === "clubs" ? select(["scope"], { scope: "all", view: "analytics" }) : select(["period"], { period: "all", view: "analytics" });
      context.filters.source = source;
      const data = await get(source === "clubs" ? "clubs" : source === "equipment" ? "equipment" : "repairs", query);
      context.facts = {
        ...pick(data, ["eventCount", "clubCount", "participantTarget", "eventsWithTarget", "undatedCount", "requestCount", "pendingCount", "inventoryCount", "availableUnits", "totalUnits", "total", "pending", "completed"]),
        months: months(data.months), statuses: counts(data.statuses ?? data.reviews), categories: counts(data.categories ?? data.inventoryCategories), priorities: counts(data.priorities), requestTypes: counts(data.requestTypes),
      };
      context.notes.push("Breakdowns are limited to 15 groups and 24 monthly entries. Participant target is planned participation, not actual attendance. Date and period semantics follow the selected source's analytics endpoint.");
    } else if (section === "OLAP Explorer") {
      const data = await get("olap", select(["system", "category", "status", "rows", "columns", "measure", "from", "to", "path"], { system: "all", rows: "month", columns: "status", measure: "records", category: "", status: "", from: "", to: "", path: "" }));
      const columns = array(data.columns).slice(0, 20).map(text);
      context.sourceMode = array(data.sources).some((entry) => object(entry).importedAt) ? "warehouse-snapshot" : "live";
      context.facts = { records: number(data.records), measuredRecords: number(data.measuredRecords), total: number(data.total),
        columns, columnTotals: array(data.columnTotals).slice(0, 20), labelledColumnTotals: columns.map((label, index) => ({ label, total: number(array(data.columnTotals)[index]) })), totalRows: array(data.rows).length,
        rows: array(data.rows).slice(0, 25).map((entry) => ({ label: text(object(entry).label), values: array(object(entry).values).slice(0, 20), total: number(object(entry).total) })), sources: sources(data.sources) };
      context.notes.push("Preview is capped at 25 rows and 20 columns; grand total and record counts cover the full applied query. Null measured values mean unavailable or inapplicable, not zero. Imported data reflects saved snapshots, not necessarily the newest source records.");
      const measure = context.filters.measure;
      if (isPercentageMeasure(measure)) context.notes.push(pivotMeasureHelp[measure as PivotMeasure]);
      if (/\b(?:prioriti[sz]\w*|attention|which.*system|what.*should|need.*look|look.*first|focus.*on)\b/i.test(input.question)) {
        try {
          const comparison = await get("olap", { focus: "1", system: "all", from: context.filters.from ?? "", to: context.filters.to ?? "" });
          if (!Array.isArray(comparison.systems) || !["all", "maintenance", "equipment", "clubs"].includes(String(object(comparison.focus).system))) throw new Error("Source comparison unavailable");
          context.facts.sourceComparison = array(comparison.systems).filter(entry => ["maintenance", "equipment", "clubs"].includes(String(object(entry).system)))
            .map(entry => { const source = object(entry); return { system: text(source.system), available: source.available === true, records: number(source.records), pending: number(source.pending), onHold: number(source.blocked), attentionCount: number(source.attention), importedAt: text(source.importedAt) }; });
          context.facts.suggestedInvestigation = { system: text(object(comparison.focus).system), reason: text(object(comparison.focus).reason), method: text(comparison.method) };
          context.notes.push("Source comparison uses the same date bounds across all sources, before the applied system/category/status/hierarchy filters. Use it to explain which source to inspect, not to claim proven urgency or cause. Unavailable sources have unknown counts; snapshots may lag live systems.");
        } catch {
          context.notes.push("Cross-source prioritization could not be read. Explain the current pivot only; do not guess that Maintenance or any other source needs the most attention.");
        }
      }
    } else if (section === "Data Warehouse") {
      const data = await get("warehouse", select(["system", "q", "page"], { system: "all", q: "", page: "1" }));
      context.sourceMode = array(data.sources).some((entry) => object(entry).importedAt) ? "warehouse-snapshot" : "live";
      context.facts = { matches: number(data.matches), pageSize: number(data.pageSize), visiblePageRecords: array(data.records).length,
        pageStatuses: frequencies(array(data.records), "status"), pageCategories: frequencies(array(data.records), "category"), sources: sources(data.sources) };
      context.notes.push("Status/category breakdowns describe only the current page. No record titles, personal names, or record IDs are included. Snapshot timestamps are not proof of current freshness.");
    } else if (section === "ETL Monitoring") {
      const freshness = filters.mode === "check" || /\b(?:fresh|latest|up.to.date|new data|new records|updates?)\b/i.test(input.question);
      context.filters = { mode: freshness ? "freshness-check" : "run-history" };
      if (freshness) {
        const data = await get("etl-freshness", {});
        context.facts = { checkedAt: data.checkedAt, freshness: array(data.freshness).map((entry) => pick(entry, ["system", "status", "added", "updated", "removed", "liveCount", "warehouseCount", "importedAt"])),
          quality: array(data.sources).map((entry) => pick(entry, ["system", "status", "records", "quality", "failure"])), comparisonError: text(data.comparisonError) };
      } else {
        const data = await get("etl", {});
        const runs = array(data.runs);
        const selected = filters.runId ? runs.find((entry) => object(entry).id === filters.runId) : runs[0];
        context.facts = { job: pick(data.job, ["enabled", "cadence", "next_run_at", "scheduler_at"]),
          selectedRun: selected ? { ...pick(selected, ["status", "trigger", "started_at", "finished_at", "progress", "records_read", "records_loaded", "records_flagged"]),
            sources: array(object(selected).sources).map((entry) => pick(entry, ["system", "status", "records", "loaded", "quality", "failure"])) } : null,
          recentRuns: runs.slice(0, 5).map((entry) => pick(entry, ["status", "trigger", "started_at", "records_read", "records_loaded", "records_flagged"])), snapshots: array(data.snapshots).map((entry) => pick(entry, ["system", "count", "imported_at"])) };
      }
      context.notes.push("This is a read-only check; no import was started, no schedule was changed, and no data was saved.");
    } else if (["Maintenance and Repairs", "Equipment Borrowing", "Club Event Facilitation"].includes(section)) {
      const route = section === "Maintenance and Repairs" ? "repairs" : section === "Equipment Borrowing" ? "equipment" : "clubs";
      const defaults: Record<string, string> = route === "repairs" ? { q: "", status: "all", page: "1" } : route === "equipment" ? { q: "", view: "requests", page: "1" } : { q: "", scope: "all", page: "1" };
      const data = await get(route, select(["q", "status", "scope", "view", "page"], defaults));
      const rows = array(data.reports ?? data.rows ?? data.events);
      context.facts = { ...pick(data, ["total", "pending", "completed", "totalRequests", "pendingRequests", "inventoryItems", "totalEvents", "upcomingDates", "totalClubs", "matches", "pageSize"]), visiblePageRecords: rows.length,
        pageStatuses: frequencies(rows, route === "clubs" ? "review_status" : "status"), pageCategories: frequencies(rows, "category") };
      if (route === "clubs") {
        const dates = rows.map((row) => text(object(row).event_date)).filter((date): date is string => !!date && /^\d{4}-\d{2}-\d{2}$/.test(date)).sort();
        const targets = rows.map((row) => number(object(row).target_participants)).filter((value): value is number => value !== null);
        context.facts.pageEventSummary = { earliestDate: dates[0] ?? null, latestDate: dates.at(-1) ?? null,
          eventsWithParticipantTarget: targets.length, plannedParticipantTarget: targets.length ? targets.reduce((sum, value) => sum + value, 0) : null };
        context.notes.push("totalEvents, upcomingDates and totalClubs are source-wide headline counts. Search and scope apply to matches and this page's events, not those headline counts. Page participant targets are planned values, not attendance or unique people.");
      }
      context.notes.push("Breakdowns are for the current page, not the whole source. Personal names, record titles, IDs, and locations are not included.");
    } else if (section === "Reports and Exports") {
      const query = select(["kind", "scope", "from", "to"], { kind: "records", scope: "all", from: "", to: "", format: "preview" });
      const data = await get("reports", query);
      context.facts = { totalRows: number(data.totalRows), previewRows: array(data.rows).length, sources: sources(data.sources),
        ...(query.kind === "summary" ? { summaryPreview: array(data.rows).slice(0, 12).map(row => ({ system: text(array(row)[0]), section: text(array(row)[1]), metric: text(array(row)[2]), value: number(array(row)[3]), unit: text(array(row)[4]), period: text(array(row)[5]), readAt: text(array(row)[6]) })) } : {}),
        ...(query.kind === "analytics" ? { analyticsPreview: array(data.rows).slice(0, 12).map(row => ({ system: text(array(row)[0]), breakdown: text(array(row)[1]), group: text(array(row)[2]), records: number(array(row)[3]), participantTarget: number(array(row)[4]) })) } : {}),
        ...(query.kind === "monthly" ? { monthlyPreview: array(data.rows).slice(0, 12).map((row) => ({ system: text(array(row)[0]), month: text(array(row)[1]), records: number(array(row)[2]), participantTarget: number(array(row)[3]) })) } : {}) };
      context.notes.push("Individual report rows and audit actors are omitted. Summary previews are limited to 12 groups. Analytics sections are separate distributions of the same records and must not be added together. This data read does not create or verify an export.");
    } else if (section === "Audit Logs") {
      const data = await get("audit", {});
      const search = filters.q?.trim().toLowerCase();
      const filtered = array(data.events).filter((entry) => (!filters.auditModule || object(entry).module === filters.auditModule) && (!filters.outcome || filters.outcome === "all" || object(entry).outcome === filters.outcome)
        && (!search || [filters.includeIds === "true" ? object(entry).id : "", object(entry).actor, object(entry).module, object(entry).action, object(entry).record].some((value) => String(value ?? "").toLowerCase().includes(search))));
      context.filters = { auditModule: filters.auditModule ?? "all", outcome: filters.outcome ?? "all" };
      if (search) context.filters.search = "Search applied; text withheld";
      context.facts = { matchingRecentEvents: filtered.length, outcomes: frequencies(filtered, "outcome"), modules: frequencies(filtered, "module"), sources: sources(data.sources) };
      context.notes.push("Recent-history window only. Actor names, record descriptions, search text, and event IDs are omitted from the summary.");
    } else if (section === "User Management") {
      const query = select(["directory", "q", "page"], { directory: "faculty", q: "", page: "1" });
      if (filters.site) { query.site = filters.site; context.filters.site = filters.site; }
      const data = await get("users", query);
      context.facts = { matchingAccounts: number(data.total), visiblePageAccounts: array(data.records).length, pageStatuses: frequencies(array(data.records), "status") };
      context.notes.push("Aggregate account counts only. Do not make eligibility or personnel decisions from these counts. Names, emails, and IDs are not included.");
    } else if (section === "School Management") {
      const data = await get("school", select(["resource"], { resource: "colleges" }));
      const rows = array(data.records);
      const hasActiveFlags = rows.some((entry) => typeof object(entry).is_active === "boolean");
      context.facts = { directoryRecords: Array.isArray(data.records) ? rows.length : null,
        activeRecords: hasActiveFlags ? rows.filter((entry) => object(entry).is_active === true).length : null,
        inactiveRecords: hasActiveFlags ? rows.filter((entry) => object(entry).is_active === false).length : null,
        statusBreakdown: frequencies(rows.filter((entry) => typeof object(entry).status === "string"), "status"),
        documentsStored: typeof data.storageReady === "boolean" ? data.storageReady : null,
        calendarEvents: Array.isArray(data.events) ? data.events.length : null };
      context.notes.push("Directory-wide aggregate only; local text and college filters are not applied. Individual records, addresses, contacts, and policy document text are omitted.");
    } else {
      context.status = "unsupported"; context.sourceMode = "configuration";
      context.notes.push("This section currently exposes interface guidance to Vin, not a structured record summary. Say exactly which data is unavailable rather than claiming that all dashboard data is inaccessible.");
    }
  } catch {
    context.status = "unavailable";
    context.facts = {};
    context.notes.push("The authenticated data read failed or timed out. Do not invent figures or reuse earlier messages as current evidence. Ask the administrator to refresh or check the source connection.");
  }
  context.fetchedAt = new Date().toISOString();
  return context;
}
