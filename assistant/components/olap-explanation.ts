import type { AdminView } from "../lib/admin-data-context";
import { planGuidedTour, type TourStep } from "../lib/guided-tours";
import { narratedTour } from "../lib/tour-narration";
import { readChatEvents, type ChatEvent } from "../lib/chat-stream";
import type { OlapDemoResult } from "../lib/olap-demo";
import { formatPivotValue, isPercentageMeasure, pivotMeasures, type PivotMeasure } from "../../lib/pivot-measures";

export async function loadOlapExplanation(view: AdminView | null, signal: AbortSignal, fetchReply: typeof fetch = fetch): Promise<TourStep> {
  const steps = planGuidedTour("OLAP Explorer", "explain the results");
  const response = await fetchReply("/api/faculty/assistant", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ module: "OLAP Explorer", tour: true, view: view?.module === "OLAP Explorer" ? view : null,
      messages: [{ role: "user", content: "Explain the results" }] }), signal });
  if (!response.ok || !response.body) throw new Error("The result explanation could not load.");
  let answer = "", complete = false;
  let context: Extract<ChatEvent, { type: "context" }> | null = null;
  for await (const event of readChatEvents(response.body)) {
    if (event.type === "context") context = event;
    else if (event.type === "token") { answer += event.text; if (answer.length > 24000) throw new Error("Result explanation too long."); }
    else if (event.type === "error") throw new Error("The result explanation was interrupted.");
    else if (event.type === "done") { complete = !event.truncated; break; }
  }
  if (!complete || !context || context.module !== "OLAP Explorer") throw new Error("Incomplete result explanation.");
  return narratedTour(steps, answer, context.status === "available"
    ? `Updated ${context.sourceMode === "warehouse-snapshot" ? "warehouse results" : "results"} read at ${new Date(context.fetchedAt).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila" })} PHT`
    : "AI result data is unavailable; check the displayed query before relying on figures.")[0];
}

export function fallbackOlapExplanation(result: OlapDemoResult): TourStep {
  const step = planGuidedTour("OLAP Explorer", "explain the results")[0];
  const groups = `Rows group by ${result.query.rows}; columns group by ${result.query.columns === "none" ? "no additional dimension" : result.query.columns}.`;
  const text = result.records === 0
    ? "This applied pivot returned no matching records. There are no figures here to compare, swap meaningfully or drill into. The selected filters describe an empty result, not a failure to run the pivot."
    : `This applied pivot contains ${result.records} matching records. ${result.total === null ? "The selected measure has no applicable total." : `The grand total for the selected measure is ${formatPivotValue(result.total, result.query.measure)}.`} ${groups} These figures describe the current applied result; they do not establish a cause or predict future activity.`;
  return { ...step, text, evidence: "AI explanation unavailable. These figures come from the applied pivot result." };
}

// Numerical statements are composed from the exact rendered pivot rather than
// trusting the model to align parallel column/value arrays. AI may contribute
// a short non-numerical reading suggestion, never replace these labelled facts.
export function groundOlapExplanation(step: TourStep, result: OlapDemoResult): TourStep {
  if (result.records === 0) return { ...step, text: "This applied pivot returned no matching records. There are no figures here to compare, swap meaningfully or drill into. These selections describe an empty result. Broaden the filters before exploring further." };
  const parts = [`The applied pivot contains ${result.records} matching records.`,
    result.total === null ? "The selected measure has no applicable total." : `${pivotMeasures[result.query.measure as PivotMeasure] ?? "Selected measure"} total: ${formatPivotValue(result.total, result.query.measure)}.`];
  for (const [name, group] of [["row", result.largestRow], ["column", result.largestColumn]] as const) {
    if ((name === "row" && result.query.measure === "percentageRow") || (name === "column" && result.query.measure === "percentageColumn")) continue;
    if (group && group.label && group.label.length <= 80 && group.label.split(/\s+/).length <= 12 && Number.isFinite(group.total) && group.total >= 0) parts.push(`The largest ${name} is ${group.label}, with ${formatPivotValue(group.total, result.query.measure)}.`);
  }
  parts.push(`Rows group by ${result.query.rows}; columns group by ${result.query.columns === "none" ? "no additional dimension" : result.query.columns}.`);
  if (isPercentageMeasure(result.query.measure)) parts.push("Percentage totals are recomputed from record counts, not added from the displayed percentages.");
  const suggestion = step.text.split(/(?<=[.!?])\s+/).find((sentence) => /^(?:Use|Review|Compare|Inspect|Check|Consider)\b/i.test(sentence)
    && !/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|largest|most|dominant|only|increase|decrease|rise|caused|because|bottleneck|efficiency|workload|attendance)\b/i.test(sentence)
    && sentence.split(/\s+/).length <= 25);
  if (suggestion) parts.push(suggestion);
  return { ...step, text: parts.join(" ") };
}

export async function explainUpdatedPivot(options: {
  view: AdminView | null;
  readResult: () => OlapDemoResult;
  signal: AbortSignal;
  present: (step: TourStep) => Promise<boolean>;
  load?: typeof loadOlapExplanation;
}) {
  let step: TourStep;
  try { step = await (options.load ?? loadOlapExplanation)(options.view, AbortSignal.any([options.signal, AbortSignal.timeout(45_000)])); }
  catch {
    if (options.signal.aborted) throw new Error("OLAP explanation stopped.");
    step = fallbackOlapExplanation(options.readResult());
  }
  if (options.signal.aborted) throw new Error("OLAP explanation stopped.");
  // Do not resolve the next generator step until this result has been read or
  // spoken. A narration failure leaves the presenter open for Retry/Continue.
  if (!await options.present(groundOlapExplanation(step, options.readResult())) || options.signal.aborted) throw new Error("Stopped while explaining the updated pivot. Your completed view changes were kept.");
}
