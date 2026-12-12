import { campusEvents, countClubEvents, countClubs, getClubDatabase, readCampusClubs, readClubAnalyticsData, type AnalyticsEvent } from "@/lib/club-events-data";
import { NextResponse } from "next/server";
import type { ClubAnalytics, ClubEvent, ClubEventFeed } from "@/lib/club-events";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";

const pageSize = 15;
const headers = { "Cache-Control": "private, no-store" };
const eventColumns = "id,name,club_name,category,event_date,start_time,end_time,venue,target_participants,status,review_status";
const localDate = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Manila",
});

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

function withinScope(event: AnalyticsEvent, scope: string, today: string) {
  const date = event.event_date;
  return scope === "all" || Boolean(date && (scope === "upcoming" ? date >= today : date < today));
}

function campusEventFeed(events: ClubEvent[], { today, search, scope, offset }: {
  today: string; search: string; scope: string; offset: number;
}) {
  const needle = search.toLowerCase();
  const matches = events.filter((event) => withinScope(event, scope, today) && event.name.toLowerCase().includes(needle));
  matches.sort((a, b) => {
    if (a.event_date === b.event_date) return a.id.localeCompare(b.id);
    if (a.event_date === null) return 1;
    if (b.event_date === null) return -1;
    return scope === "upcoming" ? a.event_date.localeCompare(b.event_date) : b.event_date.localeCompare(a.event_date);
  });
  return {
    events: matches.slice(offset, offset + pageSize),
    totalEvents: events.length,
    upcomingDates: events.filter((event) => withinScope(event, "upcoming", today)).length,
    matches: matches.length,
  };
}

function summarizeEvents(events: AnalyticsEvent[], clubCount: number): ClubAnalytics {
  const months = new Map<string, number>();
  const categories = new Map<string, number>();
  const reviews = new Map<string, number>();
  let participantTarget = 0;
  let eventsWithTarget = 0;
  let undatedCount = 0;

  function increment(group: Map<string, number>, label: string) {
    group.set(label, (group.get(label) ?? 0) + 1);
  }

  for (const event of events) {
    const date = event.event_date ?? "";
    if (/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(date)) increment(months, date.slice(0, 7));
    else undatedCount++;

    const category = event.category?.trim() || "Uncategorized";
    const review = event.review_status?.trim().toLowerCase().replace(/[_-]+/g, " ") || "unspecified";
    increment(categories, category);
    increment(reviews, review.charAt(0).toUpperCase() + review.slice(1));

    if (event.target_participants !== null && Number.isFinite(event.target_participants) && event.target_participants >= 0) {
      participantTarget += event.target_participants;
      eventsWithTarget++;
    }
  }

  function breakdown(values: Map<string, number>) {
    return [...values].map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }

  return {
    eventCount: events.length,
    clubCount,
    participantTarget,
    eventsWithTarget,
    undatedCount,
    months: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count })),
    reviews: breakdown(reviews),
    categories: breakdown(categories),
  };
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to view club events.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("Club events require an active Super Administrator account with a personal password.", 403);
    }

    const club = getClubDatabase();
    if (!club) {
      return fail("The club database connection is not configured on this server.", 503);
    }

    const params = new URL(request.url).searchParams;
    const view = params.get("view") ?? "register";
    const page = Number(params.get("page") ?? "1");
    const scope = params.get("scope") ?? "all";
    const search = (params.get("q") ?? "").trim();
    if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / pageSize) ||
      !["register", "analytics"].includes(view) || !["all", "upcoming", "past"].includes(scope) || search.length > 100) {
      return fail("Check the search and date filters and try again.", 400);
    }

    const dateParts = localDate.formatToParts();
    const datePart = (type: Intl.DateTimeFormatPartTypes) => dateParts.find((part) => part.type === type)?.value;
    const today = `${datePart("year")}-${datePart("month")}-${datePart("day")}`;
    const offset = (page - 1) * pageSize;
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);

    if (view === "analytics") {
      const { events, clubCount } = await readClubAnalyticsData(club, signal);
      const analytics = summarizeEvents(events.filter((event) => withinScope(event, scope, today)), clubCount);
      return NextResponse.json(analytics, { headers });
    }

    const events = club.from("club_events").select(eventColumns, { count: "exact" });
    if (scope === "upcoming") events.gte("event_date", today);
    if (scope === "past") events.lt("event_date", today).neq("event_date", "");
    if (search) events.ilike("name", `%${search.replace(/[\\%_*]/g, "\\$&")}%`);

    const [records, total, upcoming, clubs] = await Promise.all([
      events.order("event_date", { ascending: scope === "upcoming", nullsFirst: false })
        .order("id").range(offset, offset + pageSize - 1).abortSignal(signal),
      countClubEvents(club, signal),
      club.from("club_events").select("id", { count: "exact", head: true })
        .gte("event_date", today).abortSignal(signal),
      countClubs(club, signal),
    ]);

    // PostgREST returns 416 when a requested page now lies beyond the last row.
    if ((records.error && records.status !== 416) || total.error || upcoming.error || clubs.error ||
      total.count === null || upcoming.count === null || clubs.count === null) {
      return fail("The club database did not return records. Try refreshing in a moment.", 503);
    }

    const normalizedFeed = {
      events: (records.data ?? []) as ClubEvent[],
      totalEvents: total.count,
      upcomingDates: upcoming.count,
      matches: records.count ?? 0,
    };
    const campusClubs = total.count === 0 || clubs.count === 0
      ? await readCampusClubs(club, signal, total.count === 0)
      : [];
    const feed = total.count === 0
      ? campusEventFeed(campusEvents(campusClubs), { today, search, scope, offset })
      : normalizedFeed;

    return NextResponse.json({
      ...feed,
      totalClubs: clubs.count || campusClubs.length,
      pageSize,
    } satisfies ClubEventFeed, { headers });
  } catch {
    return fail("Club events could not be loaded. Try refreshing in a moment.", 503);
  }
}
