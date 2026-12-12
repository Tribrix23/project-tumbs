import type { ConnectedSite } from "@/lib/connected-site-admins";
import type { OperationSource } from "@/lib/operations-data";

export const EXECUTIVE_PERIODS = {
  "3": "Last 3 months",
  "6": "Last 6 months",
  "12": "Last 12 months",
  all: "All recorded dates",
} as const;

export type ExecutivePeriod = keyof typeof EXECUTIVE_PERIODS;

export type ExecutiveActivity = {
  count: number;
  undated: number;
  statuses: { label: string; count: number }[];
};

export type ExecutiveOverview = {
  asOf: string;
  months: { key: string; counts: Partial<Record<ConnectedSite, number>> }[];
  sources: OperationSource[];
  activity: Partial<Record<ConnectedSite, ExecutiveActivity>>;
  upcomingClubEvents: number | null;
  repairsCompleted: number | null;
};
