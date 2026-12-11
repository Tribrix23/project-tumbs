"use client";

import { useState } from "react";
import {
  EXECUTIVE_TEST_DATA,
  REPORTING_MONTHS,
  REPORTING_YEAR,
  type OperationsMonth,
} from "./testdata";
import { SETTING_CHOICES, type WorkspaceSettings } from "./workspace-settings";

const STATUS = [
  { key: "repairsCompleted", label: "Completed", color: "#126d61", side: "#094b44" },
  { key: "repairsInProgress", label: "In progress", color: "#d4a037", side: "#a77413" },
  { key: "repairsOpen", label: "Open", color: "#617c9a", side: "#405771" },
] as const;

const SERIES = [
  { key: "requests", label: "Repairs", unit: "repair requests", color: "#244a70" },
  { key: "equipmentLoans", label: "Equipment", unit: "equipment loans", color: "#126d61" },
  { key: "eventAttendance", label: "Club events", unit: "event attendances", color: "#a6711b" },
] as const;

const number = new Intl.NumberFormat("en-PH");
const money = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  maximumFractionDigits: 0,
});

const panel = "min-w-0 rounded-xl border border-[#132337]/10 bg-white";
const selectStyle = "h-10 w-full rounded-lg border border-[#132337]/20 bg-white px-3 text-sm text-[#132337]";
const sliceMotion = "motion-safe:transition-[transform,opacity] motion-safe:duration-[180ms] motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:data-[raised=true]:[transform:translateY(-7px)]";

type StatusKey = (typeof STATUS)[number]["key"];
type Period = WorkspaceSettings["executivePeriod"];
type SeriesKey = (typeof SERIES)[number]["key"];

function summarize(rows: OperationsMonth[]) {
  return rows.reduce((total, row) => ({
    requests: total.requests + row.repairsCompleted + row.repairsInProgress + row.repairsOpen,
    repairsCompleted: total.repairsCompleted + row.repairsCompleted,
    repairsInProgress: total.repairsInProgress + row.repairsInProgress,
    repairsOpen: total.repairsOpen + row.repairsOpen,
    equipmentLoans: total.equipmentLoans + row.equipmentLoans,
    eventAttendance: total.eventAttendance + row.eventAttendance,
    repairSpend: total.repairSpend + row.repairSpend,
  }), {
    requests: 0, repairsCompleted: 0, repairsInProgress: 0, repairsOpen: 0,
    equipmentLoans: 0, eventAttendance: 0, repairSpend: 0,
  });
}

type Totals = ReturnType<typeof summarize>;

function rate(completed: number, requested: number) {
  return requested > 0 ? Math.round(completed / requested * 100) : 0;
}

function change(value: number, previous: number | undefined) {
  if (!previous) return "Selected reporting period";
  const percent = (value - previous) / previous * 100;
  if (Math.abs(percent) < 0.5) return "Steady vs. previous period";
  return `${percent > 0 ? "+" : "−"}${Math.round(Math.abs(percent))}% vs. previous period`;
}

function donutPath(start: number, end: number) {
  const point = (angle: number, scale = 1) =>
    `${130 + 96 * scale * Math.cos(angle)} ${105 + 72 * scale * Math.sin(angle)}`;
  const largeArc = end - start > Math.PI ? 1 : 0;
  return `M ${point(start)} A 96 72 0 ${largeArc} 1 ${point(end)}
    L ${point(end, 0.63)} A 60.48 45.36 0 ${largeArc} 0 ${point(start, 0.63)} Z`;
}

