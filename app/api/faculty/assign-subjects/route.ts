import { NextResponse } from "next/server";
import { getFacultySession } from "@/lib/faculty-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  validateSubjectAssignmentInput,
  type AssignSubjectsData,
  type AssignSubjectsPeriod,
  type ProfessorRecord,
  type SubjectAssignmentRecord,
} from "@/lib/assign-subjects";
import type { StudentSection } from "@/lib/student-sections";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
const isMissingTable = (error: { code?: string } | null) =>
  ["42P01", "PGRST205", "PGRST200", "PGRST202"].includes(error?.code ?? "");

async function access() {
  const session = await getFacultySession();
  if (!session) return fail("Sign in again to assign subjects.", 401);
  if (session.must_change_password || (!session.course_faculty && session.role !== "Course Faculty")) {
    return fail("Assign Subjects requires a Course Faculty account.", 403);
  }
  const supabase = getSupabaseAdmin();
  const explicit = session.course_id?.trim();
  const legacy = !explicit && /^([a-z0-9]+)\.faculty@jdjs\.edu$/i.exec(session.email?.trim() ?? "")?.[1];
  if (!explicit && !legacy) return fail("Ask Admissions Faculty to assign your course first.", 403);

  const query = supabase.from("courses").select("id,name,college");
  const { data, error } = await (explicit ? query.eq("id", explicit) : query.ilike("id", `CRS-${legacy}`)).limit(2);
  if (error) throw error;
  if (data?.length !== 1) return fail("Your assigned course could not be found.", 403);

  return {
    supabase,
    session,
    course: data[0] as { id: string; name: string; college: string | null },
  };
}

type Access = Exclude<Awaited<ReturnType<typeof access>>, NextResponse>;

function handleError(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (isMissingTable({ code })) {
    return fail("Assign Subjects database setup is required. Run migration 036 first.", 503);
  }
  if (["23514", "23503", "23505", "22023", "22P02"].includes(code ?? "")) {
    return fail("Check the subject details, units, and selected professor, then try again.", 409);
  }
  return fail("Unable to process subject assignment. Please try again.", 500);
}

