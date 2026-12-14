import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AUDIT_ACTIVITY_LIMIT, AUDIT_MODULES, type AuditEvent, type AuditFeed, type AuditModule, type AuditOutcome } from "@/lib/audit-activity";
import { countClubEvents, getClubDatabase, readCampusClubs } from "@/lib/club-events-data";
import { CONNECTED_SITES, isConnectedSite } from "@/lib/connected-site-admins";
import { getEquipmentDatabase } from "@/lib/equipment-borrowing-data";
import { getRepairDatabase } from "@/lib/maintenance-repairs-data";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

type Entry = Omit<AuditEvent, "id" | "timestamp" | "actor" | "module"> & {
  key: string;
  timestamp: string | null;
  actor?: string;
  facultyId?: string;
};
type Stream = { module: AuditModule; read: () => Promise<Entry[] | null> };
type CreatedRow = { id: string; created_at: string };
type ApplicantRow = { id: string; program: string | null };
type ClubMilestone = { id: string; name: string | null; submitted_at: string | null; decided_at: string | null; review_status: string | null };
type EquipmentAuditRow = {
  id: string;
  timestamp: string;
  actor_name: string | null;
  actor_email: string | null;
  action: string | null;
  target: string | null;
  category: string | null;
  details: string | null;
};

function summary(...fields: (string | null | undefined)[]) {
  return fields.map((field) => field?.trim()).filter(Boolean).join(" · ");
}

function milestone(key: string, timestamp: string | null, action: string, record: string, details: Partial<Pick<Entry, "actor" | "facultyId" | "outcome">> = {}): Entry {
  return { key, timestamp, action, record, outcome: "Success", ...details };
}

async function recent<T>(database: SupabaseClient, signal: AbortSignal,
  table: string, columns: string, time: string, key: string, filter?: { column: string; value: string | boolean }) {
  const query = database.from(table).select(columns).not(time, "is", null);
  if (filter) query.eq(filter.column, filter.value);
  const { data, error } = await query.order(time, { ascending: false }).order(key)
    .limit(AUDIT_ACTIVITY_LIMIT).abortSignal(signal).returns<T[]>();
  if (error || !data) throw new Error("Activity source could not be read");
  return data;
}

function clubEntry(event: ClubMilestone, kind: "submitted" | "decided") {
  const status = event.review_status?.trim().toLowerCase();
  const record = event.name?.trim() || "Club event";
  if (kind === "submitted") return milestone(`submit:${event.id}`, event.submitted_at, "Submitted club event for review", record);
  if (status === "approved") return milestone(`decision:${event.id}`, event.decided_at, "Approved club event", record);
  if (status === "rejected" || status === "denied") {
    return milestone(`decision:${event.id}`, event.decided_at, "Rejected club event", record, { outcome: "Denied" });
  }
  return milestone(`decision:${event.id}`, event.decided_at, "Recorded club event review", record, { outcome: "Recorded" });
}

function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function readClubActivity(signal: AbortSignal) {
  const database = getClubDatabase();
  if (!database) return null;
  const count = await countClubEvents(database, signal);
  if (count.error || count.count === null) throw new Error("Club event history could not be read");
  if (count.count > 0) {
    const columns = "id,name,submitted_at,decided_at,review_status";
    const [submitted, decided] = await Promise.all([
      recent<ClubMilestone>(database, signal, "club_events", columns, "submitted_at", "id"),
      recent<ClubMilestone>(database, signal, "club_events", columns, "decided_at", "id"),
    ]);
    return [...submitted.map((row) => clubEntry(row, "submitted")), ...decided.map((row) => clubEntry(row, "decided"))];
  }

  const clubs = await readCampusClubs(database, signal, true);
  const events = clubs.flatMap((club) => Array.isArray(club.event_data) ? club.event_data.flatMap((value: unknown) => {
    if (!value || typeof value !== "object") return [];
    const event = value as Record<string, unknown>;
    const id = text(event.id);
    if (!id) return [];
    const review = event.review as Record<string, unknown> | null | undefined;
    return [{
      id: JSON.stringify([club.id, id]), name: text(event.name), submitted_at: text(review?.submittedAt),
      decided_at: text(review?.decidedAt), review_status: text(review?.status),
    }];
  }) : []);
  function latest(kind: "submitted" | "decided") {
    return events.map((event) => clubEntry(event, kind))
      .filter((entry) => entry.timestamp && Number.isFinite(Date.parse(entry.timestamp)))
      .sort((a, b) => Date.parse(b.timestamp ?? "") - Date.parse(a.timestamp ?? "")).slice(0, AUDIT_ACTIVITY_LIMIT);
  }
  return [...latest("submitted"), ...latest("decided")];
}

