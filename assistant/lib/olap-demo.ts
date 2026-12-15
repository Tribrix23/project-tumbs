import { validateActions, type AdminUIAction, type UIControl } from "./admin-actions";
import { statusAttention, type OlapFocus } from "../../lib/olap-focus";

export type OlapDemoResult = { query: Record<string, string>; records: number; total: number | null; availableStatuses?: string[]; largestRow?: { label: string; total: number }; largestColumn?: { label: string; total: number } };

export function requestsOlapDemo(question: string) {
  const text = question.trim().replace(/^[“"]|[”"]$/g, "").toLowerCase();
  if (/\b(?:don't|don’t|do not|never|stop|cancel|how|why|what|unit|npm|hypothetical)\b/.test(text)) return false;
  return /^(?:(?:please|can you|could you|vin)[, ]+)*(?:(?:test|demo|demonstrate|try out|exercise)\b|(?:i mean|i meant)\s+(?:test|demo)\b)/.test(text);
}

export function requestedOlapSystem(question: string) {
  const matches = ([ ["maintenance", /\b(?:maintenance|repairs?)\b/i], ["equipment", /\b(?:equipment|borrowing)\b/i], ["clubs", /\b(?:clubs?|events?)\b/i] ] as const)
    .filter(([, pattern]) => pattern.test(question));
  return matches.length === 1 ? matches[0][0] : undefined;
}

// Application-owned recipe, not model-generated JavaScript. Each resumed step
// reads the newly rendered options, so category/status choices cannot go stale
// after changing system. Only read-only OLAP controls are available here.
export async function* olapDemoActions(readControls: () => UIControl[], readResult: () => OlapDemoResult, signal: AbortSignal, report: (text: string) => void, focus?: OlapFocus): AsyncGenerator<AdminUIAction> {
  const action = (kind: AdminUIAction["kind"], target: string, value: string | undefined, say: string) => {
    if (signal.aborted) throw new Error("OLAP demo stopped.");
    const result = validateActions("OLAP Explorer", [{ kind, target, value, say }], readControls());
    if (!result.length) throw new Error(`The OLAP demo cannot use ${target} in the current view. Your completed selections were kept.`);
    return result[0];
  };
  const select = (id: string, value: string, say: string) => action("select", id, value, say);
  const click = (id: string, say: string) => action("click", id, undefined, say);
  const apply = () => click("apply", "I’ll run the pivot and check the updated results.");
  const check = (expected: Record<string, string>) => {
    const result = readResult();
    if (Object.entries(expected).some(([key, value]) => result.query[key] !== value
      && !(key === "path" && value === "" && result.query[key] === "[]"))) throw new Error("The pivot did not apply the expected demo selections. Check the current results before continuing.");
    return result;
  };
  const systemControl = readControls().find(({ id }) => id === "system");
  const system = focus?.system ?? systemControl?.value ?? "all";
  const from = focus?.from ?? readControls().find(control => control.id === "from")?.value ?? "";
  const to = focus?.to ?? readControls().find(control => control.id === "to")?.value ?? "";
  yield select("system", system, focus?.reason ?? "I’ll keep the current source selection for this comparison.");
  yield select("measure", "records", "I’ll count records, which applies to this source.");
  yield select("rows", "month", "I’ll group the records by month for this demonstration.");
  yield select("columns", "status", "I’ll compare the recorded statuses across those months.");
  for (const [id, value] of [["from", from], ["to", to]]) yield action("input", id, value, `I’ll keep the ${id} date ${value || "unrestricted"} so this comparison uses the selected period.`);
  yield apply();
  const baseline = check({ system, measure: "records", rows: "month", columns: "status", category: "", status: "", from, to, path: "" });
  if (baseline.total !== baseline.records) throw new Error("The record-count total does not match the baseline record count.");
  report(`Slice: ${baseline.records} records, with a matching grand total.`);
  if (baseline.records === 0) {
    report("No records are available for this source. Stopped here; there is no data to dice, swap or drill into.");
    return;
  }

  const categoryOptions = readControls().find(({ id }) => id === "category")?.options;
  let category = categoryOptions?.find(({ value, disabled }) => value && !disabled && value === focus?.category)?.value
    ?? categoryOptions?.find(({ value, disabled }) => value && !disabled)?.value;
  let status: string | undefined;
  let diced = baseline;
  if (category) {
    yield select("category", category, `I’ll narrow the category to ${category} and check its actual results.`);
    yield apply();
    diced = check({ system, measure: "records", category, status: "" });
  }
  // Choose a status observed in this category's freshly applied results,
  // rather than a source-wide option that might make the combination empty.
  if (diced.records > 0) {
    const options = readControls().find(({ id }) => id === "status")?.options?.filter(({ value, disabled }) => value && !disabled && diced.availableStatuses?.includes(value)) ?? [];
    status = options.find(option => option.value === focus?.status)?.value
      ?? options.sort((a, b) => statusAttention(b.value) - statusAttention(a.value))[0]?.value;
  }
  if (status) {
    yield select("status", status, `I’ll select ${status}, which is present in the updated results.`);
    yield apply();
    diced = check({ system, measure: "records", category: category ?? "", status });
  }
  if (diced.records > baseline.records || diced.total !== diced.records) throw new Error("The filtered record-count result is inconsistent with its baseline.");
  report(category || status ? `Dice: ${diced.records} matching records${diced.records === 0 ? "; this filter combination has no matches" : ""}.` : "Dice skipped: no category or status options are available.");
  if (diced.records === 0) {
    if (category) yield select("category", "", "No records matched. I’ll clear the demo category filter once.");
    if (status) yield select("status", "", "I’ll clear the demo status filter before checking again.");
    yield apply();
    category = undefined; status = undefined;
    diced = check({ system, category: "", status: "", rows: "month", columns: "status" });
    if (diced.records === 0) { report("Still no records after clearing demo filters. Stopped; no swaps or drill-downs were attempted."); return; }
    report(`Clearing the demo filters restored ${diced.records} records. Continuing with that nonempty result.`);
  }
  yield click("swap", "I’ll swap rows and columns to demonstrate a pivot.");
  yield apply();
  const swapped = check({ rows: "status", columns: "month" });
  if (swapped.total !== diced.total || swapped.records !== diced.records) throw new Error("Swapping dimensions changed the record total unexpectedly.");
  report("Pivot: swapping dimensions preserved the record total.");
  yield click("swap", "I’ll restore Month rows before exploring the hierarchy.");
  if (category) yield select("category", "", "I’ll clear the category filter before the hierarchy demonstration.");
  if (status) yield select("status", "", "I’ll clear the status filter to restore the source baseline.");
  yield apply();
  const restored = check({ rows: "month", columns: "status", category: "", status: "", path: "" });
  if (restored.records === 0) { report("The source is now empty. Stopped before drill-down and roll-up."); return; }
  if (restored.records !== baseline.records) throw new Error("The restored source count changed during the demo. Refresh and check for a newer snapshot.");
  if (readControls().some(({ id, disabled }) => id === "drill" && !disabled)) {
    yield click("drill", "I’ll open the first dated month to drill down into its days.");
    const drilled = check({ rows: "day" });
    if (drilled.records === 0) { report("The drilled view is empty. Stopped here instead of continuing to more hierarchy actions."); return; }
    if (drilled.query.path === "" || drilled.records > restored.records) throw new Error("The drill-down did not produce the expected scoped daily view.");
    report(`Drill-down: ${drilled.records} records in the selected month.`);
    yield click("rollup", "I’ll roll back up to the monthly source view.");
    const rolled = check({ rows: "month", path: "" });
    if (rolled.records !== baseline.records || rolled.total !== baseline.total) throw new Error("Roll-up did not restore the baseline totals.");
    report("Roll-up: restored the baseline totals.");
  } else report("Drill-down and roll-up skipped: no dated row is available.");
}
