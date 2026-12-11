import { NextResponse } from "next/server";
import { APPROVED_COURSE_REVIEW, type ClassRoom, type ClassScheduleData } from "@/lib/class-schedule";
import { getFacultySession } from "@/lib/faculty-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const pageSize = 250;
const programRequired = "Ask Admissions Faculty to assign your program before saving room capacity.";
const setupRequired = "Apply the room capacity migrations in Supabase before saving room capacity and assignments.";

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

async function facultyAccess() {
  const session = await getFacultySession();
  if (!session) return fail("Sign in again to manage room capacity.", 401);
  if (session.must_change_password || (!session.course_faculty && session.role !== "Course Faculty")) {
    return fail("Room Capacity requires a Course Faculty account.", 403);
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
  return ["42P01", "PGRST205", "PGRST200", "PGRST202"].includes((error as { code?: string } | null)?.code ?? "");
}

function databaseFailure(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  if (code === "PGRST202") return fail("Apply 035_room_capacity_without_meetings.sql in Supabase, then try saving again.", 503);
  if (missingScheduleSchema(error)) return fail(setupRequired, 503);
  if (code === "23P01") return fail("A selected room already has a class at that time.", 409);
  if (code === "23514") return fail("Check the selected rooms, accepted students, and seat limits. Refresh if room capacity changed.", 409);
  return fail("The room capacity request failed. Try again.", 500);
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
        allowed.supabase.from("course_class_schedules").select("room_ids,seat_limit,assignments")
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

export async function PUT(req: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    const { roomIds, seatLimit, assignments } = (await req.json().catch(() => null)) ?? {};
    if (!Array.isArray(roomIds) || !roomIds.length ||
        !roomIds.every((id: unknown) => typeof id === "string" && uuid.test(id)) ||
        new Set(roomIds.map((id: string) => id.toLowerCase())).size !== roomIds.length ||
        !Number.isInteger(seatLimit) || seatLimit < 1 || seatLimit > 2147483647) {
      return fail("Choose one or more rooms and enter a valid seat limit.", 400);
    }
    if (!assignments || typeof assignments !== "object" || Array.isArray(assignments) ||
        Object.entries(assignments).some(([id, room]) => !id.trim() || id.length > 150 ||
          typeof room !== "string" || !roomIds.includes(room))) {
      return fail("Every assigned student must have one of the selected rooms.", 400);
    }
    const { error } = await allowed.supabase.rpc("save_course_room_capacity", {
      target_course_id: allowed.course.id,
      selected_rooms: roomIds,
      seat_count: seatLimit,
      room_assignments: assignments,
      faculty_id: allowed.session.id,
    });
    if (error) throw error;
    return NextResponse.json({ success: true }, { headers });
  } catch (error) {
    return databaseFailure(error);
  }
}
