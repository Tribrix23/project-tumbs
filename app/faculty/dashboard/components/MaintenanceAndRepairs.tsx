"use client";

import { useEffect, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { VinViewResult } from "@/assistant/components/VinViewResult";
import { repairStatuses, type RepairRegister, type RepairReport } from "@/lib/maintenance-repairs";

type Filters = { search: string; status: string; page: number };
type Result = { filters: Filters; feed: RepairRegister } | { filters: Filters; error: string };

const metrics = [
  ["Total reports", "total"],
  ["Pending", "pending"],
  ["Completed", "completed"],
] as const;
const control = "min-h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const button = `${control} cursor-pointer font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50`;
const cell = "px-4 py-3.5 align-top sm:px-5";
const number = new Intl.NumberFormat("en-PH");
const campusDate = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "Asia/Manila" });
const statusColors = new Map([
  ["pending", "bg-amber-50 text-amber-900"],
  ["on hold", "bg-amber-50 text-amber-900"],
  ["approved", "bg-blue-50 text-blue-900"],
  ["assigned", "bg-blue-50 text-blue-900"],
  ["in progress", "bg-blue-50 text-blue-900"],
  ["completed", "bg-emerald-50 text-emerald-900"],
  ["rejected", "bg-rose-50 text-rose-900"],
]);

function dateLabel(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : campusDate.format(date);
}

