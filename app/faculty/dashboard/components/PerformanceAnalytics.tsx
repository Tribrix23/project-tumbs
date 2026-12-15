"use client";

import { useEffect, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { VinViewResult } from "@/assistant/components/VinViewResult";
import { AnalyticsChart } from "./AnalyticsChart";
import { analyticsSnapshot } from "@/lib/analytics-summary";
import type { ClubAnalytics } from "@/lib/club-events";
import type { EquipmentAnalytics, EquipmentAnalyticsPeriod } from "@/lib/equipment-borrowing";
import type { RepairAnalytics, RepairAnalyticsPeriod } from "@/lib/maintenance-repairs";

type Scope = "all" | "upcoming" | "past";
type Breakdown = { label: string; count: number };
type AnalyticsResult<Data> = { data: Data } | { error: string };
type Metric = { label: string; value: number | undefined; detail?: string | null };
type Chart = { id: string; title: string; items: Breakdown[]; scale: number; detail?: string; accent?: string; emptyMessage?: string };

const sources = [
  ["club", "Club Event Facilitation"],
  ["equipment", "Equipment Borrowing"],
  ["maintenance", "Maintenance and Repairs"],
] as const;

const numbers = new Intl.NumberFormat("en-PH");
const months = new Intl.DateTimeFormat("en-PH", { month: "short", year: "numeric", timeZone: "UTC" });
const panel = "min-w-0 rounded-xl border border-[#132337]/10 bg-white";
const control = "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const refreshButton = `${control} cursor-pointer font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50`;

function ChartSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
      <div className="h-4 w-5/6 rounded bg-slate-100" />
      <div className="h-4 w-2/3 rounded bg-slate-100" />
      <div className="h-4 w-3/4 rounded bg-slate-100" />
    </div>
  );
}

function useAnalytics<Data>(url: string, fallback: string) {
  const [revision, setRevision] = useState(0);
  const key = `${url}:${revision}`;
  const [result, setResult] = useState<{ key: string; value: AnalyticsResult<Data> } | null>(null);
  const current = result?.key === key ? result.value : null;
  const data = current && "data" in current ? current.data : null;
  const error = current && "error" in current ? current.error : null;

  useEffect(() => {
    const controller = new AbortController();
    async function loadAnalytics() {
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: controller.signal,
        });
        const payload = await response.json();
        const value = response.ok ? { data: payload as Data }
          : { error: typeof payload?.error === "string" ? payload.error : fallback };
        if (!controller.signal.aborted) setResult({ key, value });
      } catch {
        if (!controller.signal.aborted) {
          setResult({ key, value: { error: fallback } });
        }
      }
    }
    void loadAnalytics();
    return () => controller.abort();
  }, [fallback, key, url]);

  return { data, error, loading: !current, refresh: () => setRevision((value) => value + 1) };
}

