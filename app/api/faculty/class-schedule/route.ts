import { NextResponse } from "next/server";
import { APPROVED_COURSE_REVIEW, CLASS_DAYS, type ClassMeeting, type ClassRoom, type ClassScheduleData } from "@/lib/class-schedule";
import { getFacultySession } from "@/lib/faculty-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const pageSize = 250;
const programRequired = "Ask Admissions Faculty to assign your program before saving a class schedule.";
const setupRequired = "Apply the class schedule SQL in Supabase to save schedules and assign students.";

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

async function facultyAccess() {
  const session = await getFacultySession();
  if (!session) return fail("Sign in again to manage class schedules.", 401);
  if (session.must_change_password || (!session.course_faculty && session.role !== "Course Faculty")) {
    return fail("Room Capacity & Schedule requires a Course Faculty account.", 403);
  }
  const supabase = getSupabaseAdmin();
  return { session, supabase };
}

type FacultyAccess = Exclude<Awaited<ReturnType<typeof facultyAccess>>, NextResponse>;
type Access = FacultyAccess & { course: { id: string; name: string } };

async function resolveCourse({ session, supabase }: FacultyAccess) {
  const query = supabase.from("courses").select("id,name");
  const explicit = session.course_id?.trim();
  // Older faculty accounts use <course code>.faculty@jdjs.edu.
  const legacyCode = !explicit && /^([a-z0-9]+)\.faculty@jdjs\.edu$/i.exec(session.email?.trim() ?? "")?.[1];
  if (!explicit && !legacyCode) return null;
  const courseQuery = explicit ? query.eq("id", explicit) : query.ilike("id", `CRS-${legacyCode}`);
  const { data, error } = await courseQuery.limit(2);
  if (error) throw error;
  return data?.length === 1 ? data[0] : null;
}

async function access() {
  const faculty = await facultyAccess();
  if (faculty instanceof NextResponse) return faculty;
  const course = await resolveCourse(faculty);
  return course ? { ...faculty, course } : fail(programRequired, 403);
}

async function loadRooms(supabase: FacultyAccess["supabase"]) {
  type RoomRow = Omit<ClassRoom, "building"> & { school_buildings: { name: string } };
  const rooms: ClassRoom[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("school_rooms")
      .select("id,code,name,capacity,school_buildings!inner(name,is_active)")
      .eq("is_active", true).eq("school_buildings.is_active", true).gt("capacity", 0)
      .order("name").order("id").range(offset, offset + pageSize - 1)
      .overrideTypes<RoomRow[], { merge: false }>();
    if (error) throw error;
    for (const { school_buildings, ...room } of data ?? []) {
      rooms.push({ ...room, building: school_buildings.name });
    }
    if (!data || data.length < pageSize) return rooms;
  }
}

function forProgram({ supabase, course }: Access) {
  return supabase.from("applicants")
    .select("id,first_name,middle_name,last_name,course_class_acceptances(course_id)")
    .eq("chosen_course", course.name).eq("is_active", true).eq("credentials_submitted", true)
    .eq("course_review_status", APPROVED_COURSE_REVIEW).neq("status", "Disqualified");
}

type ApplicantRow = {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  course_class_acceptances: { course_id: string } | null;
};

async function loadApplicants(allowed: Access) {
  const applicants: ClassScheduleData["applicants"] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await forProgram(allowed).order("last_name").order("first_name").order("id")
      .range(offset, offset + pageSize - 1).overrideTypes<ApplicantRow[], { merge: false }>();
    if (error) throw error;
    for (const row of data ?? []) {
      const acceptance = row.course_class_acceptances;
      if (acceptance && acceptance.course_id !== allowed.course.id) continue;
      applicants.push({
        id: row.id,
        name: [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" "),
        accepted: Boolean(acceptance),
      });
    }
    if (!data || data.length < pageSize) return applicants;
  }
}

function missingScheduleSchema(error: unknown) {
  return ["42P01", "PGRST205", "PGRST200"].includes((error as { code?: string } | null)?.code ?? "");
}

function databaseFailure(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  if (missingScheduleSchema(error)) return fail(setupRequired, 503);
  if (code === "23P01") return fail("A selected room already has a class at that time.", 409);
  if (code === "23514") return fail("Check the selected rooms, accepted students, and seat limits. Refresh if room capacity changed.", 409);
  return fail("The class schedule request failed. Try again.", 500);
}