function equipmentOutcome(action: string | null): AuditOutcome {
  // Classify explicit events from the source log; unknown actions retain their
  // recorded status rather than implying that an operation succeeded.
  switch (action?.trim().toLowerCase()) {
    case "request declined":
      return "Denied";
    case "member signed in":
    case "profile updated":
    case "account registered & verified":
    case "request approved":
    case "borrow request submitted":
    case "facility request submitted":
    case "password changed":
    case "item returned":
    case "equipment added":
    case "equipment updated":
    case "equipment removed":
    case "facility updated":
    case "member deactivated":
      return "Success";
    default:
      return "Recorded";
  }
}

async function readEquipmentActivity(signal: AbortSignal) {
  const database = getEquipmentDatabase();
  if (!database) return null;

  // Cast bigint IDs to text so PostgREST does not round them in JSON numbers.
  const rows = await recent<EquipmentAuditRow>(database, signal, "audit_logs",
    "id::text,timestamp,actor_name,actor_email,action,target,category,details", "timestamp", "id");
  return rows.map((row) => milestone(
    `equipment-audit:${row.id}`, row.timestamp,
    text(row.action) ?? "Recorded equipment activity",
    summary(row.target, row.category, row.details),
    { actor: text(row.actor_name) ?? text(row.actor_email) ?? undefined, outcome: equipmentOutcome(row.action) },
  ));
}

async function readRepairActivity(signal: AbortSignal) {
  const database = getRepairDatabase();
  if (!database) return null;

  const rows = await recent<{
    id: number;
    created_at: string;
    title: string | null;
    actor: string | null;
    related_request_id: string | null;
    category: string | null;
  }>(database, signal, "activity_logs", "id,created_at,title,actor,related_request_id,category", "created_at", "id");
  return rows.map((row) => milestone(
    `repair-activity:${row.id}`, row.created_at,
    text(row.title) ?? "Recorded repair activity",
    summary(row.related_request_id, row.category),
    { actor: text(row.actor) ?? undefined, outcome: "Recorded" },
  ));
}

async function facultyNames(database: SupabaseClient, ids: string[], signal: AbortSignal) {
  const names = new Map<string, string>();
  const batchSize = 50;
  for (let index = 0; index < ids.length; index += batchSize) {
    const { data, error } = await database.from("faculty_users").select("id,full_name")
      .in("id", ids.slice(index, index + batchSize)).abortSignal(signal);
    if (!error) for (const row of data ?? []) {
      if (row.full_name) names.set(row.id, row.full_name);
    }
  }
  return names;
}

