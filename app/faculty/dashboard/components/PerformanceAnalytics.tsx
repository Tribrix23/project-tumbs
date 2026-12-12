"use client";

import { useEffect, useState } from "react";
import type { ClubAnalytics } from "@/lib/club-events";

type Scope = "all" | "upcoming" | "past";
type Breakdown = { label: string; count: number };
type AnalyticsResult = { data: ClubAnalytics } | { error: string };

const numbers = new Intl.NumberFormat("en-PH");
const months = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const panel = "min-w-0 rounded-xl border border-[#132337]/10 bg-white";
const control = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";

function ActivityBreakdown({ items, scale, accent, emptyMessage = "No records match this date range." }: {
  items: Breakdown[]; scale: number; accent: string; emptyMessage?: string;
}) {
  if (!items.length) return <p className="text-sm text-slate-600">{emptyMessage}</p>;

  return (
    <ul className="space-y-3">
      {items.map(({ label, count }) => (
        <li key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm">
          <span className="font-medium wrap-anywhere">{label}</span>
          <span className="font-semibold tabular-nums">{numbers.format(count)}</span>
          <div aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className={`h-full rounded-full ${accent}`} style={{ width: `${count / scale * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ChartSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
      <div className="h-4 w-5/6 rounded bg-slate-100" />
      <div className="h-4 w-2/3 rounded bg-slate-100" />
      <div className="h-4 w-3/4 rounded bg-slate-100" />
    </div>
  );
}

export function PerformanceAnalytics() {
  const [query, setQuery] = useState<{ scope: Scope }>({ scope: "all" });
  const [result, setResult] = useState<{ query: typeof query; value: AnalyticsResult } | null>(null);
  const current = result?.query === query ? result.value : null;
  const data = current && "data" in current ? current.data : null;
  const error = current && "error" in current ? current.error : null;

  useEffect(() => {
    const controller = new AbortController();
    async function loadAnalytics() {
      try {
        const response = await fetch(`/api/faculty/club-events?view=analytics&scope=${query.scope}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json();
        const value = response.ok ? { data: payload as ClubAnalytics }
          : { error: typeof payload?.error === "string" ? payload.error : "Club analytics are unavailable." };
        if (!controller.signal.aborted) setResult({ query, value });
      } catch {
        if (!controller.signal.aborted) {
          setResult({ query, value: { error: "Club analytics could not be loaded. Try refreshing." } });
        }
      }
    }
    void loadAnalytics();
    return () => controller.abort();
  }, [query]);

  const targetReports = data?.eventsWithTarget ?? 0;
  const metrics = [
    { label: "Event records", value: data?.eventCount },
    { label: "Club records", value: data?.clubCount, detail: "Across all dates" },
    {
      label: "Participant target", value: targetReports ? data?.participantTarget : undefined,
      detail: targetReports ? `Reported by ${numbers.format(targetReports)} ${targetReports === 1 ? "event" : "events"}`
        : data && "No targets reported",
    },
  ];
  const monthlyActivity = data?.months.map(({ month, count }) => ({
    label: months.format(new Date(`${month}-01T00:00:00Z`)),
    count,
  })) ?? [];

  return (
    <section aria-labelledby="performance-content-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="performance-content-heading" className="font-serif text-2xl font-semibold sm:text-3xl">
            Club event activity
          </h2>
          <p className="mt-1 text-sm text-slate-600">Live data from Club Event Facilitation</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Event date
            <select className={control} value={query.scope} onChange={(event) => setQuery({ scope: event.currentTarget.value as Scope })}>
              <option value="all">All dates</option>
              <option value="upcoming">Today and later</option>
              <option value="past">Past dates</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => setQuery({ scope: query.scope })}
            disabled={!current}
            className={`${control} cursor-pointer font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50`}
          >
            Refresh analytics
          </button>
        </div>
      </div>

      <dl aria-busy={!current} className={`${panel} grid divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0`}>
        {metrics.map(({ label, value, detail }) => (
          <div key={label} className="min-w-0 px-4 py-3.5 sm:px-5">
            <dt className="text-sm font-medium text-slate-600">{label}</dt>
            <dd className="mt-1 flex h-8 items-center text-2xl font-semibold tabular-nums">
              {current ? value === undefined ? <span aria-label="Unavailable">—</span> : numbers.format(value) : (
                <span aria-hidden="true" className="h-5 w-12 rounded bg-slate-200 motion-safe:animate-pulse" />
              )}
            </dd>
            <dd className="mt-1 min-h-4 text-xs text-slate-600">{detail}</dd>
          </div>
        ))}
      </dl>

      {!current && <p role="status" className="sr-only">Loading club analytics…</p>}
      {error && <p role="alert" className={`${panel} px-4 py-4 text-sm text-slate-700`}>{error}</p>}
      {!error && (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section aria-labelledby="activity-by-month" className={`${panel} px-4 py-5 sm:px-6`}>
            <h3 id="activity-by-month" className="font-serif text-xl font-semibold">Events by month</h3>
            <p className="mb-5 mt-1 text-sm text-slate-600">Grouped by scheduled event date</p>
            {data ? (
              <>
                <ActivityBreakdown
                  items={monthlyActivity}
                  scale={monthlyActivity.reduce((max, entry) => Math.max(max, entry.count), 1)}
                  accent="bg-[#376186]"
                  emptyMessage="No dated events in this range."
                />
                {data.undatedCount > 0 && <p className="mt-4 text-xs text-slate-600">Events without a usable date · {numbers.format(data.undatedCount)}</p>}
              </>
            ) : <ChartSkeleton />}
          </section>
          <div className="grid gap-5">
            <section aria-labelledby="activity-by-review" className={`${panel} px-4 py-5 sm:px-6`}>
              <h3 id="activity-by-review" className="mb-4 font-serif text-xl font-semibold">Review status</h3>
              {data ? <ActivityBreakdown items={data.reviews} scale={data.eventCount} accent="bg-[#a87823]" /> : <ChartSkeleton />}
            </section>
            <section aria-labelledby="activity-by-category" className={`${panel} px-4 py-5 sm:px-6`}>
              <h3 id="activity-by-category" className="mb-4 font-serif text-xl font-semibold">Event categories</h3>
              {data ? <ActivityBreakdown items={data.categories} scale={data.eventCount} accent="bg-[#376186]" /> : <ChartSkeleton />}
            </section>
          </div>
        </div>
      )}
    </section>
  );
}
