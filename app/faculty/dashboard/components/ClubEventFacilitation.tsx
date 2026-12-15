"use client";

import { useEffect, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { VinViewResult } from "@/assistant/components/VinViewResult";
import type { ClubEvent, ClubEventFeed } from "@/lib/club-events";

type Scope = "all" | "upcoming" | "past";
type Result = { key: string; data: ClubEventFeed } | { key: string; error: string };

const searchDelay = 300;
const summaryMetrics = [
  ["Event records", "totalEvents"],
  ["Dated today or later", "upcomingDates"],
  ["Club records", "totalClubs"],
] as const;
const control = "min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const button = `${control} cursor-pointer font-semibold transition-colors hover:bg-slate-100 disabled:cursor-default disabled:opacity-50`;
const rowGrid = "grid gap-3 px-4 py-4 sm:px-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] xl:gap-5";
const count = new Intl.NumberFormat("en-PH");
const date = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
const time = new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const statusColors = new Map([
  ["approved", "bg-emerald-50 text-emerald-900"],
  ["completed", "bg-emerald-50 text-emerald-900"],
  ["pending", "bg-amber-50 text-amber-900"],
  ["under review", "bg-amber-50 text-amber-900"],
  ["rejected", "bg-rose-50 text-rose-900"],
  ["cancelled", "bg-rose-50 text-rose-900"],
  ["canceled", "bg-rose-50 text-rose-900"],
]);

function eventDate(value: string | null) {
  const text = value?.trim();
  if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return text || "Date not set";
  const parsed = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(+parsed) ? text : date.format(parsed);
}

function eventTime(value: string | null) {
  const text = value?.trim();
  if (!text || !/^\d{2}:\d{2}(:\d{2})?$/.test(text)) return text;
  const parsed = new Date(`2000-01-01T${text.length === 5 ? `${text}:00` : text}Z`);
  return Number.isNaN(+parsed) ? text : time.format(parsed);
}

function Status({ value }: { value: string }) {
  const words = value.trim().replace(/[_-]+/g, " ");
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  const color = statusColors.get(words.toLowerCase()) ?? "bg-slate-100 text-slate-700";
  return <span className={`inline-block max-w-full rounded-md px-2 py-1 text-xs font-semibold wrap-anywhere ${color}`}>{label}</span>;
}

function EventRow({ event }: { event: ClubEvent }) {
  const hours = [eventTime(event.start_time), eventTime(event.end_time)].filter(Boolean).join(" – ");
  return (
    <li className={`${rowGrid} grid-cols-2 text-sm wrap-anywhere`}>
      <div className="col-span-2 xl:col-span-1">
        <h3 className="font-semibold text-[#132337]">{event.name?.trim() || "Untitled event"}</h3>
        <p className="mt-0.5 text-slate-600">{[event.club_name, event.category].filter(Boolean).join(" · ") || "Club not listed"}</p>
      </div>
      <div>
        <p className="text-xs font-medium text-slate-600 xl:sr-only">Date and time</p>
        <p className="font-medium">{eventDate(event.event_date)}</p>
        {hours && <p className="mt-0.5 text-slate-600">{hours}</p>}
      </div>
      <div>
        <p className="text-xs font-medium text-slate-600 xl:sr-only">Venue</p>
        <p>{event.venue?.trim() || "Venue not set"}</p>
        {event.target_participants !== null && <p className="mt-0.5 text-slate-600">{count.format(event.target_participants)} participant target</p>}
      </div>
      <div className="col-span-2 flex flex-wrap items-start gap-2 xl:col-span-1">
        <div>
          <p className="mb-0.5 text-xs text-slate-600">Event</p>
          <Status value={event.status?.trim() || "Unspecified"} />
        </div>
        <div>
          <p className="mb-0.5 text-xs text-slate-600">Review</p>
          <Status value={event.review_status?.trim() || "Unspecified"} />
        </div>
      </div>
    </li>
  );
}

export function ClubEventFacilitation() {
  const [input, setInput] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<Scope>("all");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  useVinView("Club Event Facilitation", { scope, q: search, page: String(page) });
  const [result, setResult] = useState<Result | null>(null);
  const query = new URLSearchParams({ q: search, scope, page: String(page) }).toString();
  const key = `${query}:${refresh}`;
  const current = result?.key === key ? result : null;
  const feed = current && "data" in current ? current.data : null;
  const error = current && "error" in current ? current.error : null;
  const lastPage = feed ? Math.ceil(feed.matches / feed.pageSize) : 0;
  const nextSearch = input.trim();

  useEffect(() => {
    if (isComposing || nextSearch === search) return;
    const timer = window.setTimeout(() => {
      setSearch(nextSearch);
      setPage(1);
    }, searchDelay);
    return () => window.clearTimeout(timer);
  }, [isComposing, nextSearch, search]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadEvents() {
      try {
        const response = await fetch(`/api/faculty/club-events?${query}`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error || "Club events could not be loaded.");
        }
        const data: ClubEventFeed = await response.json();
        if (!controller.signal.aborted) setResult({ key, data });
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = error instanceof Error ? error.message : "Club events could not be loaded.";
          setResult({ key, error: message === "Failed to fetch" ? "Check your connection and try again." : message });
        }
      }
    }
    void loadEvents();
    return () => controller.abort();
  }, [key, query]);

  return (
    <section aria-labelledby="club-events-heading" className="flex h-full min-h-0 flex-col gap-5 [@media(max-height:40rem)]:overflow-y-auto [@media(max-height:40rem)]:overscroll-contain">
      <VinViewResult loading={!current} error={error} count={feed?.events.length} />
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="club-events-heading" className="font-serif text-2xl font-semibold">Event register</h2>
          <p className="mt-1 text-sm text-slate-600">Track club event schedules, venues, and review decisions.</p>
        </div>
        <button type="button" onClick={() => setRefresh((value) => value + 1)} disabled={!current} className={button}>
          Refresh events
        </button>
      </div>

      <dl
        aria-busy={!current}
        className="grid shrink-0 grid-cols-3 divide-x divide-[#132337]/10 rounded-xl border border-[#132337]/10 bg-white"
      >
        {summaryMetrics.map(([label, field]) => (
          <div key={field} data-vin-tour={`club-${field}`} className="min-w-0 px-3 py-3 sm:px-5">
            <dt className="min-h-8 text-xs leading-4 font-medium text-slate-600 sm:min-h-0 sm:text-sm">{label}</dt>
            <dd className="mt-1 flex h-7 items-center text-lg font-semibold tabular-nums sm:text-xl">
              {feed ? count.format(feed[field]) : error ? (
                <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></>
              ) : (
                <span aria-hidden="true" className="h-4 w-8 rounded bg-slate-200 motion-safe:animate-pulse" />
              )}
            </dd>
          </div>
        ))}
      </dl>

      <div data-vin-tour="club-records" className="flex min-h-0 flex-1 flex-col overflow-clip rounded-xl border border-[#132337]/10 bg-white [@media(max-height:40rem)]:flex-none">
        <div
          role="search"
          aria-label="Filter club events"
          data-vin-tour="club-filters"
          className="flex shrink-0 flex-wrap items-end gap-3 border-b border-[#132337]/10 px-4 py-4 sm:px-5"
        >
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium sm:max-w-sm">
            Event name
            <input
              data-vin-control="search"
              type="search"
              className={control}
              placeholder="Search events"
              value={input}
              maxLength={100}
              onChange={(event) => setInput(event.currentTarget.value)}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
            />
          </label>
          <label className="flex basis-full flex-col gap-1.5 text-sm font-medium sm:basis-auto">
            Event date
            <select data-vin-control="scope" className={control} value={scope} onChange={(event) => {
              setScope(event.target.value as Scope);
              setPage(1);
            }}>
              <option value="all">All dates</option>
              <option value="upcoming">Today and later</option>
              <option value="past">Past dates</option>
            </select>
          </label>
        </div>

        {!current && (
          <div className="space-y-3 px-4 py-6 sm:px-5" role="status">
            <p className="text-sm text-slate-600">Loading club events…</p>
            <div aria-hidden="true" className="h-3 w-2/3 rounded bg-slate-100 motion-safe:animate-pulse" />
            <div aria-hidden="true" className="h-3 w-1/2 rounded bg-slate-100 motion-safe:animate-pulse" />
          </div>
        )}
        {error && <p role="alert" className="px-4 py-6 text-sm text-slate-700 sm:px-5">{error}</p>}
        {feed && (
          <>
            {feed.events.length > 0 ? (
              <div
                data-vin-scroll="records" role="region"
                aria-label="Event results"
                tabIndex={0}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:#8d9eaf_#f4f6f9] [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] [@media(max-height:40rem)]:flex-none [@media(max-height:40rem)]:overflow-visible"
              >
                <div aria-hidden="true" className={`${rowGrid} sticky top-0 z-10 hidden border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 xl:grid`}>
                  <span>Event and club</span><span>Date and time</span><span>Venue</span><span>Status</span>
                </div>
                <ul aria-label="Club event records" className="divide-y divide-slate-200">
                  {feed.events.map((event) => <EventRow key={event.id} event={event} />)}
                </ul>
              </div>
            ) : (
              <p className="px-4 py-8 text-sm text-slate-600 sm:px-5" role="status">
                {page > 1 ? "This page has no records. Return to the first page to see the latest results."
                  : search || scope !== "all" ? "No events match these filters. Try another name or date range."
                    : "No club events have been submitted yet."}
              </p>
            )}
            {(page > 1 || lastPage > 1) && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#132337]/10 px-4 py-3 sm:px-5">
                <p className="text-sm text-slate-600" aria-live="polite">
                  {feed.events.length ? `Page ${count.format(page)} of ${count.format(lastPage)}` : ""}
                </p>
                <div className="flex flex-wrap gap-2">
                  {feed.events.length === 0 && <button type="button" className={button} onClick={() => setPage(1)}>First page</button>}
                  <button data-vin-control="previous" type="button" className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
                  <button data-vin-control="next" type="button" className={button} disabled={page >= lastPage} onClick={() => setPage(page + 1)}>Next</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