function AnalyticsMetrics({ metrics, loading }: { metrics: Metric[]; loading: boolean }) {
  return (
    <dl aria-busy={loading} className={`${panel} grid divide-y divide-slate-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0`}>
      {metrics.map(({ label, value, detail }) => (
        <div key={label} className="min-w-0 px-4 py-3.5 sm:px-5">
          <dt className="text-sm font-medium text-slate-600">{label}</dt>
          <dd className="mt-1 flex h-8 items-center text-2xl font-semibold tabular-nums">
            {loading ? (
              <span aria-hidden="true" className="h-5 w-12 rounded bg-slate-200 motion-safe:animate-pulse" />
            ) : value === undefined ? <span aria-label="Unavailable">—</span> : numbers.format(value)}
          </dd>
          <dd className="mt-1 min-h-4 text-xs text-slate-600">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function monthlyBreakdown(entries: { month: string; count: number }[]): Breakdown[] {
  const sorted = [...entries].sort((a, b) => a.month.localeCompare(b.month));
  if (!sorted.length) return [];
  const counts = new Map(sorted.map(entry => [entry.month, entry.count]));
  const cursor = new Date(`${sorted[0].month}-01T00:00:00Z`);
  const last = new Date(`${sorted[sorted.length - 1].month}-01T00:00:00Z`);
  const result: Breakdown[] = [];
  while (cursor <= last) {
    result.push({ label: months.format(cursor), count: counts.get(cursor.toISOString().slice(0, 7)) ?? 0 });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return result;
}

function AnalyticsCharts({ charts, loading }: { charts: Chart[]; loading: boolean }) {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      {charts.map(({ id, title, detail, items, emptyMessage }) => (
        <section key={id} aria-labelledby={id} className={`${panel} px-4 py-5 sm:px-6 ${id.endsWith("-month") ? "xl:col-span-2" : ""}`}>
          <h3 id={id} className="font-serif text-xl font-semibold">{title}</h3>
          {detail && <p className="mt-1 text-sm text-slate-600">{detail}</p>}
          <div className="mt-4">
            {loading ? <ChartSkeleton /> : <AnalyticsChart title={title} items={items} monthly={id.endsWith("-month")} status={/status|review|priority/.test(id)} emptyMessage={emptyMessage} />}
          </div>
        </section>
      ))}
    </div>
  );
}

function ClubEventAnalytics({ scope, setScope }: { scope: Scope; setScope: (scope: Scope) => void }) {
  useVinView("Performance Analytics", { source: "clubs", scope });
  const { data, error, loading, refresh } = useAnalytics<ClubAnalytics>(
    `/api/faculty/club-events?view=analytics&scope=${scope}`,
    "Club analytics could not be loaded. Try refreshing.",
  );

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
  const monthlyActivity = monthlyBreakdown(data?.months ?? []);

  return (
    <section data-vin-tour="analytics-content" aria-labelledby="performance-content-heading" className="space-y-5">
      <VinViewResult loading={loading} error={error} count={data?.eventCount} />
      {data && <span hidden data-vin-analytics-result={JSON.stringify(analyticsSnapshot("clubs", data, scope === "all" ? "All dates" : scope === "upcoming" ? "Today and later" : "Past dates"))} />}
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
            <select data-vin-control="scope" className={control} value={scope} onChange={(event) => setScope(event.currentTarget.value as Scope)}>
              <option value="all">All dates</option>
              <option value="upcoming">Today and later</option>
              <option value="past">Past dates</option>
            </select>
          </label>
          <button data-vin-control="refresh" type="button" onClick={refresh} disabled={loading} className={refreshButton}>
            Refresh analytics
          </button>
        </div>
      </div>

      <AnalyticsMetrics metrics={metrics} loading={loading} />

      {loading && <p role="status" className="sr-only">Loading club analytics…</p>}
      {error && <p role="alert" className={`${panel} px-4 py-4 text-sm text-slate-700`}>{error}</p>}
      {!error && (
        <div className="grid items-start gap-5 xl:grid-cols-2">
          <section aria-labelledby="activity-by-month" className={`${panel} px-4 py-5 sm:px-6 xl:col-span-2`}>
            <h3 id="activity-by-month" className="font-serif text-xl font-semibold">Events by month</h3>
            <p className="mb-5 mt-1 text-sm text-slate-600">Grouped by scheduled event date</p>
            {data ? (
              <>
                <AnalyticsChart
                  title="Events by month"
                  items={monthlyActivity}
                  monthly
                  emptyMessage="No dated events in this range."
                />
                {data.undatedCount > 0 && <p className="mt-4 text-xs text-slate-600">Events without a usable date · {numbers.format(data.undatedCount)}</p>}
              </>
            ) : <ChartSkeleton />}
          </section>
            <section aria-labelledby="activity-by-review" className={`${panel} px-4 py-5 sm:px-6`}>
              <h3 id="activity-by-review" className="mb-4 font-serif text-xl font-semibold">Review status</h3>
              {data ? <AnalyticsChart title="Review status" items={data.reviews} status /> : <ChartSkeleton />}
            </section>
            <section aria-labelledby="activity-by-category" className={`${panel} px-4 py-5 sm:px-6`}>
              <h3 id="activity-by-category" className="mb-4 font-serif text-xl font-semibold">Event categories</h3>
              {data ? <AnalyticsChart title="Event categories" items={data.categories} /> : <ChartSkeleton />}
            </section>
        </div>
      )}
    </section>
  );
}

function EquipmentBorrowingAnalytics({ period, setPeriod }: {
  period: EquipmentAnalyticsPeriod; setPeriod: (period: EquipmentAnalyticsPeriod) => void;
}) {
  useVinView("Performance Analytics", { source: "equipment", period });
  const { data, error, loading, refresh } = useAnalytics<EquipmentAnalytics>(
    `/api/faculty/equipment-borrowing?view=analytics&period=${period}`,
    "Equipment analytics could not be loaded. Try refreshing.",
  );
  const monthlyActivity = monthlyBreakdown(data?.months ?? []);
  const charts = [
    { id: "equipment-request-month", title: "Requests by month", detail: "Grouped by submission date",
      items: monthlyActivity, scale: monthlyActivity.reduce((max, entry) => Math.max(max, entry.count), 1) },
    { id: "equipment-request-status", title: "Request status", items: data?.statuses ?? [],
      scale: data?.requestCount ?? 0, accent: "bg-[#a87823]" },
    { id: "equipment-inventory-category", title: "Inventory by category", detail: "Current inventory entries",
      items: data?.inventoryCategories ?? [], scale: data?.inventoryCount ?? 0,
      emptyMessage: "No equipment has been added to the inventory yet." },
    { id: "equipment-request-type", title: "Request type", items: data?.requestTypes ?? [], scale: data?.requestCount ?? 0 },
  ];

  return (
    <section data-vin-tour="analytics-content" aria-labelledby="equipment-analytics-heading" className="space-y-5">
      <VinViewResult loading={loading} error={error} count={data?.requestCount} />
      {data && <span hidden data-vin-analytics-result={JSON.stringify(analyticsSnapshot("equipment", data, period === "all" ? "All dates" : `Last ${period} days`))} />}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="equipment-analytics-heading" className="font-serif text-2xl font-semibold sm:text-3xl">
          Equipment borrowing activity
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Request submission date
            <select data-vin-control="period" className={control} value={period} onChange={(event) => setPeriod(event.currentTarget.value as EquipmentAnalyticsPeriod)}>
              <option value="all">All dates</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </label>
          <button data-vin-control="refresh" type="button" onClick={refresh} disabled={loading} className={refreshButton}>
            Refresh analytics
          </button>
        </div>
      </div>

      <AnalyticsMetrics loading={loading} metrics={[
        { label: "Requests", value: data?.requestCount, detail: data && `${numbers.format(data.pendingCount)} pending` },
        { label: "Inventory entries", value: data?.inventoryCount, detail: "Current inventory" },
        { label: "Available units", value: data?.availableUnits, detail: data && `Of ${numbers.format(data.totalUnits)} total units` },
      ]} />

      {loading && <p role="status" className="sr-only">Loading equipment analytics…</p>}
      {error ? <p role="alert" className={`${panel} px-4 py-4 text-sm text-slate-700`}>{error}</p>
        : <AnalyticsCharts charts={charts} loading={loading} />}
    </section>
  );
}

function RepairAnalyticsView({ period, setPeriod }: {
  period: RepairAnalyticsPeriod; setPeriod: (period: RepairAnalyticsPeriod) => void;
}) {
  useVinView("Performance Analytics", { source: "maintenance", period });
  const { data, error, loading, refresh } = useAnalytics<RepairAnalytics>(
    `/api/faculty/maintenance-repairs?view=analytics&period=${period}`,
    "Repair analytics could not be loaded. Try refreshing.",
  );
  const monthlyActivity = monthlyBreakdown(data?.months ?? []);
  const total = data?.total ?? 0;
  const charts = [
    { id: "repair-month", title: "Reports by month", detail: "Grouped by submission date",
      items: monthlyActivity, scale: monthlyActivity.reduce((max, entry) => Math.max(max, entry.count), 1) },
    { id: "repair-status", title: "Report status", items: data?.statuses ?? [], scale: total, accent: "bg-[#a87823]" },
    { id: "repair-category", title: "Reports by category", items: data?.categories ?? [], scale: total },
    { id: "repair-priority", title: "Report priority", items: data?.priorities ?? [], scale: total },
  ];

  return (
    <section data-vin-tour="analytics-content" aria-labelledby="repair-analytics-heading" className="space-y-5">
      <VinViewResult loading={loading} error={error} count={data?.total} />
      {data && <span hidden data-vin-analytics-result={JSON.stringify(analyticsSnapshot("maintenance", data, period === "all" ? "All dates" : `Last ${period} days`))} />}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="repair-analytics-heading" className="font-serif text-2xl font-semibold sm:text-3xl">
          Maintenance and repair activity
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Report submission date
            <select data-vin-control="period" className={control} value={period} onChange={(event) => setPeriod(event.currentTarget.value as RepairAnalyticsPeriod)}>
              <option value="all">All dates</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </label>
          <button data-vin-control="refresh" type="button" onClick={refresh} disabled={loading} className={refreshButton}>
            Refresh analytics
          </button>
        </div>
      </div>

      <AnalyticsMetrics loading={loading} metrics={[
        { label: "Total reports", value: data?.total },
        { label: "Pending", value: data?.pending },
        { label: "Completed", value: data?.completed },
      ]} />

      {loading && <p role="status" className="sr-only">Loading repair analytics…</p>}
      {error ? <p role="alert" className={`${panel} px-4 py-4 text-sm text-slate-700`}>{error}</p>
        : <AnalyticsCharts charts={charts} loading={loading} />}
    </section>
  );
}

export function PerformanceAnalytics() {
  const [source, setSource] = useState<(typeof sources)[number][0]>("club");
  const [scope, setScope] = useState<Scope>("all");
  const [period, setPeriod] = useState<EquipmentAnalyticsPeriod>("all");
  const [repairPeriod, setRepairPeriod] = useState<RepairAnalyticsPeriod>("all");

  return (
    <div className="space-y-5">
      <div data-vin-tour="analytics-source" role="group" aria-label="Analytics source" className="inline-flex max-w-full flex-wrap gap-1 rounded-lg border border-[#132337]/10 bg-white p-1">
        {sources.map(([value, label]) => (
          <button
            key={value}
            data-vin-control={`source-${value}`}
            type="button"
            aria-pressed={source === value}
            onClick={() => setSource(value)}
            className={`min-h-10 cursor-pointer rounded-md px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#376186] ${source === value ? "bg-[#132337] text-white" : "text-slate-700 hover:bg-slate-100"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {source === "club" && <ClubEventAnalytics scope={scope} setScope={setScope} />}
      {source === "equipment" && <EquipmentBorrowingAnalytics period={period} setPeriod={setPeriod} />}
      {source === "maintenance" && <RepairAnalyticsView period={repairPeriod} setPeriod={setRepairPeriod} />}
    </div>
  );
}
