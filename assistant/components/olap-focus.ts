import type { OlapFocus } from "../../lib/olap-focus";
import type { UIControl } from "../lib/admin-actions";
import { requestedOlapSystem } from "../lib/olap-demo";

export async function loadOlapFocus(question: string, controls: UIControl[], signal: AbortSignal, fetchFocus: typeof fetch = fetch) {
  const from = controls.find(control => control.id === "from")?.value ?? "";
  const to = controls.find(control => control.id === "to")?.value ?? "";
  const system = requestedOlapSystem(question) ?? "all";
  const response = await fetchFocus(`/api/faculty/olap?${new URLSearchParams({ focus: "1", system, from, to })}`, { cache: "no-store", signal });
  if (!response.ok) throw new Error("Vin could not compare the stored OLAP sources. I stopped instead of guessing a system.");
  const result = await response.json();
  const focus = result.focus;
  if (!focus || !["all", "maintenance", "equipment", "clubs"].includes(focus.system)
    || focus.from !== from || focus.to !== to || (system !== "all" && focus.system !== system)
    || typeof focus.reason !== "string" || focus.reason.length < 20 || focus.reason.length > 600
    || ![focus.category, focus.status].every(value => typeof value === "string" && value.length <= 500)
    || typeof result.comparison !== "string" || result.comparison.length > 2000) throw new Error("The stored-source comparison could not be verified.");
  return { focus: focus as OlapFocus, comparison: result.comparison as string,
    sourceMode: result.sourceMode === "warehouse-snapshot" ? "warehouse snapshot" : "current source data" };
}
