"use client";

import { useEffect, useState } from "react";
import type { ExecutiveActivity, ExecutiveOverview, ExecutivePeriod } from "@/lib/executive-overview";
import { SETTING_CHOICES, type WorkspaceSettings } from "./workspace-settings";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { VinViewResult } from "@/assistant/components/VinViewResult";

const seriesOptions = [
  { key: "requests", system: "maintenance", label: "Repairs", unit: "repair requests", statusTitle: "Repair status", color: "#244a70" },
  { key: "equipmentLoans", system: "equipment", label: "Equipment", unit: "equipment requests", statusTitle: "Equipment request status", color: "#126d61" },
  { key: "eventAttendance", system: "clubs", label: "Club events", unit: "club events", statusTitle: "Club event review status", color: "#a6711b" },
] as const;

const statusColors = [
  { fill: "#126d61", side: "#094b44" },
  { fill: "#d4a037", side: "#a77413" },
  { fill: "#617c9a", side: "#405771" },
  { fill: "#724c83", side: "#493154" },
] as const;

const number = new Intl.NumberFormat("en-PH");
const longMonth = new Intl.DateTimeFormat("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("en-PH", { month: "short", timeZone: "UTC" });
const shortMonthWithYear = new Intl.DateTimeFormat("en-PH", { month: "short", year: "2-digit", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
const panel = "min-w-0 rounded-xl border border-[#132337]/10 bg-white";
const outline = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
type Series = (typeof seriesOptions)[number];
type Query = { period: ExecutivePeriod };
type Result = { query: Query; overview: ExecutiveOverview } | { query: Query; error: string };

function formatMonth(month: string, formatter = longMonth) {
  return formatter.format(new Date(`${month}-01T00:00:00Z`));
}

function donutPath(start: number, end: number) {
  const point = (angle: number, scale = 1) =>
    `${130 + 96 * scale * Math.cos(angle)} ${105 + 72 * scale * Math.sin(angle)}`;
  const largeArc = end - start > Math.PI ? 1 : 0;
  return `M ${point(start)} A 96 72 0 ${largeArc} 1 ${point(end)}
    L ${point(end, 0.63)} A 60.48 45.36 0 ${largeArc} 0 ${point(start, 0.63)} Z`;
}

function StatusBreakdown({ activity, series, reduceMotion }: {
  activity: ExecutiveActivity; series: Series; reduceMotion: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const active = hovered ?? focused ?? selected;
  const activeStatus = activity.statuses.find(({ label }) => label === active);
  const slices = activity.statuses.map(({ label, count }, index) => {
    const preceding = activity.statuses.slice(0, index).reduce((sum, item) => sum + item.count, 0);
    const angle = -Math.PI / 2 + preceding / activity.count * 2 * Math.PI;
    const span = count / activity.count * 2 * Math.PI;
    const gap = Math.min(0.025, span / 5);
    const path = donutPath(angle + gap, angle + span - gap);
    const colors = label === "Approved" || label === "Completed" ? statusColors[0]
      : label === "Pending" || label === "In progress" ? statusColors[1]
        : statusColors[(index + 2) % statusColors.length];
    return { label, count, path, ...colors };
  });
  const toggle = (label: string) => setSelected((current) => current === label ? null : label);

  return (
    <section data-vin-tour="executive-breakdown" className={`${panel} p-5 sm:p-6`} aria-labelledby="executive-status"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        setSelected(null);
        setHovered(null);
        setFocused(null);
      }}>
      <h2 id="executive-status" className="font-serif text-xl font-semibold">{series.statusTitle}</h2>
      <p className="mt-1 text-sm text-slate-600">
        {activity.count ? "Breakdown for the selected reporting period" : "No records in this reporting period."}
      </p>
      <div className="relative mx-auto mt-1 w-full max-w-[286px]">
        <svg viewBox="0 0 260 207" aria-hidden="true" className="w-full">
          {slices.length === 0 && <ellipse cx="130" cy="105" rx="78" ry="58" fill="none" stroke="#e2e8f0" strokeWidth="31" />}
          {slices.map(({ label, path, fill, side }) => (
            <g key={label} opacity={active && active !== label ? 0.28 : 1} data-raised={active === label}
              className={reduceMotion ? undefined : "motion-safe:transition-[transform,opacity] motion-safe:duration-200 motion-safe:data-[raised=true]:-translate-y-1"}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(label); }}
              onPointerLeave={() => setHovered(null)} onClick={() => toggle(label)}>
              <path d={path} fill={side} transform="translate(0 9)" />
              <path d={path} fill={fill} className="cursor-pointer" />
            </g>
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-3xl leading-none font-semibold tabular-nums">{number.format(activeStatus?.count ?? activity.count)}</span>
          <span className="mt-1.5 text-xs font-medium text-slate-600">{activeStatus?.label ?? "Total records"}</span>
        </div>
      </div>
      <ul className="mt-1 space-y-1">
        {slices.map(({ label, count, fill }) => (
          <li key={label}>
            <button type="button" aria-pressed={selected === label} onClick={() => toggle(label)}
              onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setFocused(label); }}
              onBlur={() => setFocused(null)}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(label); }}
              onPointerLeave={() => setHovered(null)}
              className={`grid min-h-9 w-full cursor-pointer grid-cols-[auto_1fr_auto_auto] items-center gap-2 rounded-md px-2.5 py-1 text-left text-sm hover:bg-slate-100 ${outline} ${active === label ? "bg-slate-100" : ""}`}>
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: fill }} />
              <span>{label}</span>
              <span className="font-semibold tabular-nums">{number.format(count)}</span>
              <span className="w-10 text-right text-xs text-slate-600 tabular-nums">{Math.round(count / activity.count * 100)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ActivityChart({ data, series, reduceMotion }: {
  data: ExecutiveOverview; series: Series; reduceMotion: boolean;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const active = hovered ?? focused ?? selected;
  const activeMonth = data.months.find(({ key }) => key === active);
  const highest = data.months.reduce((max, row) => Math.max(max, row.counts[series.system] ?? 0), 0);
  const step = Math.max(1, Math.ceil(highest / 4));
  const axis = [4, 3, 2, 1, 0].map((tick) => tick * step);
  const activity = data.activity[series.system];
  const unit = series.unit;

  if (!data.months.length) return <p className="mt-5 text-sm text-slate-600">No records with usable dates are available.</p>;
  const spansYears = data.months[0].key.slice(0, 4) !== data.months.at(-1)?.key.slice(0, 4);

  return (
    <>
      <p aria-live="polite" className="mt-5 min-h-5 text-sm font-medium text-slate-600 tabular-nums">
        {activeMonth
          ? `${formatMonth(activeMonth.key)} · ${number.format(activeMonth.counts[series.system] ?? 0)} ${unit}`
          : `${number.format((activity?.count ?? 0) - (activity?.undated ?? 0))} dated ${unit} in this period`}
      </p>
      <div className="mt-3 grid grid-cols-[2.35rem_minmax(0,1fr)] gap-x-2">
        <div aria-hidden="true" className="flex h-44 flex-col justify-between text-right text-[11px] leading-none text-slate-600 tabular-nums sm:h-48">
          {axis.map((tick) => <span key={tick}>{number.format(tick)}</span>)}
        </div>
        <div className="min-w-0 overflow-x-auto">
          <div className="relative px-0.5" style={{ minWidth: data.months.length * (spansYears ? 44 : 28) }}>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-44 flex-col justify-between sm:h-48">
              {axis.map((tick) => <span key={tick} className="border-t border-[#132337]/10" />)}
            </div>
            <div className="relative grid gap-1 sm:gap-2" style={{ gridTemplateColumns: `repeat(${data.months.length}, minmax(0, 1fr))` }}>
              {data.months.map(({ key, counts }) => {
                const value = counts[series.system] ?? 0;
                return (
                  <button key={key} type="button" aria-label={`${formatMonth(key)} · ${number.format(value)} ${unit}`} aria-pressed={selected === key}
                    onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setFocused(key); }}
                    onBlur={() => setFocused(null)}
                    onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(key); }}
                    onPointerLeave={() => setHovered(null)}
                    onClick={() => setSelected((current) => current === key ? null : key)}
                    onKeyDown={(event) => {
                      if (event.key !== "Escape") return;
                      setSelected(null);
                      setHovered(null);
                      setFocused(null);
                    }}
                    className="min-w-0 cursor-pointer rounded-sm text-center focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#244a70]">
                    <span className="flex h-44 items-end justify-center px-px sm:h-48 sm:px-1">
                      {value > 0 && <span aria-hidden="true"
                        className={`h-full w-full max-w-10 origin-bottom rounded-t-[5px] ${reduceMotion ? "" : "motion-safe:transition-[transform,opacity] motion-safe:duration-200"} ${activeMonth && active !== key ? "opacity-35" : ""}`}
                        style={{ transform: `scaleY(${value / (step * 4)})`, backgroundColor: series.color }} />}
                    </span>
                    <span aria-hidden="true" className="mt-2 block h-4 text-[10px] whitespace-nowrap text-slate-600 sm:text-xs">
                      {formatMonth(key, spansYears ? shortMonthWithYear : shortMonth)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {Boolean(activity?.undated) && <p className="mt-3 text-xs text-slate-600">
        Records without a usable date · {number.format(activity?.undated ?? 0)}
      </p>}
    </>
  );
}

export function ExecutiveDashboard({ settings }: {
  settings: Pick<WorkspaceSettings, "executivePeriod" | "executiveMetric" | "reduceMotion" | "showCompletedRepairs">;
}) {
  const [query, setQuery] = useState<Query>({ period: settings.executivePeriod });
  const [metric, setMetric] = useState(settings.executiveMetric);
  const [result, setResult] = useState<Result | null>(null);
  const current = result?.query === query ? result : null;
  const data = current && "overview" in current ? current.overview : null;
  const error = current && "error" in current ? current.error : null;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/faculty/executive-overview?period=${query.period}`, {
          cache: "no-store", signal: controller.signal,
        });
        const body = await response.json();
        if (controller.signal.aborted) return;
        setResult(response.ok
          ? { query, overview: body as ExecutiveOverview }
          : { query, error: typeof body?.error === "string" ? body.error : "Live data could not be loaded." });
      } catch {
        if (!controller.signal.aborted) setResult({ query, error: "Live data could not be loaded. Try refreshing." });
      }
    }
    void load();
    return () => controller.abort();
  }, [query]);

  const available = seriesOptions.filter(({ system }) => data?.activity[system]);
  const series = available.find(({ key }) => key === metric) ?? available[0];
  useVinView("Executive Dashboard", { period: query.period, metric: series?.key ?? metric }, { loaded: !!data });
  const selectedActivity = series ? data?.activity[series.system] : null;
  const coverage = (system: Series["system"]) => {
    const status = data?.sources.find((source) => source.system === system)?.status;
    return status === "not-connected" ? "Source not connected" : status === "unavailable" ? "Source unavailable" : "Awaiting live data";
  };
  const range = data && (query.period === "all" ? "All recorded dates"
    : `${formatMonth(data.months[0].key)} through ${dateFormat.format(new Date(`${data.asOf}T00:00:00Z`))}`);
  const metrics = [
    { name: "Repair requests", value: data?.activity.maintenance?.count, detail: data?.activity.maintenance ? "In this reporting period" : coverage("maintenance") },
    { name: "Equipment requests", value: data?.activity.equipment?.count, detail: data?.activity.equipment ? "In this reporting period" : coverage("equipment") },
    {
      name: "Club events", value: data?.activity.clubs?.count,
      detail: data?.upcomingClubEvents == null ? coverage("clubs")
        : `${number.format(data.upcomingClubEvents)} dated after today${query.period === "all" ? "" : " across all dates"}`,
    },
  ].map(({ name, value, detail }) => ({ name, value: value === undefined ? null : number.format(value), detail }));

  if (settings.showCompletedRepairs) {
    metrics.push({
      name: "Repairs completed",
      value: data?.repairsCompleted == null ? null : number.format(data.repairsCompleted),
      detail: data?.repairsCompleted == null ? coverage("maintenance") : "By completion date",
    });
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <VinViewResult loading={!current} error={error} count={selectedActivity?.count} />
      <section data-vin-tour="executive-period" aria-labelledby="executive-overview" className="flex flex-col gap-5 rounded-xl bg-[#132337] px-5 py-6 text-white sm:px-7 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 id="executive-overview" className="font-serif text-2xl leading-tight font-semibold sm:text-3xl">Campus operations overview</h2>
          <p className="mt-2 text-sm text-[#d1dfed]" aria-live="polite">
            JDJS University{range ? ` · ${range} · Live data` : error ? " · Live data unavailable" : " · Loading live data…"}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-40 flex-col gap-1.5 text-xs font-semibold text-[#e0eaf3]">
            Reporting period
            <span className="relative">
              <select data-vin-control="period" value={query.period} onChange={(event) => setQuery({ period: event.currentTarget.value as ExecutivePeriod })}
                className={`h-10 w-full appearance-none rounded-lg border border-white/20 bg-white ps-3 pe-9 text-sm font-normal text-[#132337] forced-colors:appearance-auto forced-colors:pe-3 ${outline}`}>
                {Object.entries(SETTING_CHOICES.executivePeriod).map(([period, label]) => <option key={period} value={period}>{label}</option>)}
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 end-3 flex w-3 items-center justify-center text-[#132337] forced-colors:hidden">
                <span className="size-1.5 -translate-y-px rotate-45 border-e-2 border-b-2 border-current" />
              </span>
            </span>
          </label>
          <button type="button" onClick={() => setQuery({ period: settings.executivePeriod })} disabled={query.period === settings.executivePeriod}
            className={`h-10 cursor-pointer rounded-lg border border-white/30 px-4 text-sm font-semibold hover:bg-white/10 disabled:cursor-default disabled:opacity-50 ${outline}`}>
            Reset period
          </button>
          <button type="button" onClick={() => setQuery({ period: query.period })} disabled={!current}
            className={`h-10 cursor-pointer rounded-lg border border-white/30 px-4 text-sm font-semibold hover:bg-white/10 disabled:cursor-default disabled:opacity-50 ${outline}`}>
            Refresh
          </button>
        </div>
      </section>

      {error && <p role="alert" className="rounded-lg border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-900">{error}</p>}
      <dl data-vin-tour="executive-metrics" aria-label="Key operating metrics" aria-busy={!current} className={`grid gap-3 sm:grid-cols-2 sm:gap-4 ${settings.showCompletedRepairs ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {metrics.map(({ name, value, detail }, index) => (
          <div key={name} data-vin-tour={["executive-repairs", "executive-equipment", "executive-clubs", "executive-completed"][index]} className={`${panel} px-4 py-4 sm:px-5`}>
            <dt className="text-sm font-medium text-slate-600">{name}</dt>
            <dd className="mt-1.5 flex h-9 items-center text-2xl font-semibold tracking-tight tabular-nums 2xl:text-3xl">
              {!current ? <span aria-hidden="true" className="h-5 w-14 rounded bg-slate-200 motion-safe:animate-pulse" /> : value ?? "—"}
            </dd>
            <dd className="mt-1 min-h-5 text-xs leading-5 text-slate-600">{current ? error ? "Live data unavailable" : detail : ""}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,1fr)]">
        <section data-vin-tour="executive-months" className={`${panel} p-5 sm:p-6`} aria-labelledby="executive-activity">
          <h2 id="executive-activity" className="font-serif text-xl font-semibold">Monthly activity</h2>
          <p className="mt-1 text-sm text-slate-600">Compare activity by month for connected systems.</p>
          <div role="group" aria-label="Activity metric" className="mt-4 inline-flex max-w-full flex-wrap gap-0.5 rounded-lg bg-[#eef2f6] p-1">
            {seriesOptions.map((option) => (
              <button data-vin-control={`metric-${option.key}`} key={option.key} type="button" aria-pressed={series?.key === option.key} disabled={!data?.activity[option.system]}
                onClick={() => setMetric(option.key)}
                className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold disabled:cursor-default disabled:opacity-50 sm:px-3 ${outline} ${series?.key === option.key ? "bg-white text-[#132337] shadow-sm" : "text-slate-600"}`}>
                {option.label}
              </button>
            ))}
          </div>
          {data && series ? <ActivityChart key={series.key} data={data} series={series} reduceMotion={settings.reduceMotion} />
            : <p className="mt-5 text-sm text-slate-600">{!current ? "Loading monthly activity…" : "No source data available."}</p>}
        </section>
        {series && selectedActivity ? <StatusBreakdown key={series.key} activity={selectedActivity} series={series} reduceMotion={settings.reduceMotion} />
          : <section data-vin-tour="executive-breakdown" className={`${panel} p-5 sm:p-6`} aria-labelledby="executive-status-empty">
            <h2 id="executive-status-empty" className="font-serif text-xl font-semibold">Status breakdown</h2>
            <p className="mt-1 text-sm text-slate-600">{!current ? "Loading status breakdown…" : "No source data available."}</p>
          </section>}
      </div>
    </div>
  );
}
