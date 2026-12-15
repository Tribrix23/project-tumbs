export const pivotMeasures = {
  records: "Record count",
  percentageTotal: "Share of filtered total (%)",
  percentageRow: "Share within each row (%)",
  percentageColumn: "Share within each column (%)",
  participantTarget: "Club event participant target",
} as const;

export type PivotMeasure = keyof typeof pivotMeasures;

export const pivotMeasureHelp: Record<PivotMeasure, string> = {
  records: "Counts matching repair reports, equipment requests and club events. A record is an entry, not a common amount of work or attendance.",
  percentageTotal: "Each cell is its record count divided by all records matching the applied filters and drill scope. The grand total is 100% when records exist.",
  percentageRow: "Each cell is its share of that row's records. Each nonempty row totals 100%. The footer recomputes shares across all matching records; percentages are not added together.",
  percentageColumn: "Each cell is its share of that column's records. Each nonempty column totals 100%. Row totals show shares of all matching records; percentages are not added together.",
  participantTarget: "Sums planned participant targets reported by club events. Targets are not actual attendance. Missing targets are not zero.",
};

export function isPercentageMeasure(measure: string) {
  return measure === "percentageTotal" || measure === "percentageRow" || measure === "percentageColumn";
}

export function pivotMeasureAllowed(system: string, measure: string) {
  return measure === "records" || isPercentageMeasure(measure)
    || (measure === "participantTarget" && (system === "all" || system === "clubs"));
}

// The aggregate API retains All + participantTarget for existing integrations;
// the UI offers that source-specific measure only on the Club Events source.
export function visiblePivotMeasures(system: string): PivotMeasure[] {
  return (Object.keys(pivotMeasures) as PivotMeasure[]).filter((measure) => measure !== "participantTarget" || system === "clubs");
}

export function formatPivotValue(value: number, measure: string) {
  const percent = isPercentageMeasure(measure);
  return new Intl.NumberFormat("en-PH", { maximumFractionDigits: percent ? 1 : 3 }).format(value) + (percent ? "%" : "");
}
