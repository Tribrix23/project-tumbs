export const REPORTS = {
  summary: {
    label: "Three-system analytics summary",
    description: "Metrics and separate breakdowns read from each Analytics tab, with source periods and read times. Inventory is current; participant targets are plans, not actual attendance.",
    columns: ["System", "Section", "Metric or group", "Value", "Unit", "Period", "Read at (UTC)"],
  },
  analytics: {
    label: "Performance analytics summary",
    description: "Record totals and separate status, category, and monthly breakdowns. Each breakdown counts the same filtered records; do not add sections together. Inventory and club directory counts are not included.",
    columns: ["System", "Breakdown", "Group", "Record count", "Club participant target", "Events with target"],
  },
  records: {
    label: "Operations records",
    description: "Individual records with their system, date, category, and status.",
    columns: ["System", "Record", "Group", "Date", "Category", "Status", "Club participant target"],
  },
  monthly: {
    label: "Monthly operations summary",
    description: "Record totals by system and month, with reported Club participant targets.",
    columns: ["System", "Month", "Record count", "Club participant target", "Events with target"],
  },
  audit: {
    label: "Audit activity",
    description: "Recent activity recorded by the application and connected systems.",
    columns: ["Date and time (UTC)", "Module", "Activity", "Actor", "Record", "Outcome", "Activity ID"],
  },
} as const;

export type ReportKind = keyof typeof REPORTS;
export type ReportCell = string | number | null;
export type ReportPreview = {
  rows: ReportCell[][];
  totalRows: number;
  sources: { label: string; status: "available" | "partial" | "not-connected" | "unavailable" }[];
};
