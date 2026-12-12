export const AUDIT_MODULES = [
  "Enrollment", "Administration", "Applications", "Course Faculty",
  "Club Event Facilitation", "Equipment Borrowing", "Maintenance and Repairs",
] as const;
export const AUDIT_ACTIVITY_LIMIT = 100;

export type AuditModule = typeof AUDIT_MODULES[number];
export type AuditOutcome = "Success" | "Denied" | "Failed" | "Recorded";

export type AuditEvent = {
  id: string;
  timestamp: string;
  module: AuditModule;
  actor: string | null;
  action: string;
  record: string;
  outcome: AuditOutcome;
};

export type AuditFeed = {
  events: AuditEvent[];
  sources: { module: AuditModule; status: "available" | "partial" | "not-connected" | "unavailable" }[];
};
