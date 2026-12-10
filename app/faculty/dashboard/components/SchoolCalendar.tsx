"use client";

import { useState } from "react";
import { singaporeDate, type CalendarEvent, type CalendarSource } from "@/lib/school-calendar";

const SOURCES = {
  admissions: { label: "Admissions", dot: "bg-[#244a70]", tag: "bg-[#e7eff8] text-[#173b61]" },
  course: { label: "Course Faculty", dot: "bg-[#94701b]", tag: "bg-[#f8efda] text-[#694910]" },
  institutional: { label: "Institutional", dot: "bg-[#13746b]", tag: "bg-[#e3f4ee] text-[#135c51]" },
} satisfies Record<CalendarSource, { label: string; dot: string; tag: string }>;

const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const calendarMonth = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const calendarDay = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const calendarButton = "flex min-h-9 cursor-pointer items-center justify-center rounded-lg border border-[#132337]/15 bg-white px-3 py-1.5 text-sm font-semibold text-[#132337] hover:bg-[#eef2f6] focus-visible:outline-2 focus-visible:outline-[#376186] disabled:opacity-50";
const calendarLayout = "mt-4 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5 xl:flex xl:flex-col xl:overflow-hidden";
const calendarPanels = "mt-4 grid min-h-0 gap-4 xl:flex-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(14rem,1fr)] xl:grid-rows-[minmax(0,1fr)] xl:items-start";
const monthPanel = "min-h-0 min-w-0 max-h-full overflow-y-auto overscroll-contain rounded-xl border border-[#132337]/10 bg-[#f5f7f9] p-2 sm:p-4";
const weekdayGrid = "mb-1.5 grid grid-cols-7 gap-1 text-center sm:mb-2 sm:gap-2";
const monthGrid = "grid auto-rows-[2.75rem] grid-cols-7 gap-1.5 sm:auto-rows-[3rem] sm:gap-2 xl:auto-rows-[3.5rem]";
const monthSlots = 42;

function Weekdays() {
  return (
    <div className={weekdayGrid}>
      {WEEKDAYS.map((label) => (
        <span key={label} className="py-1.5 text-[10px] font-semibold tracking-wide text-slate-600 sm:text-xs">{label}</span>
      ))}
    </div>
  );
}

