"use client";

import { useEffect, useState } from "react";

export const MISSED_COURSE_DEADLINE = "You haven’t submitted your test on time. Contact Admissions Faculty.";

export function useDeadlinePassed(deadline: string | undefined) {
  const [now, setNow] = useState(() => Date.now());
  const deadlineTime = deadline ? new Date(deadline).getTime() : NaN;

  useEffect(() => {
    if (!Number.isFinite(deadlineTime)) return;
    let timer: number;
    function schedule() {
      const remaining = deadlineTime - Date.now();
      timer = window.setTimeout(remaining > 2147483647 ? schedule : () => setNow(Date.now()),
        Math.max(0, Math.min(remaining, 2147483647)));
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, [deadlineTime]);

  return Number.isFinite(deadlineTime) && now >= deadlineTime;
}
