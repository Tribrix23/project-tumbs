export const repairStatuses = ["Pending", "Approved", "Assigned", "In Progress", "On Hold", "Completed", "Rejected"] as const;
export type RepairAnalyticsPeriod = "all" | "30" | "90";

export type RepairAnalytics = {
  total: number;
  pending: number;
  completed: number;
  months: { month: string; count: number }[];
  statuses: { label: string; count: number }[];
  categories: { label: string; count: number }[];
  priorities: { label: string; count: number }[];
};

export type RepairReport = {
  id: string;
  title: string;
  category: string | null;
  status: string | null;
  priority: string | null;
  location_text: string | null;
  building: string | null;
  floor: string | null;
  room_number: string | null;
  submitted_at: string | null;
  target_completion_date: string | null;
  archived: boolean;
};

export type RepairRegister = {
  reports: RepairReport[];
  total: number;
  pending: number;
  completed: number;
  matches: number;
  pageSize: number;
};
