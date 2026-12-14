"use client";

import { useEffect, useRef, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { etlStatuses, isActiveRun, schedulerHealthy, type EtlFreshness, type EtlFreshnessCheck, type EtlOverview, type EtlRun } from "@/lib/etl";
import type { EtlSourceCheck } from "@/lib/operations-data";

const systems = Object.keys(CONNECTED_SITES) as ConnectedSite[];
const number = new Intl.NumberFormat("en-PH");
const time = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Manila" });
const panel = "rounded-xl border border-[#132337]/10 bg-white";
const cell = "border-b border-slate-200 px-4 py-3 text-left align-top text-sm";
const controlBase = "min-h-10 rounded-lg border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const control = `${controlBase} border-slate-300 bg-white`;
const buttonBase = `${controlBase} cursor-pointer font-semibold disabled:cursor-not-allowed disabled:opacity-50`;
const button = `${buttonBase} border-slate-300 bg-white hover:bg-slate-50`;
const stateStyle = {
  connected: { label: "Connected", color: "bg-emerald-50 text-emerald-800" },
  "not-connected": { label: "Not connected", color: "bg-slate-100 text-slate-700" },
  unavailable: { label: "Unavailable", color: "bg-amber-50 text-amber-900" },
};
const date = (value: string | null | undefined) => value ? `${time.format(new Date(value))} PHT` : "—";
const duration = (ms: number) => ms >= 1000 ? `${number.format(Math.round(ms / 100) / 10)} s` : `${number.format(ms)} ms`;

function QualityResult({ source }: { source?: EtlSourceCheck }) {
  const quality = source?.quality;
  if (!quality) return source?.failure === "timeout" ? "Source read timed out." : source?.failure === "read" ? "Source read failed." : "—";
  return <div>
    <p className={quality.affected ? "font-semibold text-amber-900" : "text-emerald-800"}>
      {quality.affected ? `${number.format(quality.affected)} records flagged` : "No issues found"}
    </p>
    {quality.affected > 0 && <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
      {quality.invalidDates > 0 && <li>Missing or invalid dates · {number.format(quality.invalidDates)}</li>}
      {quality.missingTitles > 0 && <li>Missing titles · {number.format(quality.missingTitles)}</li>}
      {quality.duplicateIds > 0 && <li>Repeated identifiers · {number.format(quality.duplicateIds)}</li>}
      {!!quality.missingIds && <li>Missing identifiers · {number.format(quality.missingIds)}</li>}
    </ul>}
  </div>;
}

function RunBadge({ run }: { run: EtlRun }) {
  const color = run.status === "completed" ? "bg-emerald-50 text-emerald-800"
    : run.status === "failed" ? "bg-red-50 text-red-800" : run.status === "partial" ? "bg-amber-50 text-amber-900" : "bg-blue-50 text-blue-800";
  return <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${color}`}>{etlStatuses[run.status]}</span>;
}

function FreshnessBadge({ status }: { status: EtlFreshness["status"] }) {
  const labels = { current: "Up to date", changes: "Import needed", "not-imported": "Not imported", unavailable: "Could not verify" };
  const color = status === "current" ? "bg-emerald-50 text-emerald-800"
    : status === "unavailable" ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-900";
  return <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${color}`}>{labels[status]}</span>;
}

