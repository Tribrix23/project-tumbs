export const REPORTING_YEAR = 2026;

export const REPORTING_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export interface OperationsMonth {
  month: number;
  repairsCompleted: number;
  repairsInProgress: number;
  repairsOpen: number;
  repairSpend: number;
  equipmentLoans: number;
  eventAttendance: number;
}

// Deterministic demonstration data for JDJS University's single campus.
const MONTHLY_ACTIVITY = [
  [29, 105, 170], [34, 131, 220], [37, 147, 290], [28, 119, 205],
  [32, 128, 240], [25, 103, 180], [38, 151, 315], [43, 174, 390],
  [40, 163, 355], [47, 192, 445], [45, 185, 405], [52, 207, 490],
] as const;

export const EXECUTIVE_TEST_DATA: OperationsMonth[] = MONTHLY_ACTIVITY.map(
  ([repairRequests, loans, attendance], month) => {
    const repairsInProgress = Math.round(repairRequests * (0.13 + (month % 3) * 0.015));
    const repairsOpen = Math.round(repairRequests * (0.08 + (month % 4) * 0.012));
    const repairsCompleted = repairRequests - repairsInProgress - repairsOpen;

    return {
      month,
      repairsCompleted,
      repairsInProgress,
      repairsOpen,
      repairSpend: repairsCompleted * (1120 + (month % 4) * 85),
      equipmentLoans: loans + (month % 4) * 5,
      eventAttendance: attendance + (month % 3) * 12,
    };
  }
);

export type AuditOutcome = "Success" | "Denied" | "Failed";
type AuditEvent = {
  id: string;
  timestamp: string;
  actor: string;
  module: string;
  action: string;
  record: string;
  outcome: AuditOutcome;
};

const AUDIT_ACTIVITY = [
  ["12-11T09:14", "Super Administrator", "User Management", "Created faculty account", "BS Information Technology faculty", "Success"],
  ["12-11T08:52", "Equipment Coordinator", "Equipment Borrowing", "Approved loan", "Loan EQ-0142 · Projector and HDMI kit", "Success"],
  ["12-11T08:39", "Facilities Coordinator", "Maintenance and Repairs", "Assigned work order", "Work order MR-0261 · Laboratory air conditioning", "Success"],
  ["12-11T08:15", "Student Affairs", "Club Event Facilitation", "Approved venue request", "Leadership workshop · Multipurpose hall", "Success"],
  ["12-11T07:55", "Course Faculty", "User Management", "Attempted to open user directory", "Super Administrator directory", "Denied"],
  ["12-10T16:40", "Super Administrator", "School Management", "Updated room capacity", "BA-201 · Architecture Design Studio", "Success"],
  ["12-10T15:25", "Reporting Service", "ETL Monitoring", "Imported repair records", "Daily maintenance import", "Success"],
  ["12-10T14:02", "Equipment Coordinator", "Equipment Borrowing", "Checked in equipment", "Loan EQ-0138 · DSLR camera", "Success"],
  ["12-10T11:46", "Student Affairs", "Club Event Facilitation", "Rescheduled event", "Debate society orientation", "Success"],
  ["12-10T10:17", "Facilities Coordinator", "Maintenance and Repairs", "Closed work order", "Work order MR-0257 · Library lighting", "Success"],
  ["12-10T09:00", "Reporting Service", "ETL Monitoring", "Import interrupted", "Daily equipment import · Source timed out", "Failed"],
  ["12-09T16:33", "Super Administrator", "Roles and Permissions", "Granted site administrator access", "Club Event Facilitation", "Success"],
  ["12-09T15:21", "Equipment Coordinator", "Equipment Borrowing", "Marked loan overdue", "Loan EQ-0132 · Wireless microphone", "Success"],
  ["12-09T13:57", "Student Affairs", "Club Event Facilitation", "Added venue booking", "Math educators' forum", "Success"],
  ["12-09T11:45", "Facilities Coordinator", "Maintenance and Repairs", "Updated work order priority", "Work order MR-0248 · Water leak", "Success"],
  ["12-09T10:04", "Super Administrator", "School Management", "Updated building record", "Research and Innovation Center", "Success"],
  ["12-09T08:12", "Connected Site Admin", "Roles and Permissions", "Requested access to another site", "Equipment Borrowing", "Denied"],
  ["12-08T16:10", "Super Administrator", "User Management", "Disabled faculty account", "Sample faculty account", "Success"],
  ["12-08T14:32", "Reporting Service", "ETL Monitoring", "Imported event activity", "Daily club event import", "Success"],
  ["12-08T13:29", "Student Affairs", "Club Event Facilitation", "Closed event report", "Campus volunteer orientation", "Success"],
  ["12-08T11:08", "Equipment Coordinator", "Equipment Borrowing", "Recorded equipment condition", "Loan EQ-0129 · Audio mixer", "Success"],
  ["12-08T09:28", "Facilities Coordinator", "Maintenance and Repairs", "Submitted work order", "Work order MR-0239 · Office door lock", "Success"],
] as const satisfies readonly (readonly [string, string, string, string, string, AuditOutcome])[];

export const AUDIT_TEST_DATA: AuditEvent[] = AUDIT_ACTIVITY.map(
  ([timestamp, actor, module, action, record, outcome], index) => ({
    id: `AUD-${String(AUDIT_ACTIVITY.length - index).padStart(4, "0")}`,
    timestamp: `${REPORTING_YEAR}-${timestamp}:00+08:00`,
    actor, module, action, record, outcome,
  }),
);