export async function loadAuditActivity(requestSignal: AbortSignal): Promise<AuditFeed> {
  const database = getSupabaseAdmin();
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(10_000)]);
  const streams: Stream[] = [
    { module: "Enrollment", read: async () => {
      const rows = await recent<ApplicantRow & { course_identity_submitted_at: string }>(
        database, signal, "applicants", "id,program,course_identity_submitted_at", "course_identity_submitted_at", "id");
      return rows.map((row) => milestone(`identity:${row.id}`, row.course_identity_submitted_at, "Submitted course identity",
        summary(row.id, row.program), { actor: "Applicant" }));
    } },
    { module: "Administration", read: async () => {
      const rows = await recent<CreatedRow & { role: string }>(
        database, signal, "faculty_users", "id,role,created_at", "created_at", "id");
      return rows.map((row) => milestone(`faculty:${row.id}`, row.created_at, "Created faculty account", summary(row.role, row.id)));
    } },
    { module: "Administration", read: async () => {
      const rows = await recent<CreatedRow & { site_key: string; created_by: string }>(
        database, signal, "connected_site_admins", "id,site_key,created_by,created_at", "created_at", "id");
      return rows.map((row) => milestone(`assignment:${row.id}`, row.created_at, "Created site administrator assignment",
        isConnectedSite(row.site_key) ? CONNECTED_SITES[row.site_key] : "Connected site", { facultyId: row.created_by }));
    } },
    { module: "Administration", read: async () => {
      const rows = await recent<CreatedRow & { request_id: string; actor_id: string; actor_type: string; action: string; reason: string }>(
        database, signal, "connected_password_change_audit", "id,created_at,request_id,actor_id,actor_type,action,reason", "created_at", "id");
      return rows.map((row) => milestone(`password-change:${row.id}`, row.created_at, `Club password change ${row.action}`,
        `Request ${row.request_id}: ${row.reason}`, row.actor_type === "super-admin" ? { facultyId: row.actor_id } : { actor: "Connected Club administrator" }));
    } },
    { module: "Applications", read: async () => {
      const rows = await recent<CreatedRow & ApplicantRow>(
        database, signal, "applicants", "id,program,created_at", "created_at", "id");
      return rows.map((row) => milestone(`applicant:${row.id}`, row.created_at, "Created application account",
        summary(row.id, row.program), { actor: "Applicant" }));
    } },
    { module: "Applications", read: async () => {
      const rows = await recent<ApplicantRow & { credentials_submitted_at: string }>(
        database, signal, "applicants", "id,program,credentials_submitted_at", "credentials_submitted_at", "id");
      return rows.map((row) => milestone(`credentials:${row.id}`, row.credentials_submitted_at, "Submitted application credentials",
        summary(row.id, row.program), { actor: "Applicant" }));
    } },
    { module: "Applications", read: async () => {
      const rows = await recent<{ id: string; applicant_id: string | null; test_id: string; submitted_at: string }>(
        database, signal, "admission_test_responses", "id,applicant_id,test_id,submitted_at", "submitted_at", "id");
      return rows.map((row) => milestone(`response:${row.id}`, row.submitted_at, "Submitted admission test",
        summary(row.applicant_id, row.test_id), { actor: "Applicant" }));
    } },
    { module: "Course Faculty", read: async () => {
      const rows = await recent<{ id: string; title: string; course_id: string | null; updated_at: string }>(
        database, signal, "admission_tests", "id,title,course_id,updated_at", "updated_at", "id", { column: "for_course_faculty", value: true });
      return rows.map((row) => milestone(`test:${row.id}`, row.updated_at, "Saved course admission test", summary(row.title, row.course_id)));
    } },
    { module: "Course Faculty", read: async () => {
      const rows = await recent<{ course_id: string; updated_by: string; updated_at: string }>(
        database, signal, "course_class_schedules", "course_id,updated_by,updated_at", "updated_at", "course_id");
      return rows.map((row) => milestone(`schedule:${row.course_id}`, row.updated_at, "Saved course class plan", row.course_id, { facultyId: row.updated_by }));
    } },
    { module: "Club Event Facilitation", read: () => readClubActivity(signal) },
    { module: "Equipment Borrowing", read: () => readEquipmentActivity(signal) },
    { module: "Maintenance and Repairs", read: () => readRepairActivity(signal) },
  ];

  const settled = await Promise.allSettled(streams.map(({ read }) => read()));
  const loaded = settled.flatMap((item, index) => item.status === "fulfilled" && item.value
    ? item.value.map((entry) => ({ ...entry, module: streams[index].module }))
    : []);
  const ids = [...new Set(loaded.flatMap(({ facultyId }) => facultyId ? [facultyId] : []))];
  const names = await facultyNames(database, ids, signal);
  const events = loaded.flatMap(({ key, timestamp, facultyId, actor, ...entry }) => {
    if (!timestamp || !Number.isFinite(Date.parse(timestamp))) return [];
    return [{
      ...entry,
      id: `AUD-${createHash("sha256").update(JSON.stringify([entry.module, key, timestamp])).digest("hex").slice(0, 14)}`,
      timestamp: new Date(timestamp).toISOString(),
      actor: facultyId ? names.get(facultyId) ?? null : actor ?? null,
    }];
  }).sort((a, b) => b.timestamp.localeCompare(a.timestamp) || a.id.localeCompare(b.id));

  const sources = AUDIT_MODULES.map((module) => {
    const checks = settled.filter((_, index) => streams[index].module === module);
    const success = checks.filter((item) => item.status === "fulfilled" && item.value !== null).length;
    return {
      module,
      status: success === checks.length ? "available" : success > 0 ? "partial"
        : checks.some((item) => item.status === "rejected") ? "unavailable" : "not-connected",
    } as const;
  });
  return { events, sources };
}