export async function GET() {
  try {
    const allowed = await facultyAccess();
    if (allowed instanceof NextResponse) return allowed;
    const [rooms, course] = await Promise.all([loadRooms(allowed.supabase), resolveCourse(allowed)]);
    const result: ClassScheduleData = { course: course?.name ?? null, rooms, plan: null, applicants: [] };
    if (!course) {
      result.scheduleUnavailable = programRequired;
      return NextResponse.json(result, { headers });
    }

    try {
      const [plan, applicants] = await Promise.all([
        allowed.supabase.from("course_class_schedules").select("room_ids,seat_limit,meetings,assignments,updated_at")
          .eq("course_id", course.id).maybeSingle(),
        loadApplicants({ ...allowed, course }),
      ]);
      if (plan.error) throw plan.error;
      result.plan = plan.data;
      result.applicants = applicants;
    } catch (error) {
      if (!missingScheduleSchema(error)) throw error;
      result.scheduleUnavailable = setupRequired;
    }
    return NextResponse.json(result, { headers });
  } catch (error) {
    return databaseFailure(error);
  }
}

export async function POST(req: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    const { applicantId } = (await req.json().catch(() => null)) ?? {};
    if (typeof applicantId !== "string" || !applicantId.trim() || applicantId.length > 150) return fail("Choose an applicant to accept.", 400);

    const { data: applicant, error: lookupError } = await forProgram(allowed)
      .eq("id", applicantId).maybeSingle().overrideTypes<ApplicantRow, { merge: false }>();
    if (lookupError) throw lookupError;
    if (!applicant) return fail("Only active applicants with approved course documents for your program can be accepted here.", 404);

    const { error } = await allowed.supabase.from("course_class_acceptances").insert({
      applicant_id: applicant.id, course_id: allowed.course.id, accepted_by: allowed.session.id,
    });
    if (error?.code === "23505") return fail("This applicant is already accepted into a program. Refresh the list.", 409);
    if (error) throw error;
    return NextResponse.json({ success: true }, { status: 201, headers });
  } catch (error) {
    return databaseFailure(error);
  }
}

function validMeeting(value: unknown): value is ClassMeeting {
  const meeting = value as Partial<ClassMeeting> | null;
  return Boolean(meeting && Number.isInteger(meeting.day) && meeting.day! >= 1 && meeting.day! <= CLASS_DAYS.length &&
    typeof meeting.start === "string" && time.test(meeting.start) &&
    typeof meeting.end === "string" && time.test(meeting.end) && meeting.start < meeting.end);
}

export async function PUT(req: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    const { roomIds, seatLimit, meetings, assignments } = (await req.json().catch(() => null)) ?? {};
    if (!Array.isArray(roomIds) || !roomIds.length ||
        !roomIds.every((id: unknown) => typeof id === "string" && uuid.test(id)) ||
        new Set(roomIds.map((id: string) => id.toLowerCase())).size !== roomIds.length ||
        !Number.isInteger(seatLimit) || seatLimit < 1 || seatLimit > 2147483647) {
      return fail("Choose one or more rooms and enter a valid seat limit.", 400);
    }
    if (!Array.isArray(meetings) || !meetings.length || !meetings.every(validMeeting)) {
      return fail("Enter a day and valid start and end times for each class meeting.", 400);
    }
    if (meetings.some((a, index) => meetings.slice(0, index).some((b) => a.day === b.day && a.start < b.end && b.start < a.end))) {
      return fail("Class meetings cannot overlap on the same day.", 400);
    }
    if (!assignments || typeof assignments !== "object" || Array.isArray(assignments) ||
        Object.entries(assignments).some(([id, room]) => !id.trim() || id.length > 150 ||
          typeof room !== "string" || !roomIds.includes(room))) {
      return fail("Every assigned student must have one of the selected rooms.", 400);
    }
    const { error } = await allowed.supabase.from("course_class_schedules").upsert({
      course_id: allowed.course.id, room_ids: roomIds, seat_limit: seatLimit, meetings, assignments,
      updated_by: allowed.session.id, updated_at: new Date().toISOString(),
    }, { onConflict: "course_id" });
    if (error) throw error;
    return NextResponse.json({ success: true }, { headers });
  } catch (error) {
    return databaseFailure(error);
  }
}