function ReportRow({ report }: { report: RepairReport }) {
  const place = report.location_text?.trim() || [report.building, report.floor, report.room_number].filter(Boolean).join(" · ");
  const status = report.status?.trim() || "Unspecified";
  const color = statusColors.get(status.toLowerCase()) ?? "bg-slate-100 text-slate-700";
  return (
    <tr>
      <th scope="row" className={`${cell} text-left font-semibold wrap-anywhere`}>
        {report.title?.trim() || "Untitled repair report"}
        <span className="mt-0.5 block font-normal text-slate-600">
          {[report.id, report.category].filter(Boolean).join(" · ")}
        </span>
      </th>
      <td className={`${cell} wrap-anywhere`}>{place || "—"}</td>
      <td className={`${cell} whitespace-nowrap`}>{dateLabel(report.submitted_at)}</td>
      <td className={`${cell} whitespace-nowrap`}>{dateLabel(report.target_completion_date)}</td>
      <td className={cell}>{report.priority?.trim() || "—"}</td>
      <td className={cell}>
        <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap ${color}`}>{status}</span>
        {report.archived && <span className="mt-1 block text-xs text-slate-600">Archived</span>}
      </td>
    </tr>
  );
}

export function MaintenanceAndRepairs() {
  const [input, setInput] = useState("");
  const [filters, setFilters] = useState<Filters>({ search: "", status: "all", page: 1 });
  const [result, setResult] = useState<Result | null>(null);
  const current = result?.filters === filters ? result : null;
  const feed = current && "feed" in current ? current.feed : null;
  const error = current && "error" in current ? current.error : null;
  const lastPage = feed ? Math.ceil(feed.matches / feed.pageSize) : 0;
  useVinView("Maintenance and Repairs", { q: filters.search, status: filters.status, page: String(filters.page) }, { loaded: !!feed });

  useEffect(() => {
    const controller = new AbortController();
    async function loadReports() {
      try {
        const query = new URLSearchParams({ q: filters.search, status: filters.status, page: String(filters.page) });
        const response = await fetch(`/api/faculty/maintenance-repairs?${query}`, {
          cache: "no-store", signal: controller.signal,
        });
        const body = await response.json();
        if (controller.signal.aborted) return;
        setResult(response.ok
          ? { filters, feed: body as RepairRegister }
          : { filters, error: typeof body?.error === "string" ? body.error : "Repair reports are unavailable." });
      } catch {
        if (!controller.signal.aborted) setResult({ filters, error: "Repair reports could not be loaded. Try refreshing." });
      }
    }
    void loadReports();
    return () => controller.abort();
  }, [filters]);

  function goToPage(page: number) {
    setFilters((previous) => ({ ...previous, page }));
  }

  return (
    <section aria-labelledby="repair-register-heading" className="flex h-full min-h-0 flex-col gap-5 [@media(max-height:40rem)]:overflow-y-auto">
      <VinViewResult loading={!current} error={error} count={feed?.reports.length} />
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <h2 id="repair-register-heading" className="font-serif text-2xl font-semibold">Repair register</h2>
        <button type="button" className={button} disabled={!current} onClick={() => setFilters((previous) => ({ ...previous }))}>
          Refresh reports
        </button>
      </div>

      <dl aria-busy={!current} className="grid shrink-0 grid-cols-3 divide-x divide-[#132337]/10 rounded-xl border border-[#132337]/10 bg-white">
        {metrics.map(([label, field]) => (
          <div key={field} className="min-w-0 px-3 py-3 sm:px-5">
            <dt className="text-xs leading-4 font-medium text-slate-600 sm:text-sm">{label}</dt>
            <dd className="mt-1 flex h-7 items-center text-lg font-semibold tabular-nums sm:text-xl">
              {feed ? number.format(feed[field]) : error ? (
                <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></>
              ) : <span aria-hidden="true" className="h-4 w-8 rounded bg-slate-200 motion-safe:animate-pulse" />}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex min-h-0 flex-col overflow-clip rounded-xl border border-[#132337]/10 bg-white [@media(max-height:40rem)]:shrink-0">
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <h3 id="repair-reports-heading" className="font-serif text-xl font-semibold">Repair reports</h3>
            {feed && <p aria-live="polite" className="mt-1 text-sm text-slate-600">
              {number.format(feed.matches)} {feed.matches === 1 ? "report" : "reports"}
            </p>}
          </div>
          <form role="search" aria-label="Filter repair reports" className="flex min-w-0 flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setFilters((previous) => ({ ...previous, search: input.trim(), page: 1 }));
            }}>
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
              Search reports
              <input data-vin-control="search" type="search" value={input} maxLength={100} placeholder="Report ID or title" className={control}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setInput(value);
                  if (!value) setFilters((previous) => ({ ...previous, search: "", page: 1 }));
                }} />
            </label>
            <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
              Status
              <select data-vin-control="status" value={filters.status} className={control} onChange={(event) => {
                const status = event.currentTarget.value;
                setFilters((previous) => ({ ...previous, status, search: input.trim(), page: 1 }));
              }}>
                <option value="all">All statuses</option>
                {repairStatuses.map((status) => <option key={status}>{status}</option>)}
                <option value="archived">Archived</option>
              </select>
            </label>
            <button data-vin-control="searchApply" type="submit" className={button}>Search</button>
          </form>
        </div>

        {!current && <p role="status" className="px-4 py-6 text-sm text-slate-600 sm:px-5">Loading repair reports…</p>}
        {error && <p role="alert" className="px-4 py-6 text-sm text-slate-700 sm:px-5">{error}</p>}
        {feed && (feed.reports.length > 0 ? (
          <div data-vin-scroll="records" role="region" aria-labelledby="repair-reports-heading" tabIndex={0}
            className="min-h-0 overflow-auto [scrollbar-color:#8d9eaf_#f4f6f9] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] [@media(max-height:40rem)]:max-h-[55dvh]">
            <table className="w-full min-w-[50rem] text-left text-sm">
              <caption className="sr-only">Maintenance and repair reports</caption>
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600 shadow-[0_1px_0_#e2e8f0]">
                <tr>
                  {["Report", "Location", "Submitted", "Target date", "Priority", "Status"]
                    .map((heading) => <th scope="col" key={heading} className={cell}>{heading}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {feed.reports.map((report) => <ReportRow key={report.id} report={report} />)}
              </tbody>
            </table>
          </div>
        ) : (
          <p role="status" className="px-4 py-8 text-sm text-slate-600 sm:px-5">
            {filters.page > 1 ? "This page has no reports. Return to the first page."
              : filters.search || filters.status !== "all" ? "No repair reports match these filters."
                : "No repair reports have been submitted yet."}
          </p>
        ))}
        {feed && (filters.page > 1 || lastPage > 1) && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5">
            <p aria-live="polite" className="text-sm text-slate-600">
              {feed.reports.length > 0 && `Page ${number.format(filters.page)} of ${number.format(lastPage)}`}
            </p>
            <div className="flex flex-wrap gap-2">
              {feed.reports.length === 0 && <button type="button" className={button} onClick={() => goToPage(1)}>First page</button>}
              <button data-vin-control="previous" type="button" className={button} disabled={filters.page === 1} onClick={() => goToPage(filters.page - 1)}>Previous</button>
              <button data-vin-control="next" type="button" className={button} disabled={filters.page >= lastPage} onClick={() => goToPage(filters.page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
