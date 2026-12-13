import { NextResponse } from "next/server";
import { getFacultySession } from "@/lib/faculty-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { approvedCourseApplicants } from "@/lib/class-schedule";
import { validateSections, type SectionData, type SectionRoom, type SectionStudent, type SectionPeriod } from "@/lib/student-sections";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

async function access() {
  const session = await getFacultySession();
  if (!session) return fail("Sign in again to manage student sections.", 401);
  if (session.must_change_password || (!session.course_faculty && session.role !== "Course Faculty")) return fail("Student Sections requires a Course Faculty account.", 403);
  const supabase = getSupabaseAdmin();
  const explicit = session.course_id?.trim();
  const legacy = !explicit && /^([a-z0-9]+)\.faculty@jdjs\.edu$/i.exec(session.email?.trim() ?? "")?.[1];
  if (!explicit && !legacy) return fail("Ask Admissions Faculty to assign your course first.", 403);
  const query = supabase.from("courses").select("id,name");
  const { data, error } = await (explicit ? query.eq("id", explicit) : query.ilike("id", `CRS-${legacy}`)).limit(2);
  if (error) throw error;
  if (data?.length !== 1) return fail("Your assigned course could not be found.", 403);
  return { supabase, session, course: data[0] as { id: string; name: string } };
}
type Access = Exclude<Awaited<ReturnType<typeof access>>, NextResponse>;

async function references(allowed: Access) {
  const { data: periods, error: periodError } = await allowed.supabase.from("school_academic_periods")
    .select("id,academic_year,term,status").order("starts_on", { ascending: false }).limit(250);
  if (periodError) throw periodError;
  const rooms: SectionRoom[] = [], students: SectionStudent[] = [];
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await allowed.supabase.from("school_rooms").select("id,name,code,capacity,school_buildings!inner(is_active)")
      .eq("is_active", true).eq("school_buildings.is_active", true).gt("capacity", 0).order("code").order("id").range(offset, offset + 249);
    if (error) throw error;
    rooms.push(...(data ?? []).map(room => ({ id: room.id, name: room.name, code: room.code, capacity: room.capacity })));
    if (!data || data.length < 250) break;
  }
  for (let offset = 0; ; offset += 250) {
    const { data, error } = await approvedCourseApplicants(allowed.supabase, allowed.course.name).order("last_name").order("first_name").order("id").range(offset, offset + 249);
    if (error) throw error;
    students.push(...(data ?? []).map(student => ({ id: student.id, name: [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(" ") })));
    if (!data || data.length < 250) break;
  }
  return { periods: (periods ?? []) as SectionPeriod[], rooms, students };
}

function databaseFailure(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (["42P01", "PGRST205", "PGRST200", "PGRST202"].includes(code ?? "")) return fail("Student Sections database setup is required. Ask the system administrator to apply migrations 036–038.", 503);
  if (code === "40001") return fail("Sections changed in another session. Reload before saving your changes.", 409);
  if (["23514", "23503", "23505", "22P02"].includes(code ?? "")) return fail("Check section names, capacities, rooms, term status, and accepted students. Reload if records changed.", 409);
  return fail("Student sections could not be saved or loaded. Please try again.", 500);
}

export async function GET(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    const refs = await references(allowed);
    const requested = new URL(request.url).searchParams.get("periodId");
    const period = requested ? refs.periods.find(period => period.id === requested) : refs.periods.find(period => period.status === "Active") ?? refs.periods.find(period => period.status !== "Closed");
    if (requested && !period) return fail("Choose a valid academic term.", 400);
    const result: SectionData = { course: allowed.course, ...refs, periodId: period?.id ?? null, sections: [], revision: 0 };
    if (period) {
      const { data, error } = await allowed.supabase.from("course_student_section_plans").select("sections,revision")
        .eq("course_id", allowed.course.id).eq("period_id", period.id).maybeSingle();
      if (error) {
        if (["42P01", "PGRST205"].includes(error.code)) result.setupRequired = true;
        else throw error;
      } else if (data) { result.sections = data.sections; result.revision = data.revision; }
    }
    return NextResponse.json(result, { headers });
  } catch (error) { return databaseFailure(error); }
}

export async function PUT(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) return fail("This request is not allowed.", 403);
    if (Number(request.headers.get("content-length")) > 2000000) return fail("This section plan is too large.", 413);
    const text = await request.text();
    if (text.length > 2000000) return fail("This section plan is too large.", 413);
    let body;
    try { body = JSON.parse(text); } catch { return fail("Send a valid section plan.", 400); }
    if (!body || typeof body !== "object" || typeof body.periodId !== "string" || !uuid.test(body.periodId) || !Number.isSafeInteger(body.revision) || body.revision < 0) return fail("Choose an academic term and reload its sections.", 400);
    const basicError = validateSections(body.sections);
    if (basicError) return fail(basicError, 400);
    const refs = await references(allowed);
    const period = refs.periods.find(period => period.id === body.periodId);
    if (!period || period.status === "Closed") return fail("Choose an open academic term. Closed terms are read-only.", 400);
    const problem = validateSections(body.sections, refs.students, refs.rooms);
    if (problem) return fail(problem, 400);
    const { data, error } = await allowed.supabase.rpc("save_course_student_sections", {
      target_course_id: allowed.course.id, target_period_id: body.periodId, expected_revision: body.revision,
      new_sections: body.sections, faculty_id: allowed.session.id,
    });
    if (error) throw error;
    return NextResponse.json({ revision: data }, { headers });
  } catch (error) { return databaseFailure(error); }
}
