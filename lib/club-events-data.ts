import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ClubEvent } from "@/lib/club-events";

const analyticsColumns = "id,name,club_name,category,event_date,target_participants,review_status";
export type AnalyticsEvent = Pick<ClubEvent, "id" | "name" | "club_name" | "category" | "event_date" | "target_participants" | "review_status">;

export function getClubDatabase() {
  const url = process.env.CLUB_URL?.trim();
  const key = process.env.CLUB_SECRET_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

type CampusClub = {
  id: string;
  application_name: string | null;
  branding_title: string | null;
  event_data: unknown;
};

function nonemptyText(value: unknown) {
  return typeof value === "string" ? value.trim() || null : null;
}

function campusEvent(value: unknown, club: CampusClub): ClubEvent | null {
  if (!value || typeof value !== "object") return null;
  const event = value as Record<string, unknown>;
  const id = nonemptyText(event.id);
  if (!id) return null;
  const review = event.review as { status?: unknown } | null | undefined;
  return {
    id: createHash("sha256").update(JSON.stringify([club.id, id])).digest("hex"),
    name: nonemptyText(event.name) ?? "",
    club_name: nonemptyText(club.application_name) ?? nonemptyText(club.branding_title),
    category: nonemptyText(event.category),
    event_date: nonemptyText(event.date),
    start_time: nonemptyText(event.startTime),
    end_time: nonemptyText(event.endTime),
    venue: nonemptyText(event.venue),
    target_participants: typeof event.targetParticipants === "number" ? event.targetParticipants : null,
    status: nonemptyText(event.status),
    review_status: nonemptyText(review?.status),
  };
}

export async function readCampusClubs(club: SupabaseClient, signal: AbortSignal, includeEvents: boolean) {
  const columns = includeEvents
    ? "id,application_name:data->account->application->>clubName,branding_title:data->branding->>title,event_data:data->events"
    : "id";
  const clubs: CampusClub[] = [];
  const batchSize = 100;
  for (;;) {
    const { data, count, error } = await club.from("campus_records").select(columns, { count: "exact" })
      .eq("kind", "club").order("id").range(clubs.length, clubs.length + batchSize - 1)
      .abortSignal(signal).returns<CampusClub[]>();
    if (error || count === null || !data) throw new Error("Could not read campus club records");
    clubs.push(...data);
    if (clubs.length >= count) return clubs;
    if (data.length === 0) throw new Error("Campus club records did not return the expected page");
  }
}

export function campusEvents(clubs: CampusClub[]) {
  return clubs.flatMap((club) => Array.isArray(club.event_data)
    ? club.event_data.flatMap((entry) => campusEvent(entry, club) ?? [])
    : []);
}

async function readAnalyticsEvents(club: SupabaseClient, signal: AbortSignal) {
  const events: AnalyticsEvent[] = [];
  const batchSize = 250;
  for (;;) {
    const { data, count, error } = await club.from("club_events").select(analyticsColumns, { count: "exact" })
      .order("id").range(events.length, events.length + batchSize - 1)
      .abortSignal(signal).returns<AnalyticsEvent[]>();
    if (error || count === null || !data) throw new Error("Could not read club events");
    events.push(...data);
    if (events.length >= count) return events;
    if (data.length === 0) throw new Error("Club events did not return the expected page");
  }
}

export function countClubEvents(club: SupabaseClient, signal: AbortSignal) {
  return club.from("club_events").select("id", { count: "exact", head: true }).abortSignal(signal);
}

export function countClubs(club: SupabaseClient, signal: AbortSignal) {
  return club.from("clubs").select("club_name", { count: "exact", head: true }).abortSignal(signal);
}

export async function readClubAnalyticsData(club: SupabaseClient, signal: AbortSignal) {
  const [events, clubs] = await Promise.all([countClubEvents(club, signal), countClubs(club, signal)]);
  if (events.error || clubs.error || events.count === null || clubs.count === null) {
    throw new Error("Could not read club database counts");
  }

  const campus = events.count === 0 || clubs.count === 0
    ? await readCampusClubs(club, signal, events.count === 0)
    : [];
  const rows = events.count === 0 ? campusEvents(campus) : await readAnalyticsEvents(club, signal);
  return { events: rows, clubCount: clubs.count || campus.length };
}
