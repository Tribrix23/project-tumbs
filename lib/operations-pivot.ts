import { CONNECTED_SITES, type ConnectedSite } from "@/lib/connected-site-admins";
import { isOperationDate, type OperationFact, type OperationSource } from "@/lib/operations-data";
import { isPercentageMeasure, pivotMeasureAllowed, type PivotMeasure } from "@/lib/pivot-measures";
export { pivotMeasures, pivotMeasureHelp, pivotMeasureAllowed, isPercentageMeasure, visiblePivotMeasures, formatPivotValue } from "@/lib/pivot-measures";
export type { PivotMeasure } from "@/lib/pivot-measures";

export const pivotDimensions = {
  system: "System",
  year: "Year",
  quarter: "Quarter",
  month: "Month",
  day: "Day",
  category: "Category",
  status: "Status",
} as const;

export type PivotDimension = keyof typeof pivotDimensions;

export type PivotQuery = {
  system: ConnectedSite | "all";
  rows: PivotDimension;
  columns: PivotDimension | "none";
  measure: PivotMeasure;
  from: string;
  to: string;
  category: string;
  status: string;
  path: string;
};

export type PivotScope = { dimension: PivotDimension; value: string };
type PivotFilterOptions = { categories: string[]; statuses: string[] };

export function childDimension(dimension: PivotDimension): PivotDimension | null {
  const children: Partial<Record<PivotDimension, PivotDimension>> = {
    year: "quarter", quarter: "month", month: "day", system: "category", category: "status",
  };
  return children[dimension] ?? null;
}

export function parentDimension(dimension: PivotDimension): PivotDimension | null {
  const parents: Partial<Record<PivotDimension, PivotDimension>> = {
    quarter: "year", month: "quarter", day: "month", category: "system", status: "category",
  };
  return parents[dimension] ?? null;
}

export function parsePivotPath(value: string): PivotScope[] | null {
  if (!value) return [];
  try {
    const path: unknown = JSON.parse(value);
    if (!Array.isArray(path) || path.length > 5) return null;
    const scopes: PivotScope[] = [];
    for (const entry of path) {
      if (!entry || typeof entry !== "object" || typeof entry.dimension !== "string" || !Object.hasOwn(pivotDimensions, entry.dimension) ||
        typeof entry.value !== "string" || !entry.value || entry.value.length > 500 ||
        !childDimension(entry.dimension) ||
        scopes.some(({ dimension }) => dimension === entry.dimension)) return null;
      scopes.push({ dimension: entry.dimension, value: entry.value });
    }
    return scopes;
  } catch {
    return null;
  }
}

export type PivotResult = {
  sources: OperationSource[];
  records: number;
  measuredRecords: number;
  columns: string[];
  rows: { label: string; values: (number | null)[]; total: number | null }[];
  columnTotals: (number | null)[];
  total: number | null;
  filters: PivotFilterOptions & { bySystem: Record<ConnectedSite, PivotFilterOptions> };
};

function labelFor(fact: OperationFact, dimension: PivotDimension) {
  switch (dimension) {
    case "system": return CONNECTED_SITES[fact.system];
    case "year": return fact.date && isOperationDate(fact.date) ? fact.date.slice(0, 4) : "No date";
    case "quarter": return fact.date && isOperationDate(fact.date)
      ? `${fact.date.slice(0, 4)}-Q${Math.ceil(Number(fact.date.slice(5, 7)) / 3)}` : "No date";
    case "month": return fact.date && isOperationDate(fact.date) ? fact.date.slice(0, 7) : "No date";
    case "day": return fact.date && isOperationDate(fact.date) ? fact.date : "No date";
    case "category": return fact.category?.trim() || "Uncategorized";
    case "status": {
      const status = fact.status?.trim().replace(/[_-]+/g, " ").toLowerCase() || "unspecified";
      return status.charAt(0).toUpperCase() + status.slice(1);
    }
  }
}

