import { isOperationDate, type EtlCheck, type EtlSourceCheck, type OperationRecord } from "@/lib/operations-data";
import type { ConnectedSite } from "@/lib/connected-site-admins";

export type EtlFreshness = {
  system: ConnectedSite;
  status: "current" | "changes" | "not-imported" | "unavailable";
  added: number | null;
  updated: number | null;
  removed: number | null;
  liveCount: number | null;
  warehouseCount: number | null;
  importedAt: string | null;
  snapshotRunId: string | null;
};
export type EtlFreshnessCheck = EtlCheck & { freshness: EtlFreshness[]; comparisonError?: string };

export type EtlCadence = "hourly" | "daily";
export type EtlRun = {
  id: string;
  trigger: "manual" | "scheduled";
  status: "extracting" | "transforming" | "loading" | "completed" | "partial" | "failed";
  started_at: string;
  finished_at: string | null;
  expires_at: string;
  progress: number;
  records_read: number;
  records_loaded: number;
  records_flagged: number;
  message: string;
  sources: (EtlSourceCheck & { loaded: number; loadError?: string })[];
};
export type EtlJob = {
  id: string;
  enabled: boolean;
  cadence: EtlCadence;
  next_run_at: string | null;
  scheduler_at: string | null;
};
export type EtlOverview = {
  job: EtlJob;
  runs: EtlRun[];
  snapshots: { system: string; imported_at: string; run_id: string; count: number }[];
  schedulerConfigured: boolean;
};

export const etlStatuses: Record<EtlRun["status"], string> = {
  extracting: "Extracting", transforming: "Validating", loading: "Loading",
  completed: "Completed", partial: "Completed with warnings", failed: "Failed",
};

export function isActiveRun(run: EtlRun) {
  return run.finished_at === null && ["extracting", "transforming", "loading"].includes(run.status);
}

export function schedulerHealthy(lastTick: string | null, now = Date.now()) {
  return !!lastTick && now - Date.parse(lastTick) < 90 * 60_000;
}

export function checkOperationQuality(records: OperationRecord[]): NonNullable<EtlSourceCheck["quality"]> {
  const ids = new Set<string>();
  const quality = { affected: 0, invalidDates: 0, missingTitles: 0, duplicateIds: 0, missingIds: 0 };
  for (const { id, title, date } of records) {
    const invalidDate = !date || !isOperationDate(date);
    const missingTitle = !title?.trim();
    const duplicateId = ids.has(id);
    const missingId = !id.trim();
    ids.add(id);
    if (invalidDate) quality.invalidDates++;
    if (missingTitle) quality.missingTitles++;
    if (duplicateId) quality.duplicateIds++;
    if (missingId) quality.missingIds++;
    if (invalidDate || missingTitle || duplicateId || missingId) quality.affected++;
  }
  return quality;
}

// Full source snapshots replace only that source's previous import. Reject bad
// records, keep the first occurrence of an identifier, and leave sources untouched.
export function transformOperations(records: OperationRecord[]) {
  const ids = new Set<string>();
  return records.flatMap((record) => {
    const duplicate = ids.has(record.id);
    ids.add(record.id);
    if (duplicate || !record.id.trim() || !record.title.trim() || !record.date || !isOperationDate(record.date)) return [];
    return [{
      ...record,
      title: record.title.trim(),
      category: record.category?.trim() || null,
      status: record.status?.trim().replace(/[_-]+/g, " ").toLowerCase() || null,
      group: record.group?.trim() || null,
      participantTarget: record.system === "clubs" && typeof record.participantTarget === "number" &&
        Number.isFinite(record.participantTarget) && record.participantTarget >= 0 ? record.participantTarget : null,
    }];
  });
}

function recordContents(record: OperationRecord) {
  // Compare the analytics fields in a fixed order, independent of JSON key order.
  return JSON.stringify([
    record.title, record.date, record.group, record.category, record.status,
    record.participantTarget ?? null, record.completedDate ?? null,
  ]);
}

export function compareWarehouseRecords(liveRecords: OperationRecord[], snapshot: OperationRecord[] | null) {
  const live = transformOperations(liveRecords);
  const saved = snapshot === null ? null : transformOperations(snapshot);
  const previous = new Map(saved?.map((record) => [record.id, recordContents(record)]));
  const current = new Map(live.map((record) => [record.id, recordContents(record)]));
  let added = 0;
  let updated = 0;
  let removed = 0;
  for (const [id, contents] of current) {
    if (!previous.has(id)) added++;
    else if (previous.get(id) !== contents) updated++;
  }
  for (const id of previous.keys()) if (!current.has(id)) removed++;
  return {
    status: snapshot === null ? "not-imported" as const : added || updated || removed ? "changes" as const : "current" as const,
    added, updated, removed, liveCount: current.size, warehouseCount: saved === null ? null : previous.size,
  };
}
