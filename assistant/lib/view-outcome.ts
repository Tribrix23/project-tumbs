import type { SuperAdminModule } from "./super-admin-navigation";
import type { AdminUIAction } from "./admin-actions";

export type ViewOutcome = { state: "ready" | "empty" | "loading" | "error" | "unavailable"; count: number | null };
export function actionUpdatesResults(moduleName: SuperAdminModule, action: AdminUIAction) {
  if (action.kind === "navigate") return true;
  const triggers: Partial<Record<SuperAdminModule, string[]>> = {
    "OLAP Explorer": ["apply", "drill", "rollup"],
    "Executive Dashboard": ["period", "metric-requests", "metric-equipmentLoans", "metric-eventAttendance"],
    "Performance Analytics": ["scope", "period", "source-club", "source-equipment", "source-maintenance", "refresh"],
    "Data Warehouse": ["system", "search", "next", "previous"],
    "Club Event Facilitation": ["scope", "search", "next", "previous"],
    "Equipment Borrowing": ["view-requests", "view-inventory", "searchApply", "next", "previous"],
    "Maintenance and Repairs": ["status", "searchApply", "next", "previous"],
    "Reports and Exports": ["apply"],
  };
  return action.kind !== "scroll" && !!triggers[moduleName]?.includes(action.target);
}

export function parseViewOutcome(raw: string | null | undefined): ViewOutcome | null {
  if (!raw) return null;
  const value = JSON.parse(raw);
  if (!value || !["ready", "empty", "loading", "error", "unavailable"].includes(value.state)
    || (value.count !== null && (!Number.isSafeInteger(value.count) || value.count < 0))
    || (value.state === "empty" && value.count !== 0) || (value.state === "ready" && !(value.count > 0))) throw new Error("The current view result could not be verified.");
  return value;
}
