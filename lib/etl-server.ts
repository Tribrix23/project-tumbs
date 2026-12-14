import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { checkOperationQuality, compareWarehouseRecords, transformOperations, type EtlCadence, type EtlFreshnessCheck, type EtlOverview, type EtlRun } from "@/lib/etl";
import { loadOperationSources } from "@/lib/operations-sources";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { OperationRecord } from "@/lib/operations-data";

export async function checkEtlFreshness(signal: AbortSignal): Promise<EtlFreshnessCheck> {
  const started = performance.now();
  const [reads, snapshots] = await Promise.all([
    loadOperationSources(signal),
    getSupabaseAdmin().from("etl_snapshots").select("system,records,imported_at,run_id").abortSignal(signal)
      .returns<{ system: ConnectedSite; records: OperationRecord[]; imported_at: string; run_id: string }[]>(),
  ]);
  return {
    checkedAt: new Date().toISOString(), durationMs: Math.round(performance.now() - started),
    sources: reads.map(({ source, records, durationMs, failure }) => ({
      ...source, durationMs, failure, records: source.status === "connected" ? records.length : null,
      quality: source.status === "connected" ? checkOperationQuality(records) : null,
    })),
    freshness: reads.map(({ source, records }) => {
      const snapshot = snapshots.data?.find(({ system }) => source.system === system);
      const metadata = { system: source.system, importedAt: snapshot?.imported_at ?? null, snapshotRunId: snapshot?.run_id ?? null };
      if (source.status !== "connected" || snapshots.error) return {
        ...metadata, status: "unavailable" as const,
        added: null, updated: null, removed: null, liveCount: null, warehouseCount: snapshot?.records.length ?? null,
      };
      return { ...metadata, ...compareWarehouseRecords(records, snapshot?.records ?? null) };
    }),
    ...(snapshots.error ? { comparisonError: "Warehouse snapshots could not be read. Source checks completed, but freshness could not be verified." } : {}),
  };
}

export async function getEtlOverview(): Promise<EtlOverview> {
  const database = getSupabaseAdmin();
  const [job, runs, snapshots] = await Promise.all([
    database.from("etl_jobs").select("*").eq("id", "operations").single(),
    database.from("etl_runs").select("*").order("started_at", { ascending: false }).limit(30),
    database.from("etl_snapshots").select("system,imported_at,run_id,record_count"),
  ]);
  if (job.error || runs.error || snapshots.error) throw new Error("ETL storage is unavailable. Run npm run db:etl to install it.");
  const history = (runs.data as EtlRun[]).map((run) => !run.finished_at && Date.parse(run.expires_at) <= Date.now()
    ? { ...run, status: "failed" as const, finished_at: run.expires_at, message: "Import interrupted or timed out. Run the import again." } : run);
  return {
    job: job.data,
    runs: history,
    snapshots: (snapshots.data ?? []).map((snapshot) => ({
      system: snapshot.system, imported_at: snapshot.imported_at, run_id: snapshot.run_id,
      count: snapshot.record_count,
    })),
    schedulerConfigured: !!process.env.CRON_SECRET?.trim(),
  };
}

export async function saveEtlSchedule(enabled: boolean, cadence: EtlCadence) {
  const { error } = await getSupabaseAdmin().from("etl_jobs").update({
    enabled, cadence, next_run_at: enabled ? new Date().toISOString() : null,
  }).eq("id", "operations");
  if (error) throw new Error("The ETL schedule could not be saved.");
}

export async function claimEtlRun(trigger: EtlRun["trigger"]): Promise<EtlRun | null> {
  const { data, error } = await getSupabaseAdmin().rpc("etl_claim_run", { p_trigger: trigger });
  if (error) throw new Error("The import could not be started. Check ETL storage setup.");
  return data as EtlRun | null;
}

async function updateRun(id: string, fields: Partial<EtlRun>) {
  const { error, data } = await getSupabaseAdmin().from("etl_runs").update(fields)
    .eq("id", id).is("finished_at", null).gt("expires_at", new Date().toISOString()).select("id").single();
  if (error || !data) throw new Error("ETL run could not be updated.");
}