export async function GET(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;

    const { data: periodsData, error: periodsError } = await allowed.supabase
      .from("school_academic_periods")
      .select("id,academic_year,term,status")
      .order("starts_on", { ascending: false })
      .limit(250);
    if (periodsError) throw periodsError;

    const periods = (periodsData ?? []) as AssignSubjectsPeriod[];
    const requested = new URL(request.url).searchParams.get("periodId");
    const period = requested
      ? periods.find((p) => p.id === requested)
      : periods.find((p) => p.status === "Active") ?? periods.find((p) => p.status !== "Closed") ?? periods[0];

    if (requested && !period) return fail("Choose a valid academic term.", 400);

    const periodId = period?.id ?? null;

    let profQuery = allowed.supabase
      .from("professors")
      .select("id,full_name,standing,department,course_id,max_units,email")
      .eq("is_active", true)
      .order("full_name");

    if (allowed.course.college) {
      profQuery = profQuery.eq("department", allowed.course.college);
    }

    const [profRes, assignRes, sectionRes] = await Promise.all([
      profQuery,
      periodId
        ? allowed.supabase
            .from("subject_assignments")
            .select("id,course_id,period_id,professor_id,subject_code,subject_title,units,year_level,section_name,days,start_time,end_time,room,created_at,updated_at")
            .eq("course_id", allowed.course.id)
            .eq("period_id", periodId)
            .order("year_level", { ascending: true })
            .order("subject_code", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      periodId
        ? allowed.supabase
            .from("course_student_section_plans")
            .select("sections")
            .eq("course_id", allowed.course.id)
            .eq("period_id", periodId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (profRes.error && !isMissingTable(profRes.error)) throw profRes.error;
    if (assignRes.error && !isMissingTable(assignRes.error)) throw assignRes.error;
    if (sectionRes.error && !isMissingTable(sectionRes.error)) throw sectionRes.error;

    const setupRequired = !!(profRes.error || assignRes.error);

    // Compute total assigned units per professor in this period across all courses
    const unitTotals = new Map<string, number>();
    if (!setupRequired && periodId) {
      const { data: allPeriodAssignments, error: loadError } = await allowed.supabase
        .from("subject_assignments")
        .select("professor_id,units")
        .eq("period_id", periodId);
      if (!loadError && allPeriodAssignments) {
        for (const row of allPeriodAssignments) {
          const prev = unitTotals.get(row.professor_id) ?? 0;
          unitTotals.set(row.professor_id, prev + Number(row.units || 0));
        }
      }
    }

    const professors: ProfessorRecord[] = (profRes.data ?? []).map((p) => ({
      id: p.id,
      full_name: p.full_name,
      standing: p.standing,
      department: p.department,
      course_id: p.course_id,
      max_units: Number(p.max_units),
      email: p.email,
      assigned_units: unitTotals.get(p.id) ?? 0,
    }));

    const profMap = new Map(professors.map((p) => [p.id, p]));

    const assignments: SubjectAssignmentRecord[] = (assignRes.data ?? []).map((a) => {
      const prof = profMap.get(a.professor_id) ?? null;
      return {
        id: a.id,
        course_id: a.course_id,
        period_id: a.period_id,
        professor_id: a.professor_id,
        subject_code: a.subject_code,
        subject_title: a.subject_title,
        units: Number(a.units),
        year_level: a.year_level,
        section_name: a.section_name ?? "",
        days: a.days ?? "",
        start_time: a.start_time ?? "",
        end_time: a.end_time ?? "",
        room: a.room ?? "",
        created_at: a.created_at,
        updated_at: a.updated_at,
        professor: prof
          ? {
              id: prof.id,
              full_name: prof.full_name,
              standing: prof.standing,
              department: prof.department,
              max_units: prof.max_units,
            }
          : null,
      };
    });

    const sections = ((sectionRes.data?.sections as StudentSection[] | undefined) ?? [])
      .map((s) => s.name)
      .filter(Boolean);

    const payload: AssignSubjectsData = {
      course: allowed.course,
      periods,
      periodId,
      professors,
      assignments,
      sections,
      setupRequired,
    };

    return NextResponse.json(payload, { headers });
  } catch (error) {
    return handleError(error);
  }
}

async function verifyOpenPeriod(allowed: Access, periodId: string) {
  const { data: period, error } = await allowed.supabase
    .from("school_academic_periods")
    .select("id,status")
    .eq("id", periodId)
    .maybeSingle();
  if (error) throw error;
  if (!period) return fail("Choose a valid academic term.", 400);
  if (period.status === "Closed") return fail("This academic term is closed. Subject assignments are read-only.", 409);
  return null;
}

export async function POST(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) {
      return fail("This request is not allowed.", 403);
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return fail("Invalid request body.", 400);

    if (typeof body.periodId !== "string" || !uuid.test(body.periodId)) {
      return fail("Choose a valid academic term.", 400);
    }

    const problem = validateSubjectAssignmentInput(body);
    if (problem) return fail(problem, 400);

    const periodProblem = await verifyOpenPeriod(allowed, body.periodId);
    if (periodProblem) return periodProblem;

    const { data: prof, error: profError } = await allowed.supabase
      .from("professors")
      .select("id,is_active")
      .eq("id", body.professorId)
      .maybeSingle();
    if (profError) throw profError;
    if (!prof || !prof.is_active) return fail("Selected professor is not available.", 404);

    const { data, error } = await allowed.supabase
      .from("subject_assignments")
      .insert({
        course_id: allowed.course.id,
        period_id: body.periodId,
        professor_id: body.professorId,
        subject_code: body.subjectCode.trim(),
        subject_title: body.subjectTitle.trim(),
        units: Number(body.units),
        year_level: Number(body.yearLevel),
        section_name: (body.sectionName ?? "").trim(),
        days: (body.days ?? "").trim(),
        start_time: (body.startTime ?? "").trim(),
        end_time: (body.endTime ?? "").trim(),
        room: (body.room ?? "").trim(),
        assigned_by: allowed.session.id,
      })
      .select("id")
      .single();

    if (error) throw error;
    return NextResponse.json({ id: data.id }, { status: 201, headers });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) {
      return fail("This request is not allowed.", 403);
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return fail("Invalid request body.", 400);

    if (typeof body.id !== "string" || !uuid.test(body.id)) {
      return fail("Invalid assignment ID.", 400);
    }
    if (typeof body.periodId !== "string" || !uuid.test(body.periodId)) {
      return fail("Choose a valid academic term.", 400);
    }

    const problem = validateSubjectAssignmentInput(body);
    if (problem) return fail(problem, 400);

    const periodProblem = await verifyOpenPeriod(allowed, body.periodId);
    if (periodProblem) return periodProblem;

    const { data, error } = await allowed.supabase
      .from("subject_assignments")
      .update({
        professor_id: body.professorId,
        subject_code: body.subjectCode.trim(),
        subject_title: body.subjectTitle.trim(),
        units: Number(body.units),
        year_level: Number(body.yearLevel),
        section_name: (body.sectionName ?? "").trim(),
        days: (body.days ?? "").trim(),
        start_time: (body.startTime ?? "").trim(),
        end_time: (body.endTime ?? "").trim(),
        room: (body.room ?? "").trim(),
        assigned_by: allowed.session.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", body.id)
      .eq("course_id", allowed.course.id)
      .eq("period_id", body.periodId)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) return fail("Subject assignment not found.", 404);
    return NextResponse.json({ id: data.id }, { headers });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) {
      return fail("This request is not allowed.", 403);
    }

    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!uuid.test(id)) return fail("Invalid assignment ID.", 400);

    const { data: existing, error: fetchError } = await allowed.supabase
      .from("subject_assignments")
      .select("id,period_id")
      .eq("id", id)
      .eq("course_id", allowed.course.id)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!existing) return fail("Subject assignment not found.", 404);

    const periodProblem = await verifyOpenPeriod(allowed, existing.period_id);
    if (periodProblem) return periodProblem;

    const { error } = await allowed.supabase
      .from("subject_assignments")
      .delete()
      .eq("id", id)
      .eq("course_id", allowed.course.id);

    if (error) throw error;
    return NextResponse.json({ deleted: true }, { headers });
  } catch (error) {
    return handleError(error);
  }
}
