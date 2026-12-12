"use client";

import { useEffect, useState } from "react";
import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { pivotDimensions, pivotMeasures, type PivotDimension, type PivotQuery, type PivotResult } from "@/lib/operations-pivot";

const initialQuery: PivotQuery = {
  system: "all", rows: "month", columns: "status", measure: "records", from: "", to: "",
};
const sites = Object.keys(CONNECTED_SITES) as ConnectedSite[];
const dimensions = Object.entries(pivotDimensions);
const numbers = new Intl.NumberFormat("en-PH");
const months = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const panel = "rounded-xl border border-[#132337]/10 bg-white";
const label = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
const control = "h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const cell = "border-b border-slate-200 px-4 py-3 text-right text-sm tabular-nums";
const sourceStatus = {
  connected: { label: "Connected", color: "text-emerald-800 bg-emerald-50" },
  "not-connected": { label: "Not connected", color: "text-slate-600 bg-slate-100" },
  unavailable: { label: "Unavailable", color: "text-amber-900 bg-amber-50" },
  checking: { label: "Checking", color: "text-slate-600 bg-slate-100" },
};

type ResponseState = { query: PivotQuery; result: PivotResult } | { query: PivotQuery; error: string };

function dimensionLabel(value: string, dimension: PivotQuery["columns"]) {
  return dimension === "month" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ? months.format(new Date(`${value}-01T00:00:00Z`))
    : value;
}

function measureValue(value: number | null) {
  return value === null
    ? <><span aria-hidden="true">—</span><span className="sr-only">No value</span></>
    : numbers.format(value);
}