export async function executeEtlRun(run: EtlRun) {
  const database = getSupabaseAdmin();
  try {
    // The run owns its lifetime: closing a browser or aborting a polling request
    // must not cancel a warehouse import already accepted by the server.
    const reads = await loadOperationSources(AbortSignal.timeout(120_000));
    const sources: EtlRun["sources"] = reads.map(({ source, records, durationMs, failure }) => ({
      ...source, durationMs, failure,
      records: source.status === "connected" ? records.length : null,
      quality: source.status === "connected" ? checkOperationQuality(records) : null,
      loaded: 0,
    }));
    const recordsRead = sources.reduce((sum, source) => sum + (source.records ?? 0), 0);
    const flagged = sources.reduce((sum, source) => sum + (source.quality?.affected ?? 0), 0);
    await updateRun(run.id, { status: "transforming", progress: 30, records_read: recordsRead, records_flagged: flagged, sources, message: "Validating dates, titles, and identifiers" });
    const batches = reads.map(({ records }) => transformOperations(records));
    await updateRun(run.id, { status: "loading", progress: 50, message: "Loading validated records into the warehouse" });
    let imported = 0;
    let loaded = 0;
    let loadFailures = 0;
    for (let index = 0; index < sources.length; index++) {
      const source = sources[index];
      if (source.status !== "connected") continue;
      const saved = { ...source, loaded: batches[index].length };
      const { error } = await database.rpc("etl_save_snapshot", {
        p_run: run.id, p_system: source.system, p_records: batches[index], p_source: saved,
      });
      if (error) {
        loadFailures++;
        source.loadError = "Warehouse write failed; the previous import was kept.";
      } else {
        sources[index] = saved;
        imported++;
        loaded += saved.loaded;
      }
    }
    const warnings = flagged > 0 || imported < Object.keys(CONNECTED_SITES).length || loadFailures > 0;
    await updateRun(run.id, {
      status: !imported ? "failed" : warnings ? "partial" : "completed",
      progress: 100, finished_at: new Date().toISOString(), sources, records_loaded: loaded,
      message: !imported ? "No source could be imported. Previous warehouse data was kept."
        : warnings ? "Import finished with warnings. Review source results; unavailable sources keep their previous import."
          : "All connected systems were imported successfully.",
    });
  } catch {
    const { error } = await database.from("etl_runs").update({
      status: "failed", finished_at: new Date().toISOString(),
      message: "Import stopped unexpectedly. Completed source imports were kept. Run the import again.",
    }).eq("id", run.id).is("finished_at", null);
    if (error) console.error("Could not record failure for ETL run", run.id);
  }
}

export async function schedulerTick() {
  const { error } = await getSupabaseAdmin().from("etl_jobs").update({ scheduler_at: new Date().toISOString() }).eq("id", "operations");
  if (error) throw new Error("The scheduler could not reach ETL storage.");
  const run = await claimEtlRun("scheduled");
  if (run) await executeEtlRun(run);
  return run?.id ?? null;
}

export async function loadWarehouseSources(signal: AbortSignal) {
  const { data, error } = await getSupabaseAdmin().from("etl_snapshots").select("system,records,imported_at").abortSignal(signal)
    .returns<{ system: ConnectedSite; records: OperationRecord[]; imported_at: string }[]>();
  // Existing installations continue to work until the additive migration and
  // first import. Once imported, reporting reads saved snapshots consistently.
  if (error?.code === "PGRST205" || error?.code === "42P01" || (!error && !data?.length)) return loadOperationSources(signal);
  if (error) throw new Error("Imported warehouse data is unavailable.");
  return (Object.keys(CONNECTED_SITES) as ConnectedSite[]).map((system) => {
    const snapshot = data?.find((entry) => entry.system === system);
    return {
      source: { system, status: snapshot ? "connected" as const : "not-connected" as const, importedAt: snapshot?.imported_at as string | undefined },
      records: snapshot?.records ?? [],
      durationMs: null, failure: null,
    };
  });
}
