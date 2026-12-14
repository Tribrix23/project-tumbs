import type { ConnectedSite } from "@/lib/connected-site-admins";

export type OperationFact = {
  system: ConnectedSite;
  date: string | null;
  category: string | null;
  status: string | null;
  participantTarget?: number | null;
};

export type OperationRecord = OperationFact & {
  id: string;
  title: string;
  group: string | null;
  completedDate?: string | null;
};

export type OperationSource = {
  system: ConnectedSite;
  status: "connected" | "not-connected" | "unavailable";
  importedAt?: string;
};

export type EtlSourceCheck = OperationSource & {
  durationMs: number | null;
  records: number | null;
  failure: "timeout" | "read" | null;
  quality: {
    affected: number;
    invalidDates: number;
    missingTitles: number;
    duplicateIds: number;
    missingIds?: number;
  } | null;
};

export type EtlCheck = {
  checkedAt: string;
  durationMs: number;
  sources: EtlSourceCheck[];
};

export type WarehouseFeed = {
  sources: (OperationSource & {
    count: number | null;
    firstDate: string | null;
    lastDate: string | null;
  })[];
  records: OperationRecord[];
  matches: number;
  pageSize: number;
};

export function isOperationDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
