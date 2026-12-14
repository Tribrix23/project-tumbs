import type { TourStep } from "./guided-tours";

// AI supplies prose only. Application-owned IDs, order, titles and targets stay fixed.
export function narratedTour(steps: TourStep[], answer: string, evidence: string): TourStep[] {
  const cleaned = answer.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const parsed: unknown = JSON.parse(cleaned);
  if (!Array.isArray(parsed) || parsed.length !== steps.length) throw new Error("Incomplete walkthrough");
  return steps.map((step, index) => {
    const item = parsed[index];
    if (!item || typeof item !== "object" || item.id !== step.id || typeof item.text !== "string"
      || item.text.trim().length < 20 || item.text.length > 1200 || item.text.trim().split(/\s+/).length > 110) throw new Error("Invalid walkthrough");
    return { ...step, text: item.text.trim(), evidence };
  });
}