export function pivotOperations(facts: OperationFact[], query: PivotQuery, sources: OperationSource[]): PivotResult {
  if (!pivotMeasureAllowed(query.system, query.measure)) throw new Error("Participant targets apply only to club events. Select Record count for maintenance or equipment.");
  const path = parsePivotPath(query.path);
  if (!path) throw new Error("Invalid pivot path");
  const categories = new Set<string>();
  const statuses = new Set<string>();
  const systemOptions = new Map<ConnectedSite, { categories: Set<string>; statuses: Set<string> }>();
  for (const system of Object.keys(CONNECTED_SITES) as ConnectedSite[]) {
    systemOptions.set(system, { categories: new Set(), statuses: new Set() });
  }
  const group = new Map<string, Map<string, number>>();
  const columnLabels = new Set<string>(query.columns === "none" ? [""] : []);
  const columnTotals = new Map<string, number>();
  let records = 0;
  let measuredRecords = 0;
  let total = 0;

  for (const fact of facts) {
    categories.add(labelFor(fact, "category"));
    statuses.add(labelFor(fact, "status"));
    systemOptions.get(fact.system)?.categories.add(labelFor(fact, "category"));
    systemOptions.get(fact.system)?.statuses.add(labelFor(fact, "status"));
    if (query.system !== "all" && fact.system !== query.system) continue;
    if (query.category && labelFor(fact, "category") !== query.category) continue;
    if (query.status && labelFor(fact, "status") !== query.status) continue;
    if (path.some(({ dimension, value }) => labelFor(fact, dimension) !== value)) continue;
    if ((query.from || query.to) && (!fact.date || !isOperationDate(fact.date) ||
      (query.from && fact.date < query.from) || (query.to && fact.date > query.to))) continue;

    records++;
    const rowLabel = labelFor(fact, query.rows);
    const columnLabel = query.columns === "none" ? "" : labelFor(fact, query.columns);
    columnLabels.add(columnLabel);
    const cells = group.get(rowLabel) ?? new Map<string, number>();
    group.set(rowLabel, cells);

    const target = fact.system === "clubs" ? fact.participantTarget : null;
    const value = query.measure === "participantTarget" ? target : 1;
    if (value === null || value === undefined || !Number.isFinite(value) || value < 0) continue;
    cells.set(columnLabel, (cells.get(columnLabel) ?? 0) + value);
    columnTotals.set(columnLabel, (columnTotals.get(columnLabel) ?? 0) + value);
    measuredRecords++;
    total += value;
  }

  const columns = Array.from(columnLabels).sort((a, b) => a.localeCompare(b));
  const missingValue = query.measure === "participantTarget" ? null : 0;
  const rows = Array.from(group).sort(([a], [b]) => a.localeCompare(b)).map(([label, cells]) => ({
    label,
    values: columns.map((column) => cells.get(column) ?? missingValue),
    total: cells.size ? [...cells.values()].reduce((sum, value) => sum + value, 0) : missingValue,
  }));

  const result: PivotResult = {
    sources, records, measuredRecords, columns, rows,
    columnTotals: columns.map((column) => columnTotals.get(column) ?? missingValue),
    total: measuredRecords ? total : missingValue,
    filters: {
      categories: [...categories].sort((a, b) => a.localeCompare(b)),
      statuses: [...statuses].sort((a, b) => a.localeCompare(b)),
      bySystem: Object.fromEntries([...systemOptions].map(([system, options]) => [system, {
        categories: [...options.categories].sort((a, b) => a.localeCompare(b)),
        statuses: [...options.statuses].sort((a, b) => a.localeCompare(b)),
      }])) as Record<ConnectedSite, PivotFilterOptions>,
    },
  };
  if (isPercentageMeasure(query.measure)) {
    const share = (count: number | null, denominator: number) => count === null || denominator === 0 ? null : count / denominator * 100;
    const rawColumnTotals = result.columnTotals;
    result.rows = result.rows.map((row) => ({
      ...row,
      values: row.values.map((value, index) => share(value, query.measure === "percentageRow" ? row.total ?? 0
        : query.measure === "percentageColumn" ? rawColumnTotals[index] ?? 0 : records)),
      total: share(row.total, query.measure === "percentageRow" ? row.total ?? 0 : records),
    }));
    result.columnTotals = rawColumnTotals.map((value) => share(value, query.measure === "percentageColumn" ? value ?? 0 : records));
    result.total = records ? 100 : null;
  }
  return result;
}
