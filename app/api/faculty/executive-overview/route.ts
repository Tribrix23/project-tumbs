import { NextResponse } from "next/server";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { EXECUTIVE_PERIODS, type ExecutiveOverview, type ExecutivePeriod } from "@/lib/executive-overview";
import { isOperationDate } from "@/lib/operations-data";
import { loadOperationSources } from "@/lib/operations-sources";

const headers = { "Cache-Control": "private, no-store" };
const manilaDate = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Manila",
});

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

function monthWindow(today: string, period: number) {
  const base = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  return Array.from({ length: period }, (_, index) => {
    const month = new Date(base);
    month.setUTCMonth(base.getUTCMonth() + index - period + 1);
    return month.toISOString().slice(0, 7);
  });
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to view the Executive Dashboard.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("The Executive Dashboard requires an active Super Administrator account with a personal password.", 403);
    }

    const period = new URL(request.url).searchParams.get("period") ?? "6";
    if (!Object.hasOwn(EXECUTIVE_PERIODS, period)) return fail("Choose a valid reporting period.", 400);
    const selection = period as ExecutivePeriod;
    const asOf = manilaDate.format(new Date());
    const months = new Map<string, ExecutiveOverview["months"][number]["counts"]>();
    for (const month of selection === "all" ? [] : monthWindow(asOf, Number(selection))) months.set(month, {});
    const startDate = selection === "all" ? null : `${months.keys().next().value}-01`;
    const reads = await loadOperationSources(request.signal);
    const activity: ExecutiveOverview["activity"] = {};
    let upcomingClubEvents: number | null = null;
    let repairsCompleted: number | null = null;

    for (const { source, records } of reads) {
      if (source.status !== "connected") continue;
      const { system } = source;
      const statuses = new Map<string, number>();
      let count = 0;
      let undated = 0;
      if (system === "clubs") upcomingClubEvents = 0;
      if (system === "maintenance") {
        repairsCompleted = records.filter(({ completedDate }) => completedDate &&
          isOperationDate(completedDate) && completedDate <= asOf && (!startDate || completedDate >= startDate)).length;
      }

      for (const record of records) {
        const date = record.date && isOperationDate(record.date) ? record.date : null;
        if (system === "clubs" && date && date > asOf) upcomingClubEvents = (upcomingClubEvents ?? 0) + 1;
        if (startDate && (!date || date < startDate || date > asOf)) continue;

        count++;
        if (date) {
          const month = date.slice(0, 7);
          const counts = months.get(month) ?? {};
          counts[system] = (counts[system] ?? 0) + 1;
          months.set(month, counts);
        } else {
          undated++;
        }

        const words = record.status?.trim().replace(/[_-]+/g, " ").toLowerCase() || "unspecified";
        const label = words.charAt(0).toUpperCase() + words.slice(1);
        statuses.set(label, (statuses.get(label) ?? 0) + 1);
      }

      activity[system] = {
        count, undated,
        statuses: [...statuses].map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      };
    }

    return NextResponse.json({
      asOf, activity, upcomingClubEvents, repairsCompleted,
      sources: reads.map(({ source }) => source),
      months: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([key, counts]) => ({ key, counts })),
    } satisfies ExecutiveOverview, { headers });
  } catch {
    return fail("The Executive Dashboard could not load live data. Try refreshing.", 503);
  }
}
