"use client";

import { useEffect, useRef, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { AUDIT_ACTIVITY_LIMIT, AUDIT_MODULES, type AuditFeed, type AuditOutcome } from "@/lib/audit-activity";
import { SETTING_CHOICES, type WorkspaceSettings } from "./workspace-settings";

const outcomeStyle: Record<AuditOutcome, string> = {
  Success: "bg-emerald-50 text-emerald-800",
  Denied: "bg-amber-50 text-amber-900",
  Failed: "bg-rose-50 text-rose-900",
  Recorded: "bg-slate-100 text-slate-700",
};
const control = "h-10 w-full min-w-0 rounded-lg border border-[#132337]/20 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]";
const headerCell = "px-3 py-3 font-semibold";
type ResponseState = { refresh: number; feed: AuditFeed } | { refresh: number; error: string };

export function AuditLogs({ settings }: {
  settings: Pick<WorkspaceSettings, "auditTimeZone" | "auditOrder" | "auditClock" | "auditOutcome" | "density" | "showAuditIds">;
}) {
  const { auditTimeZone, auditOrder, auditClock, auditOutcome, density, showAuditIds } = settings;
  const [query, setQuery] = useState("");
  const [module, setModule] = useState("");
  const [outcome, setOutcome] = useState(auditOutcome);
  const [refresh, setRefresh] = useState(0);
  useVinView("Audit Logs", { auditModule: module, outcome, q: query, includeIds: String(showAuditIds) });
  const [response, setResponse] = useState<ResponseState | null>(null);
  const tableRegion = useRef<HTMLDivElement>(null);
  const current = response?.refresh === refresh ? response : null;
  const feed = current && "feed" in current ? current.feed : null;
  const error = current && "error" in current ? current.error : null;
  const search = query.trim().toLowerCase();
  const visible = (feed?.events ?? []).filter((event) =>
    (!module || event.module === module) &&
    (outcome === "all" || event.outcome === outcome) &&
    (!search || [showAuditIds ? event.id : "", event.actor ?? "Not recorded", event.module, event.action, event.record]
      .some((value) => value.toLowerCase().includes(search)))
  );
  if (auditOrder === "oldest") visible.reverse();
  const sourceNotes = feed?.sources.flatMap(({ module, status }) => status === "available" ? [] : [
    `${module} (${status === "partial" ? "partial history" : status === "not-connected" ? "not connected" : "unavailable"})`,
  ]) ?? [];

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/faculty/audit-logs", { cache: "no-store", signal: controller.signal });
        const payload = await response.json();
        if (controller.signal.aborted) return;
        setResponse(response.ok
          ? { refresh, feed: payload as AuditFeed }
          : { refresh, error: typeof payload?.error === "string" ? payload.error : "Activity history is unavailable." });
      } catch {
        if (!controller.signal.aborted) setResponse({ refresh, error: "Activity history could not be loaded. Try refreshing." });
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh]);

  const dateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: auditTimeZone });
  const timeFormat = new Intl.DateTimeFormat("en-PH", { timeStyle: "short", timeZone: auditTimeZone, hourCycle: auditClock === "24h" ? "h23" : "h12" });
  const dataCell = density === "compact" ? "px-3 py-1.5" : "px-3 py-3";

  function resetScroll() {
    if (tableRegion.current) tableRegion.current.scrollTop = 0;
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col rounded-xl border border-[#132337]/12 bg-white p-4 sm:p-6" aria-labelledby="audit-log-title">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-slate-200 pb-3 sm:pb-4">
        <div>
          <h2 id="audit-log-title" className="font-serif text-2xl font-bold">Activity history</h2>
          <p className="mt-1 text-sm text-slate-600">Recent activity from saved workflow records. Some records only retain the latest change.</p>
        </div>
        <button type="button" disabled={!current} onClick={() => { resetScroll(); setRefresh((value) => value + 1); }}
          className="min-h-10 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186] disabled:cursor-default disabled:opacity-60">
          Refresh activity
        </button>
      </header>
      <div role="search" aria-label="Filter audit events" className="grid shrink-0 grid-cols-2 gap-2 py-3 sm:grid-cols-[minmax(12rem,1.4fr)_minmax(9rem,1fr)_minmax(8rem,0.7fr)_auto] sm:items-end sm:gap-3">
        <label className="col-span-2 grid gap-1 text-xs font-medium sm:col-span-1">
          Search activity
          <input type="search" className={control} placeholder="Activity, actor, or record" value={query} onChange={(event) => {
            setQuery(event.target.value);
            resetScroll();
          }} />
        </label>
        <div className="grid min-w-0 gap-1 text-xs font-medium">
          <label htmlFor="audit-module">Module</label>
          <select id="audit-module" className={control} value={module} onChange={(event) => {
            setModule(event.target.value);
            resetScroll();
          }}>
            <option value="">All modules</option>
            {AUDIT_MODULES.map((name) => <option key={name}>{name}</option>)}
          </select>
        </div>
        <div className="grid min-w-0 gap-1 text-xs font-medium">
          <label htmlFor="audit-outcome">Outcome</label>
          <select id="audit-outcome" className={control} value={outcome} onChange={(event) => {
            setOutcome(event.target.value as WorkspaceSettings["auditOutcome"]);
            resetScroll();
          }}>
            {Object.entries(SETTING_CHOICES.auditOutcome).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <button type="button" className="h-10 cursor-pointer justify-self-start rounded-lg px-3 text-sm font-semibold text-[#244a70] hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] disabled:cursor-default disabled:text-slate-400"
          disabled={!query && !module && outcome === "all"} onClick={() => {
            setQuery("");
            setModule("");
            setOutcome("all");
            resetScroll();
          }}>Clear filters</button>
      </div>
      {sourceNotes.length > 0 && <p role="status" className="mb-3 shrink-0 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
        History coverage · {sourceNotes.join(", ")}
      </p>}
      <div ref={tableRegion} tabIndex={0} role="region" aria-label="Audit events table"
        className="min-h-0 overflow-auto overscroll-contain rounded-lg border border-slate-200 [scrollbar-color:#8d9eaf_#f4f6f9] [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="sticky top-0 bg-[#eef2f6] text-xs text-slate-700">
            <tr>
              <th scope="col" className={headerCell} aria-sort={auditOrder === "newest" ? "descending" : "ascending"}>Date and time</th>
              <th scope="col" className={headerCell}>Activity</th>
              <th scope="col" className={headerCell}>Actor</th>
              <th scope="col" className={headerCell}>Module</th>
              <th scope="col" className={headerCell}>Outcome</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {visible.map((event) => {
              const date = new Date(event.timestamp);
              return (
                <tr key={event.id}>
                  <td className={`${dataCell} whitespace-nowrap tabular-nums`}>
                    <time dateTime={event.timestamp}>{dateFormat.format(date)}
                      <span className="block text-xs text-slate-600">{timeFormat.format(date)}</span>
                    </time>
                  </td>
                  <th scope="row" className={`${dataCell} font-semibold`}>
                    {event.action}
                    <span className="block text-xs font-normal text-slate-600">{event.record}{showAuditIds && ` · ${event.id}`}</span>
                  </th>
                  <td className={dataCell}>{event.actor ?? "Not recorded"}</td>
                  <td className={dataCell}>{event.module}</td>
                  <td className={dataCell}>
                    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${outcomeStyle[event.outcome]}`}>{event.outcome}</span>
                  </td>
                </tr>
              );
            })}
            {!visible.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-sm text-slate-600">
              {error ? <span role="alert">{error}</span> : !current ? <span role="status">Loading activity…</span>
                : search || module || outcome !== "all" ? "No recorded events match your filters."
                  : "No recent activity is available from the configured sources."}
            </td></tr>}
          </tbody>
        </table>
      </div>
      <footer className="mt-3 flex shrink-0 flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-slate-600">
        <p role="status">{feed ? `${visible.length} of ${feed.events.length} recorded events · Up to ${AUDIT_ACTIVITY_LIMIT} per activity type` : ""}</p>
        <p>{SETTING_CHOICES.auditTimeZone[auditTimeZone]}</p>
      </footer>
    </section>
  );
}
