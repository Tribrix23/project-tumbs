import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { isOperationDate, type OperationFact, type OperationSource } from "@/lib/operations-data";

export const pivotDimensions = {
  system: "System",
  month: "Month",
  category: "Category",
  status: "Status",
} as const;

export const pivotMeasures = {
  records: "Record count",
  participantTarget: "Club event participant target",
} as const;

export type PivotDimension = keyof typeof pivotDimensions;
export type PivotMeasure = keyof typeof pivotMeasures;

export type PivotQuery = {
  system: ConnectedSite | "all";
  rows: PivotDimension;
  columns: PivotDimension | "none";
  measure: PivotMeasure;
  from: string;
  to: string;
};

export type PivotResult = {
  sources: OperationSource[];
  records: number;
  measuredRecords: number;
  columns: string[];
  rows: { label: string; values: (number | null)[]; total: number | null }[];
  columnTotals: (number | null)[];
  total: number | null;
};

function labelFor(fact: OperationFact, dimension: PivotDimension) {
  switch (dimension) {
    case "system": return CONNECTED_SITES[fact.system];
    case "month": return fact.date && isOperationDate(fact.date) ? fact.date.slice(0, 7) : "No date";
    case "category": return fact.category?.trim() || "Uncategorized";
    case "status": {
      const status = fact.status?.trim().replace(/[_-]+/g, " ").toLowerCase() || "unspecified";
      return status.charAt(0).toUpperCase() + status.slice(1);
    }
  }
}

export function pivotOperations(facts: OperationFact[], query: PivotQuery, sources: OperationSource[]): PivotResult {
  const group = new Map<string, Map<string, number>>();
  const columnLabels = new Set<string>(query.columns === "none" ? [""] : []);
  const columnTotals = new Map<string, number>();
  let records = 0;
  let measuredRecords = 0;
  let total = 0;

  for (const fact of facts) {
    if (query.system !== "all" && fact.system !== query.system) continue;
    if ((query.from || query.to) && (!fact.date || !isOperationDate(fact.date) ||
      (query.from && fact.date < query.from) || (query.to && fact.date > query.to))) continue;

    records++;
    const rowLabel = labelFor(fact, query.rows);
    const columnLabel = query.columns === "none" ? "" : labelFor(fact, query.columns);
    columnLabels.add(columnLabel);
    const cells = group.get(rowLabel) ?? new Map<string, number>();
    group.set(rowLabel, cells);

    const target = fact.system === "clubs" ? fact.participantTarget : null;
    const value = query.measure === "records" ? 1 : target;
    if (value === null || value === undefined || !Number.isFinite(value) || value < 0) continue;
    cells.set(columnLabel, (cells.get(columnLabel) ?? 0) + value);
    columnTotals.set(columnLabel, (columnTotals.get(columnLabel) ?? 0) + value);
    measuredRecords++;
    total += value;
  }

  const columns = Array.from(columnLabels).sort((a, b) => a.localeCompare(b));
  const missingValue = query.measure === "records" ? 0 : null;
  const rows = Array.from(group).sort(([a], [b]) => a.localeCompare(b)).map(([label, cells]) => ({
    label,
    values: columns.map((column) => cells.get(column) ?? missingValue),
    total: cells.size ? [...cells.values()].reduce((sum, value) => sum + value, 0) : missingValue,
  }));

  return {
    sources, records, measuredRecords, columns, rows,
    columnTotals: columns.map((column) => columnTotals.get(column) ?? missingValue),
    total: measuredRecords ? total : missingValue,
  };
}
