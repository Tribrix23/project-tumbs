"use client";

import { useEffect, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { VinViewResult } from "@/assistant/components/VinViewResult";
import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { childDimension, parentDimension, parsePivotPath, pivotDimensions, pivotMeasures, pivotMeasureHelp, visiblePivotMeasures, isPercentageMeasure, formatPivotValue, type PivotDimension, type PivotQuery, type PivotResult } from "@/lib/operations-pivot";

const initialQuery: PivotQuery = {
  system: "all", rows: "month", columns: "status", measure: "records", from: "", to: "",
  category: "", status: "", path: "",
};
const sites = Object.keys(CONNECTED_SITES) as ConnectedSite[];
const dimensions = Object.entries(pivotDimensions);
const numbers = new Intl.NumberFormat("en-PH");
const months = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const panel = "rounded-xl border border-[#132337]/10 bg-white";
const label = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
const control = "h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const cell = "min-w-[7.5rem] border-b border-slate-200 px-4 py-3 text-right text-sm whitespace-nowrap tabular-nums";
const sourceStatus = {
  connected: { label: "Connected", color: "text-emerald-800 bg-emerald-50" },
  "not-connected": { label: "Not connected", color: "text-slate-600 bg-slate-100" },
  unavailable: { label: "Unavailable", color: "text-amber-900 bg-amber-50" },
  checking: { label: "Checking", color: "text-slate-600 bg-slate-100" },
};

type ResponseState = { query: PivotQuery; result: PivotResult } | { query: PivotQuery; error: string };

function dimensionLabel(value: string, dimension: PivotQuery["columns"]) {
  if (dimension === "quarter" && /^\d{4}-Q[1-4]$/.test(value)) return `${value.slice(5)} ${value.slice(0, 4)}`;
  if (dimension === "day" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  }
  return dimension === "month" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ? months.format(new Date(`${value}-01T00:00:00Z`))
    : value;
}

function measureValue(value: number | null, measure: PivotQuery["measure"]) {
  return value === null
    ? <><span aria-hidden="true">—</span><span className="sr-only">No value</span></>
    : formatPivotValue(value, measure);
}

export function OlapExplorer() {
  const [draftState, setDraft] = useState(initialQuery);
  const draft = visiblePivotMeasures(draftState.system).includes(draftState.measure) ? draftState : { ...draftState, measure: "records" as const };
  const [query, setQuery] = useState(initialQuery);
  const [response, setResponse] = useState<ResponseState | null>(null);
  const current = response?.query === query ? response : null;
  const result = current && "result" in current ? current.result : null;
  const error = current && "error" in current ? current.error : null;
  const knownSources = response && "result" in response ? response.result.sources : [];
  const knownFilters = response && "result" in response ? response.result.filters : null;
  const filterOptions = draft.system === "all" ? knownFilters : knownFilters?.bySystem[draft.system];
  const path = parsePivotPath(query.path) ?? [];
  const firstDrillLabel = result?.rows.find((row) => row.label !== "No date")?.label;
  const pending = Object.keys(draft).some((key) => draft[key as keyof PivotQuery] !== query[key as keyof PivotQuery]);
  useVinView("OLAP Explorer", query, { loaded: !!result, pendingChanges: pending });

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

  function navigate(rows: PivotDimension, nextPath: typeof path) {
    const next = { ...query, rows, columns: query.columns === rows ? "none" as const : query.columns, path: JSON.stringify(nextPath) };
    setDraft(next);
    setQuery(next);
  }

  function rollUp(index = path.length - 1) {
    const rows = path[index]?.dimension ?? parentDimension(query.rows);
    if (rows) navigate(rows, path.slice(0, Math.max(0, index)));
  }

  const includedSources = result?.sources.filter(({ system }) => query.system === "all" || system === query.system);
  const available = includedSources?.some(({ status }) => status === "connected");
  const failures = includedSources?.filter(({ status }) => status === "unavailable") ?? [];
  const hasColumnGroups = query.columns !== "none";
  const largestRow = result?.rows.reduce<(typeof result.rows)[number] | undefined>((largest, row) => row.total !== null && (!largest || row.total > (largest.total ?? -1)) ? row : largest, undefined);
  const largestColumn = result?.columns.reduce<{ label: string; total: number } | undefined>((largest, value, index) => {
    const total = result.columnTotals[index];
    return total !== null && (!largest || total > largest.total) ? { label: dimensionLabel(value, query.columns), total } : largest;
  }, undefined);

  return (
    <section aria-labelledby="operations-pivot-title"
      className="flex flex-col gap-5 pb-6">
      <VinViewResult loading={!current} error={error} count={available ? result?.records : null} />
      <div className="shrink-0">
        <h2 id="operations-pivot-title" className="font-serif text-2xl font-semibold sm:text-3xl">Operations pivot</h2>
        <p className="mt-1 text-sm text-slate-600">
          Compare repair reports, equipment requests and club events using counts or percentage shares. Filter the records, choose dimensions, then run the pivot. Repairs and equipment requests use submission dates.
        </p>
        {knownSources.some((source) => source.importedAt) && <p className="mt-1 text-xs text-slate-500">Using the latest imported warehouse snapshots. Run an ETL import to refresh the data.</p>}
      </div>

      <ul data-vin-tour="olap-sources" aria-label="System connections" className={`${panel} grid shrink-0 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0`}>
        {sites.map((site) => {
          const connection = knownSources.find(({ system }) => system === site);
          const status = sourceStatus[connection?.status ?? (error ? "unavailable" : "checking")];
          return (
            <li key={site} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-3">
              <span className="text-sm font-semibold">{CONNECTED_SITES[site]}</span>
              <span title={connection?.importedAt ? `Imported ${new Date(connection.importedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })} PHT` : undefined}
                className={`rounded-md px-2 py-1 text-xs font-semibold ${status.color}`}>{connection?.importedAt ? "Imported" : status.label}</span>
            </li>
          );
        })}
      </ul>

      <form className={`${panel} grid shrink-0 grid-cols-2 gap-3 p-4 sm:grid-cols-3 xl:grid-cols-4 xl:items-end`}
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ ...draft });
        }}>
        <label data-vin-tour="olap-system" className={`${label} col-span-2 sm:col-span-1`}>
          System
          <select data-vin-control="system" className={control} value={draft.system} onChange={(event) => {
            const system = event.currentTarget.value as PivotQuery["system"];
            setDraft((previous) => ({ ...previous, system, measure: visiblePivotMeasures(system).includes(previous.measure) ? previous.measure : "records", category: "", status: "", path: "" }));
          }}>
            <option value="all">All connected systems</option>
            {sites.map((site) => (
              <option key={site} value={site} disabled={knownSources.some(({ system, status }) => system === site && status === "not-connected")}>
                {CONNECTED_SITES[site]}
              </option>
            ))}
          </select>
        </label>
        <label data-vin-tour="olap-category" className={label}>
          Category
          <select data-vin-control="category" className={control} value={draft.category} onChange={(event) => update("category", event.currentTarget.value)}>
            <option value="">All categories</option>
            {draft.category && !filterOptions?.categories.includes(draft.category) && <option value={draft.category}>{draft.category}</option>}
            {filterOptions?.categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
        </label>
        <label data-vin-tour="olap-status" className={label}>
          Status
          <select data-vin-control="status" className={control} value={draft.status} onChange={(event) => update("status", event.currentTarget.value)}>
            <option value="">All statuses</option>
            {draft.status && !filterOptions?.statuses.includes(draft.status) && <option value={draft.status}>{draft.status}</option>}
            {filterOptions?.statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label data-vin-tour="olap-measure" className={`${label} col-span-2 sm:col-span-1`}>
          Measure
          <select data-vin-control="measure" aria-describedby="olap-measure-help" className={control} value={draft.measure} onChange={(event) => update("measure", event.currentTarget.value as PivotQuery["measure"])}>
            <optgroup label="For every system">
              {visiblePivotMeasures("all").map((value) => <option key={value} value={value}>{pivotMeasures[value]}</option>)}
            </optgroup>
            {draft.system === "clubs" && <optgroup label="Club events only"><option value="participantTarget">{pivotMeasures.participantTarget}</option></optgroup>}
          </select>
        </label>
        <label data-vin-tour="olap-rows" className={label}>
          Rows
          <select data-vin-control="rows" className={control} value={draft.rows} onChange={(event) => {
            const rows = event.currentTarget.value as PivotDimension;
            setDraft((previous) => ({ ...previous, rows, columns: rows === previous.columns ? "none" : previous.columns, path: "" }));
          }}>
            {dimensions.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <label data-vin-tour="olap-columns" className={label}>
          Columns
          <select data-vin-control="columns" className={control} value={draft.columns} onChange={(event) => update("columns", event.currentTarget.value as PivotQuery["columns"])}>
            <option value="none">None</option>
            {dimensions.map(([value, text]) => <option key={value} value={value} disabled={value === draft.rows}>{text}</option>)}
          </select>
        </label>
        <label data-vin-tour="olap-dates" className={label}>
          From
          <input data-vin-control="from" className={control} type="date" value={draft.from} max={draft.to || undefined}
            onChange={(event) => update("from", event.currentTarget.value)} />
        </label>
        <label data-vin-tour="olap-dates" className={label}>
          To
          <input data-vin-control="to" className={control} type="date" value={draft.to} min={draft.from || undefined}
            onChange={(event) => update("to", event.currentTarget.value)} />
        </label>
        <p id="olap-measure-help" className="col-span-full text-xs leading-relaxed text-slate-600">{pivotMeasureHelp[draft.measure]}</p>
        <div data-vin-tour="olap-run" className="col-span-full flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <button data-vin-control="swap" type="button" className={`${control} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`} disabled={draft.columns === "none"}
            onClick={() => setDraft((previous) => previous.columns === "none" ? previous : { ...previous, rows: previous.columns, columns: previous.rows })}>
            Swap rows and columns
          </button>
          <button type="button" className={`${control} cursor-pointer`} onClick={() => { setDraft({ ...initialQuery }); setQuery({ ...initialQuery }); }}>
            Reset
          </button>
          <p className="flex-1 text-xs text-slate-600" role="status">{pending ? "Unapplied changes. Run pivot to update results." : "Filters apply together. Click a row to drill into its hierarchy."}</p>
          <button data-vin-control="apply" type="submit" className="h-10 cursor-pointer rounded-lg bg-[#132337] px-4 text-sm font-semibold whitespace-nowrap text-white hover:bg-[#24425e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]">
            Run pivot
          </button>
        </div>
      </form>

      <div data-vin-tour="olap-results" className={`${panel} flex min-h-[42rem] shrink-0 flex-col overflow-hidden`}>
        <div className="shrink-0 border-b border-slate-200 px-4 py-3">
          <h3 id="operations-pivot-results" className="font-serif text-xl font-semibold">Pivot results</h3>
          <p className="mt-1 text-sm font-medium text-[#132337]">{pivotMeasures[query.measure]} · {pivotDimensions[query.rows]}{hasColumnGroups ? ` by ${pivotDimensions[query.columns as PivotDimension]}` : ""}</p>
          {result && available && (
            <p className="mt-1 text-sm text-slate-600" aria-live="polite">
              {numbers.format(result.records)} {result.records === 1 ? "record" : "records"} from {query.system === "all" ? "connected systems" : CONNECTED_SITES[query.system]}
              {query.measure === "participantTarget" && ` · ${numbers.format(result.measuredRecords)} with a participant target`}
            </p>
          )}
          <p className="mt-2 text-xs leading-relaxed text-slate-600">{pivotMeasureHelp[query.measure]}{isPercentageMeasure(query.measure) && " Displayed shares are rounded to one decimal place."}</p>
        </div>
        <div data-vin-tour="olap-hierarchy" className="flex shrink-0 flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/50 px-4 py-3">
          <button type="button" className={`${control} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}
            data-vin-control="rollup" disabled={pending || !result || (!path.length && !parentDimension(query.rows))} onClick={() => rollUp()}>
            ↑ Roll up
          </button>
          {path.length > 0 ? (
            <nav aria-label="Drill-down hierarchy" className="flex flex-wrap items-center gap-2 text-sm">
              <button type="button" disabled={pending || !result} className="rounded underline underline-offset-4 disabled:opacity-50" onClick={() => rollUp(0)}>All records</button>
              {path.map((scope, index) => <span key={`${scope.dimension}-${scope.value}`} className="flex items-center gap-2">
                <span aria-hidden="true">/</span>
                {index === path.length - 1 ? <span aria-current="location">{dimensionLabel(scope.value, scope.dimension)}</span> :
                  <button type="button" disabled={pending || !result} className="rounded underline underline-offset-4 disabled:opacity-50" onClick={() => rollUp(index + 1)}>{dimensionLabel(scope.value, scope.dimension)}</button>}
              </span>)}
            </nav>
          ) : <span className="text-xs text-slate-600">All records matching the filters</span>}
          <span className="text-xs text-slate-600">
            {childDimension(query.rows) ? `${pivotDimensions[query.rows]} → ${pivotDimensions[childDimension(query.rows)!]}` : `${pivotDimensions[query.rows]} is the most detailed level`}
          </span>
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
          <p role="status" className="p-4 text-sm text-slate-700">No records match the selected filters and hierarchy. Adjust the filters or roll up to a broader view.</p>
        ) : (
          <div data-vin-scroll="records" role="region" aria-labelledby="operations-pivot-results" tabIndex={0}
            className="h-[32rem] shrink-0 overflow-auto overscroll-auto bg-white [scrollbar-color:#8d9eaf_#f4f6f9] [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] sm:h-[36rem]">
            <table className="w-full border-separate border-spacing-0">
              <caption className="sr-only">{pivotMeasures[query.measure]} by {pivotDimensions[query.rows]}{query.columns !== "none" && ` and ${pivotDimensions[query.columns]}`}</caption>
              <thead className="sticky top-0 z-20 bg-slate-50 text-slate-700">
                <tr>
                  <th scope="col" className="sticky left-0 z-30 min-w-40 border-b border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm">{pivotDimensions[query.rows]}</th>
                  {result.columns.map((column) => <th key={column} scope="col" className={cell}>{hasColumnGroups ? dimensionLabel(column, query.columns) : pivotMeasures[query.measure]}</th>)}
                  {hasColumnGroups && <th scope="col" className={cell}>Total</th>}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((row) => (
                  <tr key={row.label} className="group even:bg-slate-50/60 hover:bg-slate-100/70">
                    <th scope="row" className="sticky left-0 z-10 min-w-40 border-b border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium group-even:bg-slate-50 group-hover:bg-slate-100">
                      {childDimension(query.rows) && !(row.label === "No date" && ["year", "quarter", "month"].includes(query.rows)) ? (
                        <button data-vin-control={row.label === firstDrillLabel ? "drill" : undefined} type="button" disabled={pending} className="inline-flex cursor-pointer items-center gap-2 rounded text-left underline decoration-slate-300 underline-offset-4 hover:text-[#376186] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label={`Drill down into ${dimensionLabel(row.label, query.rows)} by ${pivotDimensions[childDimension(query.rows)!]}`}
                          onClick={() => navigate(childDimension(query.rows)!, [...path.filter(({ dimension }) => dimension !== query.rows), { dimension: query.rows, value: row.label }])}>
                          <span aria-hidden="true">+</span>{dimensionLabel(row.label, query.rows)}
                        </button>
                      ) : dimensionLabel(row.label, query.rows)}
                    </th>
                    {row.values.map((value, index) => <td key={result.columns[index]} className={cell}>{measureValue(value, query.measure)}</td>)}
                    {hasColumnGroups && <td className={`${cell} font-semibold`}>{measureValue(row.total, query.measure)}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot className="sticky bottom-0 z-20 bg-slate-50 font-semibold">
                <tr>
                  <th scope="row" className="sticky left-0 z-30 bg-slate-50 px-4 py-3 text-left text-sm">{isPercentageMeasure(query.measure) ? "Overall share" : "Total"}</th>
                  {result.columnTotals.map((value, index) => <td key={result.columns[index]} className={cell}>{measureValue(value, query.measure)}</td>)}
                  {hasColumnGroups && <td className={cell}>{measureValue(result.total, query.measure)}</td>}
                </tr>
              </tfoot>
            </table>
          </div>
        ))}
      </div>
      {result && <output hidden data-vin-olap-result={JSON.stringify({ query, records: result.records, total: result.total, availableStatuses: query.columns === "status" ? result.columns : undefined,
        largestRow: query.measure !== "percentageRow" && largestRow && largestRow.total !== null ? { label: dimensionLabel(largestRow.label, query.rows), total: largestRow.total } : undefined,
        largestColumn: query.measure !== "percentageColumn" && hasColumnGroups ? largestColumn : undefined })} />}
    </section>
  );
}