export function SchoolCalendarSkeleton() {
  return (
    <div role="status" className={calendarLayout}>
      <span className="sr-only">Loading calendar dates…</span>
      <div aria-hidden="true" className="flex shrink-0 flex-wrap justify-between gap-3 motion-safe:animate-pulse">
        <div className="flex items-center gap-2">
          <span className="size-9 rounded-lg bg-slate-100" />
          <span className="h-5 w-28 rounded bg-slate-200 sm:w-36" />
          <span className="size-9 rounded-lg bg-slate-100" />
          <span className="h-9 w-16 rounded-lg bg-slate-100" />
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="h-9 w-44 max-w-full rounded-lg bg-slate-100" />
          <span className="h-9 w-32 rounded-lg bg-slate-100" />
          <span className="h-9 w-16 rounded-lg bg-slate-100" />
        </div>
      </div>
      <div aria-hidden="true" className={calendarPanels}>
        <div className={monthPanel}>
          <Weekdays />
          <div className={monthGrid} data-calendar-grid>
            {Array.from({ length: monthSlots }, (_, index) => (
              <div key={index} className="grid place-items-center rounded-[10px] bg-white">
                <span className="size-3 rounded bg-slate-200 motion-safe:animate-pulse" />
              </div>
            ))}
          </div>
        </div>
        <div className="max-h-full min-h-0 overflow-hidden rounded-xl border border-[#132337]/12 bg-[#f8fafc]">
          <div className="space-y-2 border-b border-[#132337]/10 px-4 py-3 motion-safe:animate-pulse">
            <div className="h-4 w-28 rounded bg-slate-200" />
            <div className="h-3 w-16 rounded bg-slate-200" />
          </div>
          <div className="space-y-2 p-3 motion-safe:animate-pulse">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="space-y-2 rounded-lg border border-[#132337]/10 bg-white px-3 py-2.5">
                <div className="h-4 w-20 rounded bg-slate-100" />
                <div className="h-4 w-3/4 rounded bg-slate-200" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function utcDay(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

function monthBounds(month: string) {
  const first = utcDay(`${month}-01`);
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return { first, days, start: `${month}-01`, end: `${month}-${days}` };
}

function initialMonth(today: string, events: CalendarEvent[]) {
  const current = today.slice(0, 7);
  const { start, end } = monthBounds(current);
  if (events.some((event) => event.start <= end && event.end >= start)) return current;
  const upcoming = events.find((event) => event.start > end);
  return upcoming?.start.slice(0, 7) ?? current;
}

function dateLabel(event: CalendarEvent) {
  const first = shortDay.format(utcDay(event.start));
  return event.end === event.start ? first : `${first}–${shortDay.format(utcDay(event.end))}`;
}

export function SchoolCalendar({ events, hidden, refreshing, onRefresh, onEdit }: {
  events: CalendarEvent[];
  hidden: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onEdit: (id: string) => void;
}) {
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  const [today] = useState(() => singaporeDate(new Date()));
  const [month, setMonth] = useState(() => initialMonth(today, sorted));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [source, setSource] = useState<CalendarSource | "all">("all");
  const { first, days, start, end } = monthBounds(month);
  const dates = sorted.filter((event) => event.start <= end && event.end >= start &&
    (source === "all" || source === event.source));
  const agenda = selectedDay
    ? dates.filter((event) => event.start <= selectedDay && event.end >= selectedDay)
    : dates;
  const leading = first.getUTCDay();

  function changeMonth(value: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value < "1900-01" || value > "9999-12") return;
    setMonth(value);
    setSelectedDay(null);
  }

  function moveMonth(step: number) {
    const adjacent = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + step, 1));
    changeMonth(adjacent.toISOString().slice(0, 7));
  }

  if (hidden) return null;

  return (
    <div className={calendarLayout}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)} className={calendarButton}>‹</button>
          <h3 aria-live="polite" className="min-w-28 text-center text-sm font-semibold sm:min-w-36 sm:text-base">
            {calendarMonth.format(first)}
          </h3>
          <button type="button" aria-label="Next month" onClick={() => moveMonth(1)} className={calendarButton}>›</button>
          <button type="button" className={calendarButton} onClick={() => {
            changeMonth(today.slice(0, 7));
            setSelectedDay(today);
          }}>
            Today
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="school-calendar-month" className="sr-only">Jump to month</label>
          <input id="school-calendar-month" type="month" min="1900-01" max="9999-12" value={month}
            className="min-h-9 w-44 max-w-full rounded-lg border border-[#132337]/15 bg-white px-2.5 text-sm"
            onChange={(event) => changeMonth(event.target.value)} />
          <label htmlFor="school-calendar-source" className="sr-only">Calendar source</label>
          <select id="school-calendar-source" value={source} onChange={(event) => setSource(event.target.value as CalendarSource | "all")}
            className="min-h-9 rounded-lg border border-[#132337]/15 bg-white px-2.5 text-sm">
            <option value="all">All calendars</option>
            {Object.entries(SOURCES).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <button type="button" className={calendarButton} onClick={onRefresh} disabled={refreshing}>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      <div className={calendarPanels}>
        <div className={monthPanel}>
          <Weekdays />
          <div className={monthGrid} data-calendar-grid>
            {Array.from({ length: monthSlots }, (_, index) => {
              const day = index - leading + 1;
              if (day < 1 || day > days) return <div key={index} aria-hidden="true" />;
              const date = `${month}-${String(day).padStart(2, "0")}`;
              const entries = dates.filter((event) => event.start <= date && event.end >= date);
              const dots = [...new Set(entries.map((event) => event.source))];
              const selected = date === selectedDay;
              const todayTile = date === today;
              return (
                <button key={index} type="button"
                  aria-label={`${calendarDay.format(utcDay(date))}, ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
                  aria-pressed={selected}
                  aria-current={todayTile ? "date" : undefined}
                  onClick={() => setSelectedDay((current) => current === date ? null : date)}
                  className={`relative flex min-w-0 cursor-pointer items-center justify-center rounded-[10px] border-2 text-xs tabular-nums motion-safe:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186] sm:text-sm ${
                    selected
                      ? "border-[#d4a037] bg-[#132337] font-semibold text-white"
                      : todayTile
                        ? "border-[#d4a037] bg-white font-semibold text-[#132337] hover:bg-[#edf3f9]"
                        : `border-transparent bg-white hover:bg-[#eaf0f7] ${entries.length ? "font-semibold text-[#132337]" : "font-medium text-slate-500"}`
                  }`}
                >
                  <span className={entries.length ? "-translate-y-0.5" : ""}>{day}</span>
                  {dots.length > 0 && (
                    <span className="absolute inset-x-0 bottom-1.5 flex justify-center gap-0.5 sm:bottom-2 sm:gap-1" aria-hidden="true">
                      {dots.map((category) => <span key={category} className={`size-1 rounded-full sm:size-1.5 ${selected ? "bg-[#efc66b]" : SOURCES[category].dot}`} />)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <section aria-labelledby="school-calendar-agenda" className="flex max-h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#132337]/12 bg-[#f8fafc]">
          <div className="flex shrink-0 flex-wrap items-start justify-between gap-2 border-b border-[#132337]/10 px-4 py-3">
            <div>
              <h4 id="school-calendar-agenda" className="text-sm font-semibold">
                {selectedDay ? calendarDay.format(utcDay(selectedDay)) : "Month schedule"}
              </h4>
              <p className="mt-1 text-xs text-slate-600">{agenda.length} {agenda.length === 1 ? "entry" : "entries"}</p>
            </div>
            {selectedDay && (
              <button type="button" className="cursor-pointer text-xs font-semibold text-[#244a70] underline" onClick={() => setSelectedDay(null)}>
                Show whole month
              </button>
            )}
          </div>
          {agenda.length > 0 ? (
            <div key={`${selectedDay ?? month}:${source}`} role="region" aria-label="Calendar entries" tabIndex={0}
              className="max-h-[40dvh] min-h-0 overflow-y-auto overscroll-contain p-3 [scrollbar-color:#9badbd_transparent] [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] xl:max-h-none">
              <ul className="space-y-2">
                {agenda.map((event) => {
                  const category = SOURCES[event.source];
                  const recordId = event.recordId;
                  return (
                    <li key={event.id} className="rounded-lg border border-[#132337]/10 bg-white px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${category.tag}`}>{category.label}</span>
                        <time dateTime={event.start} className="text-xs font-medium text-slate-600">{dateLabel(event)}</time>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold wrap-break-word">{event.title}</p>
                      {event.detail && <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 wrap-break-word">{event.detail}</p>}
                      {recordId && (
                        <button type="button" onClick={() => onEdit(recordId)} aria-label={`Edit ${event.title}`}
                          className="mt-2 cursor-pointer text-xs font-semibold text-[#244a70] underline">Edit entry</button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="m-3 rounded-lg border border-dashed border-[#132337]/15 p-3 text-sm text-slate-600">
              {selectedDay ? "No entries on this date." : "No entries in this month for the selected calendars."}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