function RunDetailsDialog({ run, onClose }: { run: EtlRun; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return <dialog ref={dialog} aria-labelledby="etl-run-details-title" onClose={onClose}
    onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
    className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-5xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 text-[#132337] shadow-xl backdrop:bg-[#0c1826]/60">
    <div className="p-4 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div><h3 id="etl-run-details-title" className="font-serif text-2xl font-semibold">Import run details</h3><p className="mt-1 text-sm text-slate-600">{date(run.started_at)}</p></div>
        <button type="button" className={button} onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3"><RunBadge run={run} /><p className="text-sm text-slate-600">{run.message}</p></div>
      <dl className="mt-5 grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-3">
        {[
          ["Trigger", run.trigger === "manual" ? "Manual" : "Scheduled"], ["Finished", run.finished_at ? date(run.finished_at) : "Still running"],
          ["Duration", run.finished_at ? duration(Math.max(0, Date.parse(run.finished_at) - Date.parse(run.started_at))) : "In progress"],
          ["Records read", number.format(run.records_read)], ["Records loaded", number.format(run.records_loaded)], ["Records flagged", number.format(run.records_flagged)],
        ].map(([title, value]) => <div key={title}><dt className="text-slate-600">{title}</dt><dd className="mt-1 font-semibold">{value}</dd></div>)}
      </dl>
      <h4 id="etl-run-detail-sources" className="mt-5 font-semibold">Source results for this run</h4>
      <div role="region" aria-labelledby="etl-run-detail-sources" tabIndex={0} className="mt-2 overflow-x-auto rounded-lg border border-slate-200 focus-visible:outline-2">
        <table className="w-full min-w-[40rem] border-separate border-spacing-0">
          <thead className="bg-slate-50"><tr>{["System", "Connection", "Read", "Loaded", "Data quality"].map((heading) => <th key={heading} scope="col" className={cell}>{heading}</th>)}</tr></thead>
          <tbody>{systems.map((system) => {
            const source = run.sources.find((entry) => entry.system === system);
            return <tr key={system} className="last:[&>*]:border-b-0">
              <th scope="row" className={`${cell} font-medium`}>{CONNECTED_SITES[system]}</th>
              <td className={cell}>{source ? stateStyle[source.status].label : isActiveRun(run) ? "Pending" : "Not recorded"}</td>
              <td className={cell}>{source?.records == null ? "—" : number.format(source.records)}</td>
              <td className={cell}>{source ? number.format(source.loaded) : "—"}{source?.loadError && <p className="mt-1 text-xs text-red-800">{source.loadError}</p>}</td>
              <td className={cell}><QualityResult source={source} /></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-slate-600">These results describe this import at the time it ran. Use Check for updates to compare today’s source records with the latest warehouse import.</p>
      <p className="mt-2 break-all text-xs text-slate-500">Run ID: {run.id}</p>
    </div>
  </dialog>;
}

export function EtlMonitoring() {
  const [overview, setOverview] = useState<EtlOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | "schedule" | null>(null);
  const [check, setCheck] = useState<EtlFreshnessCheck | null>(null);
  const [detailRun, setDetailRun] = useState<EtlRun | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<"import" | "check">("import");
  const [refresh, setRefresh] = useState(0);
  const active = overview?.runs.find(isActiveRun);
  const activeId = active?.id;
  const selected = overview?.runs.find(({ id }) => id === selectedId) ?? overview?.runs[0];
  const progressRun = active ?? overview?.runs[0];
  const sourceResults = mode === "check" ? check?.sources : selected?.sources;
  const records = sourceResults?.reduce((sum, source) => sum + (source.records ?? 0), 0) ?? 0;
  const flagged = sourceResults?.reduce((sum, source) => sum + (source.quality?.affected ?? 0), 0) ?? 0;
  const healthy = schedulerHealthy(overview?.job.scheduler_at ?? null);
  const details = overview?.runs.find(({ id }) => id === detailRun?.id) ?? detailRun;
  const comparisonChanged = !!overview && !!check?.freshness.some((source) =>
    source.snapshotRunId !== (overview.snapshots.find(({ system }) => system === source.system)?.run_id ?? null));
  const changesFound = check?.freshness.some(({ status }) => status === "changes" || status === "not-imported");
  useVinView("ETL Monitoring", { mode, runId: selected?.id ?? "" }, { loaded: !!overview });

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const response = await fetch("/api/faculty/etl-monitoring", { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(data.error || "ETL Monitoring could not be loaded.");
        setOverview(data);
        setError(null);
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "ETL Monitoring could not be loaded.");
      }
      if (!controller.signal.aborted) timer = setTimeout(poll, activeId ? 1000 : 15_000);
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [activeId, refresh]);

  async function action(kind: "check" | "import") {
    setBusy(kind); setActionError(null); setNotice(null);
    try {
      const response = await fetch("/api/faculty/etl-monitoring", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: kind }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The action could not be completed.");
      if (kind === "check") {
        setCheck(data); setMode("check");
        setNotice("Source quality and data freshness checks finished. Review Data freshness below.");
      }
      else {
        setOverview((previous) => previous ? { ...previous, runs: [data.run, ...previous.runs] } : previous);
        setSelectedId(data.run.id); setMode("import"); setNotice("Import started. You can leave this page; the server will finish the run.");
      }
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : "The action could not be completed.");
    } finally { setBusy(null); setRefresh((value) => value + 1); }
  }

  async function saveSchedule(form: HTMLFormElement) {
    const values = new FormData(form);
    setBusy("schedule"); setActionError(null); setNotice(null);
    try {
      const response = await fetch("/api/faculty/etl-monitoring", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: values.get("enabled") === "on", cadence: values.get("cadence") }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Schedule could not be saved.");
      setOverview(data); setNotice(data.job.enabled ? "Schedule saved. The next scheduler check will start the first import." : "Automatic imports paused. An import already running will finish.");
    } catch (failure) { setActionError(failure instanceof Error ? failure.message : "Schedule could not be saved."); }
    finally { setBusy(null); }
  }

  return <section aria-labelledby="etl-monitoring-content" className="space-y-5 pb-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 id="etl-monitoring-content" className="font-serif text-2xl font-semibold sm:text-3xl">ETL jobs and imports</h2>
        <p className="mt-1 text-sm text-slate-600">Extract, validate, and load campus records into the warehouse. Track schedules and previous imports.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={!!busy || !!active} onClick={() => void action("check")}>{busy === "check" ? "Checking…" : "Run check"}</button>
        <button type="button" className={`${buttonBase} border-[#132337] bg-[#132337] text-white hover:bg-[#24425e]`} disabled={!!busy || !!active || !overview || !!error} onClick={() => void action("import")}>
          {busy === "import" ? "Starting…" : active ? "Import running" : "Run import"}
        </button>
      </div>
    </div>
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
      <p>{error} {overview && "Displayed results may be out of date."}</p><button className={button} onClick={() => setRefresh((value) => value + 1)}>Retry</button>
    </div>}
    {actionError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{actionError}</p>}
    {notice && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">{notice}</p>}

    <div data-vin-tour="etl-freshness" className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div><h3 id="etl-data-freshness" className="font-serif text-xl font-semibold">Data freshness</h3><p className="mt-1 text-xs text-slate-600">Compare live source records with the latest warehouse import.</p></div>
        <button className={button} type="button" disabled={!!busy || !!active} onClick={() => void action("check")}>{busy === "check" ? "Checking for updates…" : "Check for updates"}</button>
      </div>
      {!check ? <p role="status" className="p-4 text-sm text-slate-600">{active ? "An import is running. Check freshness after it finishes." : "Not checked yet. Check for updates to see new, changed, or removed records before importing."}</p> : <>
        <div className="space-y-1 px-4 py-3 text-sm text-slate-600" role="status">
          <p>Checked {date(check.checkedAt)}. {comparisonChanged ? "Warehouse data has changed since this check. Check again for current results." : active ? "An import is running; check again after it finishes." : "Results reflect the source data read during this check."}</p>
          {check.comparisonError && <p className="text-amber-900">{check.comparisonError}</p>}
          {!comparisonChanged && changesFound && <p className="font-medium text-amber-900">Changes are waiting to be imported. Run import to update Data Warehouse and OLAP.</p>}
        </div>
        <div role="region" aria-labelledby="etl-data-freshness" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2">
          <table className="w-full min-w-[48rem] border-separate border-spacing-0">
            <thead className="bg-slate-50 text-slate-700"><tr>{["System", "Freshness", "New", "Updated", "Removed / excluded", "Valid live", "Warehouse"].map((title) => <th key={title} scope="col" className={cell}>{title}</th>)}</tr></thead>
            <tbody>{check.freshness.map((source) => <tr key={source.system} className="last:[&>*]:border-b-0">
              <th scope="row" className={`${cell} font-medium`}>{CONNECTED_SITES[source.system]}<p className="mt-1 text-xs font-normal text-slate-500">{source.importedAt ? `Compared with import: ${date(source.importedAt)}` : source.status === "unavailable" ? "Latest import could not be verified" : "No warehouse snapshot available"}</p></th>
              <td className={cell}>
                {comparisonChanged || active ? <span className="text-xs text-slate-600">Check again</span> : <FreshnessBadge status={source.status} />}
                {!!check.sources.find((entry) => entry.system === source.system)?.quality?.affected && <p className="mt-1 text-xs text-amber-900">Flagged records are excluded; review source quality below.</p>}
              </td>
              {[source.added, source.updated, source.removed, source.liveCount, source.warehouseCount].map((value, index) => <td key={index} className={`${cell} tabular-nums`}>{value === null ? "—" : number.format(value)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <p className="px-4 py-3 text-xs text-slate-500">Compares validated analytics records by ID and content, including edits even when record counts stay the same. Removed / excluded includes records deleted from the source or now rejected by validation. Unreachable sources cannot be verified.</p>
      </>}
    </div>

    <div className="grid gap-5 xl:grid-cols-2">
      <div data-vin-tour="etl-progress" className={`${panel} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-serif text-xl font-semibold">Operations warehouse job</h3>{progressRun && <RunBadge run={progressRun} />}</div>
        {progressRun ? <>
          <p className="mt-2 text-sm text-slate-600" role="status">{progressRun.message}</p>
          <div className="mt-4 flex justify-between text-xs font-semibold"><span>{etlStatuses[progressRun.status]}</span><span>{progressRun.progress}%</span></div>
          <progress aria-label="Warehouse import progress" className="mt-2 h-2 w-full overflow-hidden rounded accent-[#b58527]" max={100} value={progressRun.progress} />
          <div className="mt-3 flex flex-wrap gap-4 text-sm tabular-nums">
            <span>{number.format(progressRun.records_read)} read</span><span>{number.format(progressRun.records_loaded)} loaded</span><span>{number.format(progressRun.records_flagged)} flagged</span>
          </div>
          <p className="mt-3 text-xs text-slate-500">{progressRun.trigger === "manual" ? "Manual" : "Scheduled"} · Started {date(progressRun.started_at)}</p>
        </> : <p className="mt-3 text-sm text-slate-600">{overview ? "No imports yet. Run an import to create the first warehouse snapshot." : error ? "Import status unavailable." : "Loading job status…"}</p>}
        <p className="mt-3 text-xs text-slate-500">Stages: Extract → Validate → Load. Progress advances as each stage completes.</p>
      </div>
      <div data-vin-tour="etl-schedule" className={`${panel} p-4 sm:p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-serif text-xl font-semibold">Automatic imports</h3>
          <span className={`rounded-md px-2 py-1 text-xs font-semibold ${healthy ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-900"}`}>
            {healthy ? "Scheduler connected" : "Awaiting scheduler"}
          </span>
        </div>
        {overview ? <form key={`${overview.job.enabled}-${overview.job.cadence}-${overview.job.next_run_at}`} className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); void saveSchedule(event.currentTarget); }}>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm font-medium">Frequency
              <select name="cadence" className={control} defaultValue={overview.job.cadence}><option value="hourly">Every hour</option><option value="daily">Every 24 hours</option></select>
            </label>
            <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={overview.job.enabled} className="h-4 w-4 accent-[#132337]" />Enable schedule</label>
            <button className={button} type="submit" disabled={!!busy || !!error}>{busy === "schedule" ? "Saving…" : "Save schedule"}</button>
          </div>
          <p className="text-xs text-slate-600">{overview.job.enabled ? `Next due: ${date(overview.job.next_run_at)}. Starts on the next scheduler check after this time.` : "Schedule paused. You can still start imports manually."}</p>
          <p className="text-xs text-slate-600">{healthy ? `Last scheduler check: ${date(overview.job.scheduler_at)}` : overview.schedulerConfigured ? "No recent scheduler check. Automatic imports will wait until the scheduler reconnects." : "The scheduler needs to be connected before automatic imports can be enabled."}</p>
        </form> : <p className="mt-3 text-sm text-slate-600">{error ? "Schedule unavailable." : "Loading schedule…"}</p>}
      </div>
    </div>

    <div data-vin-tour="etl-history" className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div><h3 id="etl-history" className="font-serif text-xl font-semibold">Import history</h3><p className="mt-1 text-xs text-slate-600">Latest 30 imports. Click a start time to open its run details.</p></div>
        <button className={button} type="button" onClick={() => setRefresh((value) => value + 1)}>Refresh</button>
      </div>
      <div role="region" aria-labelledby="etl-history" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2">
        <table className="w-full min-w-[48rem] border-separate border-spacing-0">
          <thead className="bg-slate-50 text-slate-700"><tr>{["Started", "Trigger", "Status", "Duration", "Read", "Loaded", "Flagged"].map((title) => <th key={title} scope="col" className={cell}>{title}</th>)}</tr></thead>
          <tbody>{overview?.runs.map((run) => <tr key={run.id} className={selected?.id === run.id && mode === "import" ? "bg-blue-50/40" : ""}>
            <th scope="row" className={`${cell} font-medium`}><button type="button" className="cursor-pointer rounded text-left underline underline-offset-4 focus-visible:outline-2" aria-haspopup="dialog" aria-label={`View import details for ${date(run.started_at)}`} onClick={() => { setSelectedId(run.id); setMode("import"); setDetailRun(run); }}>{date(run.started_at)}</button></th>
            <td className={cell}>{run.trigger === "manual" ? "Manual" : "Scheduled"}</td><td className={cell}><RunBadge run={run} /></td>
            <td className={cell}>{run.finished_at ? duration(Math.max(0, Date.parse(run.finished_at) - Date.parse(run.started_at))) : "Running…"}</td>
            <td className={cell}>{number.format(run.records_read)}</td><td className={cell}>{number.format(run.records_loaded)}</td><td className={cell}>{number.format(run.records_flagged)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {!overview?.runs.length && <p className="p-4 text-sm text-slate-600">{overview ? "No import history yet." : error ? "Import history unavailable." : "Loading import history…"}</p>}
    </div>

    <div data-vin-tour="etl-sources" className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div><h3 id="etl-source-results" className="font-serif text-xl font-semibold">{mode === "check" ? "Live source check" : "Import source results"}</h3>
          <p className="mt-1 text-xs text-slate-600">{mode === "check" ? `${date(check?.checkedAt)} · ${check ? duration(check.durationMs) : ""}` : selected ? `${date(selected.started_at)} · ${selected.message}` : "Run an import or a live source check to see results."}</p>
        </div>
        <p className="text-sm text-slate-600">{number.format(records)} checked · {number.format(flagged)} flagged</p>
      </div>
      <div role="region" aria-labelledby="etl-source-results" tabIndex={0} className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2">
        <table className="w-full min-w-[48rem] border-separate border-spacing-0">
          <thead className="bg-slate-50 text-slate-700"><tr>{["System", "Connection", "Read", "Loaded", "Read time", "Data quality"].map((title) => <th key={title} scope="col" className={cell}>{title}</th>)}</tr></thead>
          <tbody>{systems.map((system) => {
            const source = sourceResults?.find((entry) => entry.system === system);
            const imported = mode === "import" ? selected?.sources.find((entry) => entry.system === system) : null;
            const snapshot = overview?.snapshots.find((entry) => entry.system === system);
            const status = source ? stateStyle[source.status] : null;
            return <tr key={system} className="last:[&>*]:border-b-0">
              <th scope="row" className={`${cell} font-semibold`}>{CONNECTED_SITES[system]}{snapshot && <p className="mt-1 text-xs font-normal text-slate-500">Latest import: {date(snapshot.imported_at)} · {number.format(snapshot.count)} records</p>}</th>
              <td className={cell}>{status ? <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${status.color}`}>{status.label}</span> : "—"}</td>
              <td className={cell}>{source?.records == null ? "—" : number.format(source.records)}</td>
              <td className={cell}>{imported ? number.format(imported.loaded) : "—"}{imported?.loadError && <p className="mt-1 text-xs text-red-800">{imported.loadError}</p>}</td>
              <td className={cell}>{source?.durationMs == null ? "—" : duration(source.durationMs)}</td><td className={cell}><QualityResult source={source} /></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </div>
    <p className="text-xs text-slate-600">Checks only read source data. Imports replace each source’s warehouse snapshot with validated records; flagged records are excluded. Unavailable sources retain their last successful snapshot. Data Warehouse and OLAP use imported snapshots after the first import.</p>
    {details && <RunDetailsDialog key={details.id} run={details} onClose={() => setDetailRun(null)} />}
  </section>;
}
