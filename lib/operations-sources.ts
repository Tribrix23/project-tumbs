import { getClubDatabase, readClubAnalyticsData } from "@/lib/club-events-data";
import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { loadEquipmentOperations } from "@/lib/equipment-borrowing-data";
import { loadRepairOperations } from "@/lib/maintenance-repairs-data";
import type { EtlSourceCheck, OperationRecord, OperationSource } from "@/lib/operations-data";

type SourceLoader = (signal: AbortSignal) => Promise<Omit<OperationRecord, "system">[] | null>;

const sourceLoaders: Partial<Record<ConnectedSite, SourceLoader>> = {
  maintenance: loadRepairOperations,
  equipment: loadEquipmentOperations,
  clubs: async (signal) => {
    const database = getClubDatabase();
    if (!database) return null;
    const { events } = await readClubAnalyticsData(database, signal);
    return events.map((event) => ({
      id: event.id,
      title: event.name,
      group: event.club_name,
      date: event.event_date,
      category: event.category,
      status: event.review_status,
      participantTarget: event.target_participants,
    }));
  },
};

type SourceRead = {
  source: OperationSource;
  records: OperationRecord[];
  durationMs: number | null;
  failure: EtlSourceCheck["failure"];
};

async function loadSource(system: ConnectedSite, requestSignal: AbortSignal): Promise<SourceRead> {
  const load = sourceLoaders[system];
  if (!load) return { source: { system, status: "not-connected" }, records: [], durationMs: null, failure: null };
  const started = performance.now();
  const timeout = AbortSignal.timeout(10_000);
  try {
    const rows = await load(AbortSignal.any([requestSignal, timeout]));
    const records = rows?.map((row) => ({ ...row, system })) ?? [];
    return {
      source: { system, status: rows ? "connected" : "not-connected" },
      records,
      durationMs: rows ? Math.round(performance.now() - started) : null,
      failure: null,
    };
  } catch {
    return {
      source: { system, status: "unavailable" },
      records: [],
      durationMs: Math.round(performance.now() - started),
      failure: timeout.aborted ? "timeout" : "read",
    };
  }
}

export function loadOperationSources(requestSignal: AbortSignal) {
  return Promise.all((Object.keys(CONNECTED_SITES) as ConnectedSite[]).map((site) => loadSource(site, requestSignal)));
}
