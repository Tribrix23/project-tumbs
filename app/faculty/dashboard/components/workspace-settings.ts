import { EXECUTIVE_PERIODS } from "@/lib/executive-overview";

export const SETTING_CHOICES = {
  startPage: {
    "Executive Dashboard": "Executive Dashboard",
    "School Management": "School Management",
    "User Management": "User Management",
    "Audit Logs": "Audit Logs",
    "System Settings": "System Settings",
  },
  sidebar: { responsive: "Automatic", collapsed: "Collapsed", expanded: "Expanded" },
  directory: { faculty: "Faculty", applicants: "Non-faculty", sites: "Connected site admins" },
  density: { comfortable: "Comfortable", compact: "Compact" },
  executivePeriod: EXECUTIVE_PERIODS,
  executiveMetric: { requests: "Repairs", equipmentLoans: "Equipment", eventAttendance: "Club events" },
  auditTimeZone: { "Asia/Manila": "Philippine Time (UTC+8)", UTC: "Coordinated Universal Time (UTC)" },
  auditOrder: { newest: "Newest first", oldest: "Oldest first" },
  auditClock: { "12h": "12-hour (AM/PM)", "24h": "24-hour" },
  auditOutcome: { all: "All outcomes", Success: "Success", Denied: "Denied", Failed: "Failed", Recorded: "Recorded" },
} as const;

export type ChoiceSetting = keyof typeof SETTING_CHOICES;
export type ToggleSetting = "reduceMotion" | "confirmLogout" | "showCompletedRepairs" | "showAuditIds";
export type WorkspaceSettings = {
  [Key in ChoiceSetting]: Extract<keyof (typeof SETTING_CHOICES)[Key], string>;
} & Record<ToggleSetting, boolean>;

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  startPage: "Executive Dashboard",
  sidebar: "responsive",
  directory: "faculty",
  density: "comfortable",
  executivePeriod: "6",
  executiveMetric: "requests",
  auditTimeZone: "Asia/Manila",
  auditOrder: "newest",
  auditClock: "12h",
  auditOutcome: "all",
  reduceMotion: false,
  confirmLogout: true,
  showCompletedRepairs: true,
  showAuditIds: true,
};

function storageKey(account: string) {
  return `jdjs_super_admin_test_settings:${account.trim().toLowerCase()}`;
}

export function readWorkspaceSettings(account: string): WorkspaceSettings {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(storageKey(account)) ?? "null") as Record<string, unknown> | null;
    const settings = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof WorkspaceSettings)[]) {
      const value = saved?.[key] ?? (key === "showCompletedRepairs" ? saved?.showRepairSpend : undefined);
      const valid = key in SETTING_CHOICES
        ? typeof value === "string" && Object.hasOwn(SETTING_CHOICES[key as ChoiceSetting], value)
        : typeof value === "boolean";
      if (valid) Object.assign(settings, { [key]: value });
    }
    return settings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveWorkspaceSettings(account: string, settings: WorkspaceSettings) {
  window.sessionStorage.setItem(storageKey(account), JSON.stringify(settings));
}

export function readWorkspaceModule(account: string): string | null {
  try {
    return window.sessionStorage.getItem(`${storageKey(account)}:module`);
  } catch {
    return null;
  }
}

export function saveWorkspaceModule(account: string, module: string) {
  try {
    window.sessionStorage.setItem(`${storageKey(account)}:module`, module);
  } catch {
    // Navigation still works when browser storage is blocked or full.
  }
}

export function clearWorkspaceSettings(account: string) {
  try {
    window.sessionStorage.removeItem(storageKey(account));
    window.sessionStorage.removeItem(`${storageKey(account)}:module`);
  } catch {
    // Logout can still complete when browser storage is unavailable.
  }
}
