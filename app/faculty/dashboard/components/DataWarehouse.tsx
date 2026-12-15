"use client";

import { useEffect, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { VinViewResult } from "@/assistant/components/VinViewResult";
import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { isOperationDate, type WarehouseFeed } from "@/lib/operations-data";

type Filters = { system: ConnectedSite | "all"; search: string; page: number };
type WarehouseResult = { filters: Filters; data: WarehouseFeed } | { filters: Filters; error: string };

const initialFilters: Filters = { system: "all", search: "", page: 1 };
const sites = Object.keys(CONNECTED_SITES) as ConnectedSite[];
const number = new Intl.NumberFormat("en-PH");
const dates = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
const panel = "min-w-0 rounded-xl border border-[#132337]/10 bg-white";
const control = "min-h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const button = `${control} cursor-pointer font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50`;
const cell = "border-b border-slate-200 px-4 py-3 text-left align-top text-sm";
const statuses = {
  connected: { label: "Connected", color: "bg-emerald-50 text-emerald-800" },
  "not-connected": { label: "Not connected", color: "bg-slate-100 text-slate-700" },
  unavailable: { label: "Unavailable", color: "bg-amber-50 text-amber-900" },
  checking: { label: "Checking", color: "bg-slate-100 text-slate-700" },
};

function dateLabel(value: string | null) {
  return value && isOperationDate(value) ? dates.format(new Date(`${value}T00:00:00Z`)) : value || "—";
}

export function DataWarehouse() {
  const [input, setInput] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const [filters, setFilters] = useState(initialFilters);
  const [result, setResult] = useState<WarehouseResult | null>(null);
  const current = result?.filters === filters ? result : null;
  const feed = current && "data" in current ? current.data : null;
  const catalog = result && "data" in result ? result.data.sources : [];
  const error = current && "error" in current ? current.error : null;
  const inputQuery = input.trim();
  const pageCount = feed ? Math.ceil(feed.matches / feed.pageSize) : 0;
  const sourceSelection = catalog.filter(({ system }) => filters.system === "all" || system === filters.system);
  const hasConnectedSource = sourceSelection.some(({ status }) => status === "connected");
  const unavailable = sourceSelection.filter(({ status }) => status === "unavailable");
  useVinView("Data Warehouse", { system: filters.system, q: filters.search, page: String(filters.page) }, { loaded: !!feed });

  useEffect(() => {
    if (isComposing || inputQuery === filters.search) return;
    const timer = window.setTimeout(() => setFilters((previous) => ({
      ...previous, search: inputQuery, page: 1,
    })), 300);
    return () => window.clearTimeout(timer);
  }, [inputQuery, isComposing, filters.search]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams({ system: filters.system, q: filters.search, page: String(filters.page) });
        const response = await fetch(`/api/faculty/data-warehouse?${params}`, {
          cache: "no-store", signal: controller.signal,
        });
        const payload = await response.json();
        if (controller.signal.aborted) return;
        setResult(response.ok
          ? { filters, data: payload as WarehouseFeed }
          : { filters, error: typeof payload?.error === "string" ? payload.error : "Warehouse records are unavailable." });
      } catch {
        if (!controller.signal.aborted) setResult({ filters, error: "Warehouse records could not be loaded. Try refreshing." });
      }
    }
    void load();
    return () => controller.abort();
  }, [filters]);

  function goToPage(page: number) {
    setFilters((previous) => ({ ...previous, page }));
  }

  return (
    <section aria-labelledby="warehouse-title"
      className="flex h-full min-h-0 flex-col gap-5 max-md:overflow-y-auto max-md:overscroll-contain [@media(max-height:46rem)]:overflow-y-auto [@media(max-height:46rem)]:overscroll-contain">
      <VinViewResult loading={!current} error={error} count={hasConnectedSource ? feed?.records.length : null} />
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="warehouse-title" className="font-serif text-2xl font-semibold sm:text-3xl">Operations data catalog</h2>
          <p className="mt-1 text-sm text-slate-600">{catalog.some((source) => source.importedAt)
            ? "Browse the latest imported warehouse snapshots. Run an ETL import to update them."
            : "Browse live records from connected campus systems until the first ETL import."}</p>
        </div>
        <button type="button" className={button} disabled={!current}
          onClick={() => setFilters((previous) => ({ ...previous }))}>
          Refresh records
        </button>
      </div>

      <ul data-vin-tour="warehouse-sources" aria-label="Source catalog" aria-busy={!current && catalog.length === 0}
        className={`${panel} grid shrink-0 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0`}>
        {sites.map((site) => {
          const source = catalog.find(({ system }) => system === site);
          const status = statuses[source?.status ?? (error ? "unavailable" : "checking")];
          const range = source?.firstDate && source.lastDate
            ? source.firstDate === source.lastDate
              ? dateLabel(source.firstDate)
              : `${dateLabel(source.firstDate)} – ${dateLabel(source.lastDate)}`
            : "No dated records";
          return (
            <li key={site} className="min-w-0 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold">{CONNECTED_SITES[site]}</span>
                <span className={`rounded-md px-2 py-1 text-xs font-semibold ${status.color}`}>{source?.importedAt ? "Imported" : status.label}</span>
              </div>
              <p className="mt-2 min-h-5 text-sm text-slate-600">
                {typeof source?.count === "number"
                  ? <><span className="font-semibold tabular-nums text-[#132337]">{number.format(source.count)}</span>{source.count === 1 ? " record" : " records"}</>
                  : !current && !source
                    ? <span aria-hidden="true" className="inline-block h-3 w-16 rounded bg-slate-200 motion-safe:animate-pulse" />
                    : "—"}
              </p>
              {source?.status === "connected" && <p className="mt-0.5 text-xs text-slate-600">{range}</p>}
              {source?.importedAt && <p className="mt-1 text-xs text-slate-500">Imported {new Date(source.importedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })} PHT</p>}
            </li>
          );
        })}
      </ul>

      <div className={`${panel} flex min-h-0 flex-1 flex-col overflow-hidden max-md:flex-none [@media(max-height:46rem)]:flex-none`}>
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-slate-200 px-4 py-3.5">
          <div>
            <h3 id="warehouse-records" className="font-serif text-xl font-semibold">Records</h3>
            {feed && hasConnectedSource && <p className="mt-0.5 text-sm text-slate-600" aria-live="polite">
              {number.format(feed.matches)} {feed.matches === 1 ? "match" : "matches"}
            </p>}
          </div>
          <div data-vin-tour="warehouse-filters" role="search" aria-label="Filter warehouse records" className="flex w-full flex-wrap gap-3 sm:w-auto">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
              Search records
              <input data-vin-control="search" type="search" value={input} maxLength={100} className={control}
                placeholder="Name, category, or status"
                onChange={(event) => setInput(event.currentTarget.value)}
                onCompositionStart={() => setIsComposing(true)}
                onCompositionEnd={() => setIsComposing(false)} />
            </label>
            <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
              System
              <select data-vin-control="system" value={filters.system} className={control} onChange={(event) => {
                const system = event.currentTarget.value as Filters["system"];
                setFilters((previous) => ({ ...previous, system, page: 1 }));
              }}>
                <option value="all">All connected systems</option>
                {sites.map((site) => (
                  <option key={site} value={site} disabled={catalog.some(({ system, status }) => system === site && status === "not-connected")}>
                    {CONNECTED_SITES[site]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {!current && <div role="status" className="space-y-3 px-4 py-5 text-sm text-slate-600">
          <p>Loading records…</p>
          <div aria-hidden="true" className="h-3 w-4/5 rounded bg-slate-100 motion-safe:animate-pulse" />
          <div aria-hidden="true" className="h-3 w-2/3 rounded bg-slate-100 motion-safe:animate-pulse" />
        </div>}
        {error && <p role="alert" className="px-4 py-5 text-sm text-slate-700">{error}</p>}
        {feed && unavailable.length > 0 && <p role="status" className="border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Data unavailable from {unavailable.map(({ system }) => CONNECTED_SITES[system]).join(", ")}. Try refreshing.
        </p>}
        {feed && !hasConnectedSource && unavailable.length === 0 && <p role="status" className="px-4 py-5 text-sm text-slate-700">
          No selected systems are connected.
        </p>}
        {feed && hasConnectedSource && feed.records.length === 0 && <p role="status" className="px-4 py-5 text-sm text-slate-700">
          {feed.matches > 0 ? "This page is empty. Go to the first page to see the latest results." : "No records match your filters."}
        </p>}
        {feed && feed.records.length > 0 && (
          <div data-vin-scroll="records" data-vin-tour="warehouse-records" role="region" aria-labelledby="warehouse-records" tabIndex={0}
            className="min-h-0 flex-1 overflow-auto overscroll-contain [scrollbar-color:#8d9eaf_#f4f6f9] [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] max-md:max-h-96 [@media(max-height:46rem)]:max-h-72">
            <table className="w-full min-w-[42rem] border-separate border-spacing-0">
              <caption className="sr-only">Live operational records</caption>
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700">
                <tr>
                  {["Record", "System", "Date", "Category", "Status"].map((heading) => <th key={heading} scope="col" className={cell}>{heading}</th>)}
                </tr>
              </thead>
              <tbody>
                {feed.records.map((record) => (
                  <tr key={`${record.system}:${record.id}`}>
                    <th scope="row" className={`${cell} font-semibold`}>
                      {record.title?.trim() || "Untitled record"}
                      {record.group && <span className="mt-0.5 block font-normal text-slate-600">{record.group}</span>}
                    </th>
                    <td className={cell}>{CONNECTED_SITES[record.system]}</td>
                    <td className={`${cell} whitespace-nowrap`}>{dateLabel(record.date)}</td>
                    <td className={cell}>{record.category || "—"}</td>
                    <td className={`${cell} capitalize`}>{record.status?.replace(/[_-]+/g, " ") || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {feed && (filters.page > 1 || pageCount > 1) && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
            <p className="text-sm text-slate-600">
              {filters.page <= pageCount && `Page ${number.format(filters.page)} of ${number.format(pageCount)}`}
            </p>
            <div className="flex flex-wrap gap-2">
              {filters.page > 1 && feed.records.length === 0 && <button type="button" className={button} onClick={() => goToPage(1)}>First page</button>}
              <button data-vin-control="previous" type="button" className={button} disabled={filters.page === 1} onClick={() => goToPage(filters.page - 1)}>Previous</button>
              <button data-vin-control="next" type="button" className={button} disabled={filters.page >= pageCount} onClick={() => goToPage(filters.page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
