import { CONTROL_CONTACT_OFFSET, CONTROL_IMPACT_MS, controlImpactFrames } from "./assistant-motion";

// The registered operation happens at contact, not before the mascot lands.
export async function withControlImpact<T>(pose: HTMLElement | null, signal: AbortSignal, reduced: boolean, impact: () => Promise<T>, onAnimation?: (animation: Animation) => void): Promise<T> {
  if (signal.aborted) throw new Error("Action stopped");
  if (!pose || reduced) return impact();
  const scale = pose.getBoundingClientRect().width / Math.max(1, pose.offsetWidth);
  const animation = pose.animate(controlImpactFrames(scale), { duration: CONTROL_IMPACT_MS, easing: "linear", fill: "forwards" });
  onAnimation?.(animation);
  const cancel = () => animation.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, CONTROL_IMPACT_MS * CONTROL_CONTACT_OFFSET);
      const abort = () => { clearTimeout(timer); reject(new Error("Action stopped")); };
      signal.addEventListener("abort", abort, { once: true });
    });
    if (signal.aborted) throw new Error("Action stopped");
    return await impact();
  } finally {
    signal.removeEventListener("abort", cancel);
    if (signal.aborted) animation.cancel();
  }
}