function RepairStatus({ totals, reduceMotion }: { totals: Totals; reduceMotion: boolean }) {
  const [hovered, setHovered] = useState<StatusKey | null>(null);
  const [focused, setFocused] = useState<StatusKey | null>(null);
  const [selected, setSelected] = useState<StatusKey | null>(null);
  const active = hovered ?? focused ?? selected;
  const activeStatus = STATUS.find(({ key }) => key === active);
  const total = totals.requests;
  const slices = STATUS.flatMap((status, index) => {
    if (!total || !totals[status.key]) return [];
    const preceding = STATUS.slice(0, index).reduce((sum, item) => sum + totals[item.key], 0);
    const start = -Math.PI / 2 + preceding / total * 2 * Math.PI;
    const span = totals[status.key] / total * 2 * Math.PI;
    const gap = Math.min(0.025, span / 5);
    const path = donutPath(start + gap, start + span - gap);
    return [{ ...status, path }];
  });

  function toggle(key: StatusKey) {
    setSelected((current) => current === key ? null : key);
  }

  return (
    <section className={`${panel} p-5 sm:p-6`} aria-labelledby="repair-status-title"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setSelected(null);
          setHovered(null);
          setFocused(null);
        }
      }}
    >
      <h2 id="repair-status-title" className="font-serif text-xl font-semibold">Repair status</h2>
      <p className="mt-1 text-sm text-slate-600">Breakdown of requests in the selected period</p>
      <div className="relative mx-auto mt-1 w-full max-w-[286px]">
        <svg viewBox="0 0 260 207" aria-hidden="true" className="w-full">
          {slices.length === 0 && (
            <ellipse cx="130" cy="105" rx="78" ry="58" fill="none" stroke="#e2e8f0" strokeWidth="31" />
          )}
          <g pointerEvents="none">
            {slices.map(({ key, path, side }) => (
              <g key={key} className={reduceMotion ? undefined : sliceMotion} data-raised={active === key}
                opacity={active && active !== key ? 0.28 : 1}>
                <path d={path} fill={side} transform="translate(0 9)" />
              </g>
            ))}
            {slices.map(({ key, path, color }) => (
              <g key={key} className={reduceMotion ? undefined : sliceMotion} data-raised={active === key}
                opacity={active && active !== key ? 0.28 : 1}>
                <path d={path} fill={color} />
              </g>
            ))}
          </g>
          {slices.map(({ key, path }) => (
            <path key={key} d={path} fill="transparent" className="cursor-pointer"
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(key); }}
              onPointerLeave={() => setHovered(null)}
              onClick={() => toggle(key)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center pb-1 text-center">
          <span className="text-3xl leading-none font-semibold tabular-nums">
            {number.format(active ? totals[active] : total)}
          </span>
          <span className="mt-1.5 text-xs font-medium text-slate-600">{activeStatus?.label ?? "Total requests"}</span>
        </div>
      </div>
      <ul className="mt-1 space-y-1">
        {STATUS.map(({ key, label, color }) => (
          <li key={key}>
            <button type="button" aria-pressed={selected === key}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(key); }}
              onPointerLeave={() => setHovered(null)}
              onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setFocused(key); }}
              onBlur={() => setFocused(null)}
              onClick={() => toggle(key)}
              className={`grid min-h-11 w-full cursor-pointer grid-cols-[auto_1fr_auto_auto] items-center gap-2 rounded-md px-2.5 py-1 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#244a70] sm:min-h-9 ${active === key ? "bg-slate-100" : ""}`}
            >
              <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} />
              <span>{label}</span>
              <span className="font-semibold tabular-nums">{number.format(totals[key])}</span>
              <span className="w-10 text-right text-xs text-slate-600 tabular-nums">{rate(totals[key], total)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OperationsTrend({ months, totals, initialMetric, reduceMotion }: {
  months: number[];
  totals: Totals[];
  initialMetric: SeriesKey;
  reduceMotion: boolean;
}) {
  const [seriesKey, setSeriesKey] = useState(initialMetric);
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [focusedMonth, setFocusedMonth] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const series = SERIES.find(({ key }) => key === seriesKey) ?? SERIES[0];
  const requestedMonth = hoveredMonth ?? focusedMonth ?? selectedMonth;
  const activeIndex = requestedMonth === null ? -1 : months.indexOf(requestedMonth);
  const maxValue = Math.max(0, ...totals.map((row) => row[series.key]));
  const rounding = maxValue < 40 ? 5 : maxValue < 200 ? 10 : 50;
  const step = Math.max(rounding, Math.ceil(maxValue / (4 * rounding)) * rounding);
  const axisMax = step * 4;
  const axis = [4, 3, 2, 1, 0].map((tick) => tick * step);

  return (
    <section className={`${panel} p-5 sm:p-6`} aria-labelledby="activity-title">
      <h2 id="activity-title" className="font-serif text-xl font-semibold">Monthly activity</h2>
      <p className="mt-1 text-sm text-slate-600">Compare repair, equipment, and club activity by month.</p>
      <div role="group" aria-label="Activity metric" className="mt-4 inline-flex max-w-full flex-wrap gap-0.5 rounded-lg bg-[#eef2f6] p-1">
        {SERIES.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={seriesKey === key}
            onClick={() => setSeriesKey(key)}
            className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold sm:px-3 ${seriesKey === key ? "bg-white text-[#132337] shadow-sm" : "text-slate-600 hover:text-[#132337]"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-5 min-h-5 text-sm font-medium text-slate-600 tabular-nums">
        {activeIndex >= 0
          ? `${REPORTING_MONTHS[months[activeIndex]]} · ${number.format(totals[activeIndex][series.key])} ${series.unit}`
          : `${number.format(totals.reduce((sum, row) => sum + row[series.key], 0))} ${series.unit} in this period`}
      </p>
      <div className="mt-3 grid grid-cols-[2.35rem_minmax(0,1fr)] gap-x-2">
        <div aria-hidden="true" className="flex h-44 flex-col justify-between text-right text-[11px] leading-none text-slate-600 tabular-nums sm:h-48">
          {axis.map((tick) => <span key={tick}>{number.format(tick)}</span>)}
        </div>
        <div className="relative min-w-0">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-44 flex-col justify-between sm:h-48">
            {axis.map((tick) => <span key={tick} className="border-t border-[#132337]/10" />)}
          </div>
          <div className="relative grid gap-1 sm:gap-2" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
            {months.map((month, index) => {
              const amount = totals[index][series.key];
              const label = REPORTING_MONTHS[month];
              return (
                <button key={month} type="button"
                  aria-label={`${label}: ${number.format(amount)} ${series.unit}`}
                  aria-pressed={selectedMonth === month}
                  onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) setFocusedMonth(month); }}
                  onBlur={() => setFocusedMonth(null)}
                  onPointerEnter={(event) => { if (event.pointerType === "mouse") setHoveredMonth(month); }}
                  onPointerLeave={() => setHoveredMonth(null)}
                  onClick={() => setSelectedMonth((current) => current === month ? null : month)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setSelectedMonth(null);
                      setHoveredMonth(null);
                      setFocusedMonth(null);
                    }
                  }}
                  className="group min-w-0 cursor-pointer rounded-sm text-center focus-visible:outline-2 focus-visible:outline-[#244a70]"
                >
                  <span className="relative flex h-44 items-end justify-center px-px sm:h-48 sm:px-1">
                    {amount > 0 && (
                      <span aria-hidden="true"
                        className={`h-full w-full max-w-10 origin-bottom rounded-t-[5px]
                          ${reduceMotion ? "" : "motion-safe:transition-[transform,opacity] motion-safe:duration-[250ms] motion-safe:ease-[cubic-bezier(0.23,1,0.32,1)] motion-safe:starting:opacity-45"}
                          ${activeIndex >= 0 && activeIndex !== index ? "opacity-35" : "opacity-100"}`}
                        style={{ transform: `scaleY(${amount / axisMax})`, backgroundColor: series.color }}
                      />
                    )}
                  </span>
                  <span aria-hidden="true" className={`mt-2 block h-4 text-[10px] text-slate-600 sm:text-xs ${months.length > 6 && index % 2 === 1 ? "invisible sm:visible" : ""}`}>
                    {label.slice(0, 3)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function ExecutiveDashboard({ settings }: {
  settings: Pick<WorkspaceSettings, "executivePeriod" | "executiveMetric" | "reduceMotion" | "showRepairSpend">;
}) {
  const [reportingPeriod, setReportingPeriod] = useState(settings.executivePeriod);
  const period = Number(reportingPeriod);
  const end = REPORTING_MONTHS.length;
  const start = end - period;
  const months = Array.from({ length: period }, (_, index) => start + index);
  const rows = EXECUTIVE_TEST_DATA.filter(({ month }) => month >= start);
  const totals = summarize(rows);
  const previous = start >= period
    ? summarize(EXECUTIVE_TEST_DATA.filter(({ month }) => month >= start - period && month < start))
    : undefined;
  const monthlyTotals = months.map((month) => summarize(rows.filter((row) => row.month === month)));
  const range = `${REPORTING_MONTHS[start]}–${REPORTING_MONTHS[end - 1]} ${REPORTING_YEAR}`;
  const metrics = [
    { name: "Repair requests", value: number.format(totals.requests), detail: `${rate(totals.repairsCompleted, totals.requests)}% completed` },
    { name: "Equipment loans", value: number.format(totals.equipmentLoans), detail: change(totals.equipmentLoans, previous?.equipmentLoans) },
    { name: "Club event attendance", value: number.format(totals.eventAttendance), detail: change(totals.eventAttendance, previous?.eventAttendance) },
  ];
  if (settings.showRepairSpend) {
    metrics.push({ name: "Repair spending", value: money.format(totals.repairSpend), detail: change(totals.repairSpend, previous?.repairSpend) });
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <section aria-labelledby="executive-overview" className="flex flex-col gap-5 rounded-xl bg-[#132337] px-5 py-6 text-white sm:px-7 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h2 id="executive-overview" className="font-serif text-2xl leading-tight font-semibold sm:text-3xl">Campus operations overview</h2>
          <p className="mt-2 text-sm text-[#d1dfed]" aria-live="polite">JDJS University · {range} · Sample data</p>
        </div>
        <div className="grid w-full gap-3 sm:grid-cols-[minmax(10rem,1fr)_auto] xl:w-auto">
          <div className="space-y-1.5">
            <label htmlFor="executive-period" className="block text-xs font-semibold text-[#e0eaf3]">Reporting period</label>
            <select id="executive-period" value={reportingPeriod} onChange={(event) => setReportingPeriod(event.target.value as Period)} className={selectStyle}>
              {Object.entries(SETTING_CHOICES.executivePeriod).map(([months, label]) => <option key={months} value={months}>{label}</option>)}
            </select>
          </div>
          <button type="button" onClick={() => setReportingPeriod(settings.executivePeriod)}
            disabled={reportingPeriod === settings.executivePeriod}
            className="h-10 cursor-pointer self-end rounded-lg border border-white/30 px-4 text-sm font-semibold hover:bg-white/10 disabled:cursor-default disabled:opacity-50"
          >
            Reset period
          </button>
        </div>
      </section>

      <dl aria-label="Key operating metrics" className={`grid gap-3 sm:grid-cols-2 sm:gap-4 ${settings.showRepairSpend ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {metrics.map(({ name, value, detail }) => (
          <div key={name} className={`${panel} px-4 py-4 sm:px-5`}>
            <dt className="text-sm font-medium text-slate-600">{name}</dt>
            <dd className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums 2xl:text-3xl">{value}</dd>
            <dd className="mt-1.5 text-xs leading-5 text-slate-600">{detail}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(19rem,1fr)]">
        <OperationsTrend months={months} totals={monthlyTotals} initialMetric={settings.executiveMetric} reduceMotion={settings.reduceMotion} />
        <RepairStatus totals={totals} reduceMotion={settings.reduceMotion} />
      </div>

    </div>
  );
}