export function OlapExplorer() {
  const [draft, setDraft] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [response, setResponse] = useState<ResponseState | null>(null);
  const current = response?.query === query ? response : null;
  const result = current && "result" in current ? current.result : null;
  const error = current && "error" in current ? current.error : null;
  const knownSources = response && "result" in response ? response.result.sources : [];

  useEffect(() => {
    const controller = new AbortController();
    async function run() {
      try {
        const params = new URLSearchParams(query);
        const res = await fetch(`/api/faculty/olap?${params}`, { cache: "no-store", signal: controller.signal });
        const payload = await res.json();
        if (controller.signal.aborted) return;
        setResponse(res.ok
          ? { query, result: payload as PivotResult }
          : { query, error: typeof payload?.error === "string" ? payload.error : "The pivot could not be loaded." });
      } catch {
        if (!controller.signal.aborted) setResponse({ query, error: "The pivot could not be loaded. Try running it again." });
      }
    }
    void run();
    return () => controller.abort();
  }, [query]);

  function update<K extends keyof PivotQuery>(field: K, value: PivotQuery[K]) {
    setDraft((previous) => ({ ...previous, [field]: value }));
  }

  const includedSources = result?.sources.filter(({ system }) => query.system === "all" || system === query.system);
  const available = includedSources?.some(({ status }) => status === "connected");
  const failures = includedSources?.filter(({ status }) => status === "unavailable") ?? [];
  const hasColumnGroups = query.columns !== "none";

  return (
    <section aria-labelledby="operations-pivot-title"
      className="flex h-full min-h-0 flex-col gap-5 [@media(max-height:46rem)]:overflow-y-auto [@media(max-height:46rem)]:overscroll-contain max-md:overflow-y-auto max-md:overscroll-contain">
      <div className="shrink-0">
        <h2 id="operations-pivot-title" className="font-serif text-2xl font-semibold sm:text-3xl">Operations pivot</h2>
        <p className="mt-1 text-sm text-slate-600">
          Compare records across systems, months, categories, and statuses. Repair reports and equipment requests use their submission dates.
        </p>
      </div>

      <ul aria-label="System connections" className={`${panel} grid shrink-0 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0`}>
        {sites.map((site) => {
          const connection = knownSources.find(({ system }) => system === site);
          const status = sourceStatus[connection?.status ?? (error ? "unavailable" : "checking")];
          return (
            <li key={site} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3">
              <span className="text-sm font-semibold">{CONNECTED_SITES[site]}</span>
              <span className={`rounded-md px-2 py-1 text-xs font-semibold ${status.color}`}>{status.label}</span>
            </li>
          );
        })}
      </ul>

      <form className={`${panel} grid shrink-0 grid-cols-2 gap-3 p-4 sm:grid-cols-3 xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(0,0.9fr)_minmax(0,0.9fr)_auto] xl:items-end`}
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ ...draft });
        }}>
        <label className={`${label} col-span-2 sm:col-span-1`}>
          System
          <select className={control} value={draft.system} onChange={(event) => update("system", event.currentTarget.value as PivotQuery["system"])}>
            <option value="all">All connected systems</option>
            {sites.map((site) => (
              <option key={site} value={site} disabled={knownSources.some(({ system, status }) => system === site && status === "not-connected")}>
                {CONNECTED_SITES[site]}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Rows
          <select className={control} value={draft.rows} onChange={(event) => {
            const rows = event.currentTarget.value as PivotDimension;
            setDraft((previous) => ({ ...previous, rows, columns: rows === previous.columns ? "none" : previous.columns }));
          }}>
            {dimensions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <label className={label}>
          Columns
          <select className={control} value={draft.columns} onChange={(event) => update("columns", event.currentTarget.value as PivotQuery["columns"])}>
            <option value="none">None</option>
            {dimensions.map(([value, text]) => <option key={value} value={value} disabled={value === draft.rows}>{text}</option>)}
          </select>
        </label>
        <label className={`${label} col-span-2 sm:col-span-1`}>
          Measure
          <select className={control} value={draft.measure} onChange={(event) => update("measure", event.currentTarget.value as PivotQuery["measure"])}>
            {Object.entries(pivotMeasures).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <label className={label}>
          From
          <input className={control} type="date" value={draft.from} max={draft.to || undefined}
            onChange={(event) => update("from", event.currentTarget.value)} />
        </label>
        <label className={label}>
          To
          <input className={control} type="date" value={draft.to} min={draft.from || undefined}
            onChange={(event) => update("to", event.currentTarget.value)} />
        </label>
        <button type="submit" className="col-span-2 h-10 cursor-pointer self-end rounded-lg bg-[#132337] px-4 text-sm font-semibold whitespace-nowrap text-white hover:bg-[#24425e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186] sm:col-span-1">
          Run pivot
        </button>
      </form>

      <div className={`${panel} flex min-h-0 flex-1 flex-col overflow-hidden [@media(max-height:46rem)]:flex-none max-md:flex-none`}>
        <div className="shrink-0 border-b border-slate-200 px-4 py-3">
          <h3 id="operations-pivot-results" className="font-serif text-xl font-semibold">Pivot results</h3>
          {result && available && (
            <p className="mt-1 text-sm text-slate-600" aria-live="polite">
              {numbers.format(result.records)} {result.records === 1 ? "record" : "records"} from {query.system === "all" ? "connected systems" : CONNECTED_SITES[query.system]}
              {query.measure === "participantTarget" && ` · ${numbers.format(result.measuredRecords)} with a participant target`}
            </p>
          )}
        </div>
        {!current && <div role="status" className="space-y-3 p-4 text-sm text-slate-600">
          <p>Loading pivot results…</p>
          <div aria-hidden="true" className="h-4 w-4/5 rounded bg-slate-100 motion-safe:animate-pulse" />
          <div aria-hidden="true" className="h-4 w-2/3 rounded bg-slate-100 motion-safe:animate-pulse" />
        </div>}
        {error && <p role="alert" className="p-4 text-sm text-slate-700">{error}</p>}
        {result && !available && <p role="status" className="p-4 text-sm text-slate-700">
          {failures.length ? "The selected data source could not be reached. Try running the pivot again." : "No selected systems are connected."}
        </p>}
        {result && available && failures.length > 0 && <p role="status" className="shrink-0 border-b border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Data unavailable from {failures.map(({ system }) => CONNECTED_SITES[system]).join(", ")}.
        </p>}
        {result && available && (result.rows.length === 0 ? (
          <p role="status" className="p-4 text-sm text-slate-700">No records match the selected system and date range.</p>
        ) : (
          <div role="region" aria-labelledby="operations-pivot-results" tabIndex={0}
            className="min-h-0 flex-1 overflow-auto overscroll-contain [scrollbar-color:#8d9eaf_#f4f6f9] [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] [@media(max-height:46rem)]:flex-none max-md:flex-none">
            <table className="w-full border-separate border-spacing-0">
              <caption className="sr-only">{pivotMeasures[query.measure]} by {pivotDimensions[query.rows]}{query.columns !== "none" && ` and ${pivotDimensions[query.columns]}`}</caption>
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="border-b border-slate-200 px-4 py-3 text-left text-sm">{pivotDimensions[query.rows]}</th>
                  {result.columns.map((column) => <th key={column} scope="col" className={cell}>{hasColumnGroups ? dimensionLabel(column, query.columns) : pivotMeasures[query.measure]}</th>)}
                  {hasColumnGroups && <th scope="col" className={cell}>Total</th>}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className="border-b border-slate-200 px-4 py-3 text-left text-sm font-medium">{dimensionLabel(row.label, query.rows)}</th>
                    {row.values.map((value, index) => <td key={result.columns[index]} className={cell}>{measureValue(value)}</td>)}
                    {hasColumnGroups && <td className={`${cell} font-semibold`}>{measureValue(row.total)}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-slate-50 font-semibold">
                <tr>
                  <th scope="row" className="px-4 py-3 text-left text-sm">Total</th>
                  {result.columnTotals.map((value, index) => <td key={result.columns[index]} className={cell}>{measureValue(value)}</td>)}
                  {hasColumnGroups && <td className={cell}>{measureValue(result.total)}</td>}
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
}
