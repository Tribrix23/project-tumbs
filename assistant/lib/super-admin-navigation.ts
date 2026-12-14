export const SUPER_ADMIN_MODULES = [
  "Executive Dashboard", "School Management", "User Management", "Roles and Permissions",
  "Maintenance and Repairs", "Equipment Borrowing", "Club Event Facilitation",
  "Performance Analytics", "OLAP Explorer", "Data Warehouse", "ETL Monitoring",
  "Reports and Exports", "Audit Logs", "System Settings",
] as const;

export type SuperAdminModule = (typeof SUPER_ADMIN_MODULES)[number];

export function isSuperAdminModule(value: unknown): value is SuperAdminModule {
  return typeof value === "string" && SUPER_ADMIN_MODULES.some((label) => label === value);
}

const destinations: [SuperAdminModule, RegExp][] = [
  ["Executive Dashboard", /\b(?:executive(?: dashboard)?|overview|dashboard|home)\b/i],
  ["School Management", /\b(?:school management|school settings)\b/i],
  ["User Management", /\b(?:user management|users|user accounts)\b/i],
  ["Roles and Permissions", /\b(?:roles?(?: and permissions?)?|permissions?)\b/i],
  ["Maintenance and Repairs", /\b(?:maintenance(?: and repairs)?|repairs?)\b/i],
  ["Equipment Borrowing", /\b(?:equipment(?: borrowing)?|borrowing)\b/i],
  ["Club Event Facilitation", /\b(?:club events?(?: facilitation)?|clubs?)\b/i],
  ["Performance Analytics", /\bperformance(?: analytics)?\b/i],
  ["OLAP Explorer", /\b(?:olap(?: explorer)?|pivot(?: explorer)?)\b/i],
  ["Data Warehouse", /\b(?:data warehouse|warehouse)\b/i],
  ["ETL Monitoring", /\b(?:etl(?: monitoring)?|import history|automatic imports)\b/i],
  ["Reports and Exports", /\b(?:reports?(?: and exports?)?|exports?)\b/i],
  ["Audit Logs", /\b(?:audit(?: logs?)?|activity logs?)\b/i],
  ["System Settings", /\b(?:system settings|workspace settings|settings)\b/i],
];

// Navigation is resolved from a direct user request, never from model-generated
// URLs or prose. The model cannot authorize record mutations or arbitrary links.
export function requestedAdminNavigation(messages: readonly { role: string; content: string }[]): SuperAdminModule | null {
  const latest = messages[messages.length - 1];
  if (latest?.role !== "user") return null;
  let text = latest.content.trim();
  if (/^(?:yes|yes please|sure|go ahead|please do|okay|ok)[.!]?$/i.test(text)) {
    const previous = messages[messages.length - 2];
    if (previous?.role !== "assistant" || !/\b(?:would you like me to|shall I|should I)\s+(?:open|show|switch|navigate|take)\b/i.test(previous.content)) return null;
    text = previous.content;
  } else {
    if (!/^(?:(?:hi|hey|hello|vin)[,!\s]+)?(?:(?:please|kindly)\s+)?(?:(?:can|could|would|will)\s+you\s+|i (?:want|need) you to\s+)?(?:(?:please|kindly)\s+)?(?:open|go (?:to|into)|take me to|bring me to|switch(?: over| tabs?)? to|change(?: the)?(?: tab| section| page)? to|navigate to|show me|show the)\b/i.test(text)) return null;
    if (/\b(?:show me|show the)\s+(?:how|why|what|when|whether)\b/i.test(text)) return null;
  }
  if (/\b(?:don'?t|do not|never|cancel|stop|hypothetical|suppose|imagine)\b/i.test(text)) return null;
  if (/\bif\b/i.test(text) && !/\bif possible\b/i.test(text)) return null;
  const destinationText = text.split(/\b(?:and|then)\s+(?:explain|describe|tell me|show me how)\b/i)[0];
  let matches = destinations.filter(([, pattern]) => pattern.test(destinationText)).map(([label]) => label);
  // These generic aliases must not make specific section names ambiguous.
  if (matches.includes("System Settings") && matches.includes("School Management") && !/\bsystem settings\b/i.test(text)) matches = matches.filter((label) => label !== "System Settings");
  if (matches.includes("Executive Dashboard") && matches.length > 1 && !/\bexecutive\b/i.test(text)) matches = matches.filter((label) => label !== "Executive Dashboard");
  if (!matches.length && /\banalytics\b/i.test(destinationText)) return "Performance Analytics";
  return matches.length === 1 ? matches[0] : null;
}
