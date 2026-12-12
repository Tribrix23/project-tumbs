"use client";

import { useEffect, useState } from "react";
import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import type { EtlCheck, EtlSourceCheck } from "@/lib/operations-data";

const systems = Object.keys(CONNECTED_SITES) as ConnectedSite[];
const number = new Intl.NumberFormat("en-PH");
const time = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Manila" });
const panel = "rounded-xl border border-[#132337]/10 bg-white";
const cell = "border-b border-slate-200 px-4 py-3 text-left align-top text-sm sm:px-5";
const stateStyle = {
  connected: { label: "Connected", color: "bg-emerald-50 text-emerald-800" },
  "not-connected": { label: "Not connected", color: "bg-slate-100 text-slate-700" },
  unavailable: { label: "Unavailable", color: "bg-amber-50 text-amber-900" },
};

type Result = { run: number; check: EtlCheck } | { run: number; error: string };

function duration(ms: number) {
  return ms >= 1_000 ? `${number.format(Math.round(ms / 100) / 10)} s` : `${number.format(ms)} ms`;
}

function QualityResult({ source }: { source?: EtlSourceCheck }) {
  const quality = source?.quality;
  if (!quality) {
    if (source?.failure === "timeout") return "Source read timed out.";
    if (source?.failure === "read") return "Source read could not be completed.";
    return "—";
  }
  return (
    <div>
      <p className={quality.affected ? "font-semibold text-amber-900" : "text-emerald-800"}>
        {quality.affected ? `${number.format(quality.affected)} ${quality.affected === 1 ? "record" : "records"} flagged` : "No issues found"}
      </p>
      {quality.affected > 0 && <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
        {quality.invalidDates > 0 && <li>Missing or invalid dates · {number.format(quality.invalidDates)}</li>}
        {quality.missingTitles > 0 && <li>Missing titles · {number.format(quality.missingTitles)}</li>}
        {quality.duplicateIds > 0 && <li>Repeated identifiers · {number.format(quality.duplicateIds)}</li>}
      </ul>}
    </div>
  );
}

export function EtlMonitoring() {
  const [run, setRun] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const current = result?.run === run ? result : null;
  const check = current && "check" in current ? current.check : null;
  const error = current && "error" in current ? current.error : null;
  const connected = check?.sources.filter(({ status }) => status === "connected") ?? [];
  const records = connected.reduce((sum, source) => sum + (source.records ?? 0), 0);
  const flagged = connected.reduce((sum, source) => sum + (source.quality?.affected ?? 0), 0);

  useEffect(() => {
    const controller = new AbortController();
    async function runCheck() {
      try {
        const response = await fetch("/api/faculty/etl-monitoring", { cache: "no-store", signal: controller.signal });
        const payload = await response.json();
        if (controller.signal.aborted) return;
        setResult(response.ok
          ? { run, check: payload as EtlCheck }
          : { run, error: typeof payload?.error === "string" ? payload.error : "The ETL check could not be completed." });
      } catch {
        if (!controller.signal.aborted) setResult({ run, error: "The ETL check could not be completed. Try running it again." });
      }
    }
    void runCheck();
    return () => controller.abort();
  }, [run]);

  return (
    <section aria-labelledby="etl-monitoring-content" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="etl-monitoring-content" className="font-serif text-2xl font-semibold sm:text-3xl">Live source checks</h2>
          <p className="mt-1 text-sm text-slate-600">Check source access and record quality for Data Warehouse and OLAP.</p>
        </div>
        <button type="button" disabled={!current}
          onClick={() => setRun((previous) => previous + 1)}
          className="min-h-10 cursor-pointer rounded-lg bg-[#132337] px-4 text-sm font-semibold text-white hover:bg-[#24425e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186] disabled:cursor-default disabled:opacity-60">
          Run check
        </button>
      </div>

      <dl aria-busy={!current} className={`${panel} grid grid-cols-3 divide-x divide-slate-200`}>
        {[
          ["Sources reached", check ? `${number.format(connected.length)} of ${number.format(systems.length)}` : null],
          ["Records checked", connected.length ? number.format(records) : null],
          ["Records flagged", connected.length ? number.format(flagged) : null],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 px-3 py-3 sm:px-5">
            <dt className="min-h-8 text-xs font-medium text-slate-600 sm:min-h-0 sm:text-sm">{label}</dt>
            <dd className="mt-1 flex h-7 items-center text-lg font-semibold tabular-nums sm:text-xl">
              {!current ? <span aria-hidden="true" className="h-4 w-10 rounded bg-slate-200 motion-safe:animate-pulse" /> : value ?? "—"}
            </dd>
          </div>
        ))}
      </dl>

      <div className={`${panel} overflow-hidden`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5">
          <div>
            <h3 id="etl-source-results" className="font-serif text-xl font-semibold">Source results</h3>
            <p className="mt-0.5 text-sm text-slate-600">Checks cover dates, record titles, and duplicate identifiers.</p>
          </div>
          <p role="status" className="text-sm text-slate-600">
            {check ? <>{time.format(new Date(check.checkedAt))} PHT <span aria-hidden="true">·</span> {duration(check.durationMs)} total</>
              : !current ? "Checking sources…" : "Check incomplete"}
          </p>
        </div>
        {error && <p role="alert" className="border-b border-slate-200 px-4 py-3 text-sm text-amber-900">{error}</p>}
        <div role="region" aria-labelledby="etl-source-results" tabIndex={0}
          className="overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]">
          <table className="w-full min-w-[40rem] border-separate border-spacing-0">
            <caption className="sr-only">Latest operational source check</caption>
            <thead className="bg-slate-50 text-slate-700">
              <tr>
                {["System", "Connection", "Records", "Read time", "Data quality"].map((heading) => (
                  <th key={heading} scope="col" className={cell}>{heading}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {systems.map((system) => {
                const source = check?.sources.find((entry) => entry.system === system);
                const status = source ? stateStyle[source.status] : null;
                return (
                  <tr key={system} className="last:[&>*]:border-b-0">
                    <th scope="row" className={`${cell} font-semibold`}>{CONNECTED_SITES[system]}</th>
                    <td className={cell}>
                      {status ? <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${status.color}`}>{status.label}</span>
                        : !current ? "Checking" : "—"}
                    </td>
                    <td className={`${cell} tabular-nums`}>{source?.records == null ? "—" : number.format(source.records)}</td>
                    <td className={`${cell} whitespace-nowrap tabular-nums`}>{source?.durationMs == null ? "—" : duration(source.durationMs)}</td>
                    <td className={cell}><QualityResult source={source} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-sm text-slate-600">These on-demand checks read from connected systems and leave source data unchanged.</p>
    </section>
  );
}
