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
