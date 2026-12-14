"use client";

import { useEffect, useRef, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { AUDIT_ACTIVITY_LIMIT, AUDIT_MODULES } from "@/lib/audit-activity";
import { CONNECTED_SITES } from "@/lib/connected-site-admins";
import { REPORTS, type ReportKind, type ReportPreview } from "@/lib/operations-reports";

type ReportQuery = { kind: ReportKind; scope: string; from: string; to: string };
type Result = { query: ReportQuery; data: ReportPreview } | { query: ReportQuery; error: string };

const initialQuery: ReportQuery = { kind: "records", scope: "all", from: "", to: "" };
const number = new Intl.NumberFormat("en-PH");
const panel = "min-w-0 rounded-xl border border-[#132337]/10 bg-white";
const label = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
const control = "h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const action = "min-h-10 cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186] disabled:cursor-default disabled:opacity-50";
const cell = "border-b border-slate-200 px-4 py-3 text-left align-top text-sm";
const coverage = { available: "Available", partial: "Partial history", "not-connected": "Not connected", unavailable: "Unavailable" };

function reportUrl(query: ReportQuery, format: "preview" | "csv") {
  return `/api/faculty/reports?${new URLSearchParams({ ...query, format })}`;
}

export function ReportsAndExports() {
  const [draft, setDraft] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [result, setResult] = useState<Result | null>(null);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const downloadRequest = useRef<AbortController | null>(null);
  const current = result?.query === query ? result : null;
  const report = current && "data" in current ? current.data : null;
  const error = current && "error" in current ? current.error : null;
  const active = REPORTS[query.kind];
  const scopeOptions = draft.kind === "audit" ? AUDIT_MODULES.map((module) => [module, module]) : Object.entries(CONNECTED_SITES);
  const hasSource = report?.sources.some(({ status }) => status === "available" || status === "partial");
  useVinView("Reports and Exports", query, { loaded: !!report, pendingChanges: JSON.stringify(draft) !== JSON.stringify(query) });

  useEffect(() => {
    const controller = new AbortController();
    async function preview() {
      try {
        const response = await fetch(reportUrl(query, "preview"), { cache: "no-store", signal: controller.signal });
        const payload = await response.json();
        if (controller.signal.aborted) return;
        setResult(response.ok
          ? { query, data: payload as ReportPreview }
          : { query, error: typeof payload?.error === "string" ? payload.error : "The report preview could not be loaded." });
      } catch {
        if (!controller.signal.aborted) setResult({ query, error: "The report preview could not be loaded. Try again." });
      }
    }
    void preview();
    return () => controller.abort();
  }, [query]);

  useEffect(() => () => downloadRequest.current?.abort(), []);

  async function download() {
    if (!report?.totalRows || downloadRequest.current) return;
    const controller = new AbortController();
    downloadRequest.current = controller;
    setExporting(true);
    setNotice(null);
    try {
      const response = await fetch(reportUrl(query, "csv"), { cache: "no-store", signal: controller.signal });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(typeof body?.error === "string" ? body.error : "The CSV could not be downloaded.");
      }
      const file = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = /filename="(jdjs-[a-z0-9-]+\.csv)"/i.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? `jdjs-${query.kind}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      const rows = Number(response.headers.get("x-report-rows") ?? report.totalRows);
      const partial = response.headers.get("x-report-partial") === "1";
      setNotice({ error: false, text: `CSV prepared with ${number.format(rows)} ${rows === 1 ? "row" : "rows"}${partial ? " from the sources that responded" : ""}.` });
    } catch (error) {
      if (!controller.signal.aborted) {
        setNotice({ error: true, text: error instanceof Error ? error.message : "The CSV could not be downloaded." });
      }
    } finally {
      if (downloadRequest.current === controller) {
        downloadRequest.current = null;
        setExporting(false);
      }
    }
  }

  return (
    <section aria-labelledby="reports-title"
      className="flex h-full min-h-0 flex-col gap-5 max-md:overflow-y-auto max-md:overscroll-contain [@media(max-height:46rem)]:overflow-y-auto [@media(max-height:46rem)]:overscroll-contain">
      <div className="shrink-0">
        <h2 id="reports-title" className="font-serif text-2xl font-semibold sm:text-3xl">Build a report</h2>
        <p className="mt-1 text-sm text-slate-600">Preview live records and download the results as a CSV.</p>
      </div>

      <form data-vin-tour="report-controls" className={`${panel} grid shrink-0 grid-cols-2 gap-3 p-4 lg:grid-cols-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,0.75fr)_auto] xl:items-end`}
        onSubmit={(event) => {
          event.preventDefault();
          downloadRequest.current?.abort();
          downloadRequest.current = null;
          setExporting(false);
          setNotice(null);
          setQuery({ ...draft });
        }}>
        <label className={`${label} col-span-2 sm:col-span-1`}>
          Report type
          <select className={control} value={draft.kind} onChange={(event) => {
            const kind = event.currentTarget.value as ReportKind;
            setDraft((previous) => ({ ...previous, kind, scope: kind === "audit" || previous.kind === "audit" ? "all" : previous.scope }));
          }}>
            {Object.entries(REPORTS).map(([id, report]) => <option key={id} value={id}>{report.label}</option>)}
          </select>
        </label>
        <label className={`${label} col-span-2 sm:col-span-1`}>
          {draft.kind === "audit" ? "Module" : "System"}
          <select className={control} value={draft.scope} onChange={(event) => {
            const scope = event.currentTarget.value;
            setDraft((previous) => ({ ...previous, scope }));
          }}>
            <option value="all">{draft.kind === "audit" ? "All modules" : "All connected systems"}</option>
            {scopeOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className={label}>
          From
          <input className={control} type="date" value={draft.from} max={draft.to || undefined} onChange={(event) => {
            const from = event.currentTarget.value;
            setDraft((previous) => ({ ...previous, from }));
          }} />
        </label>
        <label className={label}>
          To
          <input className={control} type="date" value={draft.to} min={draft.from || undefined} onChange={(event) => {
            const to = event.currentTarget.value;
            setDraft((previous) => ({ ...previous, to }));
          }} />
        </label>
        <button type="submit" className={`${action} col-span-2 justify-self-start border-[#132337] bg-[#132337] text-white hover:bg-[#24425e] lg:col-span-4 xl:col-span-1`}>
          Preview report
        </button>
        {draft.kind === "audit" && <p className="col-span-full text-xs text-slate-600">
          Audit dates use Philippine Time. Reports cover up to {AUDIT_ACTIVITY_LIMIT} recent entries per activity type.
        </p>}
      </form>

      <div data-vin-tour="report-preview" className={`${panel} flex min-h-0 flex-1 flex-col overflow-hidden max-md:flex-none [@media(max-height:46rem)]:flex-none`}>
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <h3 id="report-preview" className="font-serif text-xl font-semibold">{active.label}</h3>
            <p className="mt-0.5 text-sm text-slate-600">{active.description}</p>
          </div>
          <button type="button" disabled={!report?.totalRows || exporting} onClick={() => void download()}
            className={`${action} border-slate-300 bg-white text-[#132337] hover:bg-slate-100`}>
            {exporting ? "Preparing CSV…" : "Download CSV"}
          </button>
        </div>
        {report && <ul aria-label="Report source coverage" className="flex shrink-0 flex-wrap gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
          {report.sources.map(({ label, status }) => (
            <li key={label} className={`rounded-md px-2 py-1 text-xs ${status === "available" ? "bg-emerald-50 text-emerald-900"
              : status === "not-connected" ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-900"}`}>
              {label} · {coverage[status]}
            </li>
          ))}
        </ul>}
        {!current && <div role="status" className="space-y-3 px-4 py-5 text-sm text-slate-600">
          <p>Loading report preview…</p>
          <div aria-hidden="true" className="h-3 w-4/5 rounded bg-slate-100 motion-safe:animate-pulse" />
          <div aria-hidden="true" className="h-3 w-2/3 rounded bg-slate-100 motion-safe:animate-pulse" />
        </div>}
        {error && <p role="alert" className="px-4 py-5 text-sm text-slate-700">{error}</p>}
        {report && report.totalRows === 0 && <p role="status" className="px-4 py-5 text-sm text-slate-700">
          {hasSource ? "No records match the selected filters." : "No selected sources are available for this report."}
        </p>}
        {report && report.rows.length > 0 && (
          <div role="region" aria-labelledby="report-preview" tabIndex={0}
            className="min-h-0 flex-1 overflow-auto overscroll-contain [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] max-md:max-h-96 [@media(max-height:46rem)]:max-h-72">
            <table className="w-full min-w-[44rem] border-separate border-spacing-0">
              <caption className="sr-only">Report preview</caption>
              <thead className="sticky top-0 z-10 bg-slate-50 text-slate-700">
                <tr>{active.columns.map((column) => <th key={column} scope="col" className={cell}>{column}</th>)}</tr>
              </thead>
              <tbody>
                {report.rows.map((row, index) => <tr key={index}>
                  {row.map((value, column) => <td key={active.columns[column]} className={`${cell} wrap-anywhere`}>
                    {typeof value === "number" ? number.format(value) : value || "—"}
                  </td>)}
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
        {(Boolean(report?.totalRows) || notice) && <footer className="flex shrink-0 flex-wrap justify-between gap-2 border-t border-slate-200 px-4 py-3 text-sm text-slate-600 sm:px-5">
          {report && report.totalRows > 0 && <p>
            Showing {number.format(report.rows.length)} of {number.format(report.totalRows)} rows. CSV includes all matching rows at download time.
          </p>}
          {notice && <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-rose-800" : "text-emerald-800"}>{notice.text}</p>}
        </footer>}
      </div>
    </section>
  );
}
