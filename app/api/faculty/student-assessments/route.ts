import { NextResponse } from "next/server";
import { getFacultySession } from "@/lib/faculty-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { approvedCourseApplicants } from "@/lib/class-schedule";
import { validateAssessment, type AssessmentData } from "@/lib/student-assessment";
import type { StudentSection } from "@/lib/student-sections";

const headers = { "Cache-Control": "no-store" };
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
const missing = (error: { code?: string } | null) => ["42P01", "PGRST205", "PGRST202"].includes(error?.code ?? "");

async function access() {
  const session = await getFacultySession();
  if (!session) return fail("Sign in again to manage student assessments.", 401);
  if (session.must_change_password || (!session.course_faculty && session.role !== "Course Faculty")) return fail("Student assessments require a Course Faculty account.", 403);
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
async function selection(allowed: Access, studentId: string, periodId: string) {
  const [{ data: student, error: studentError }, { data: period, error: periodError }] = await Promise.all([
    approvedCourseApplicants(allowed.supabase, allowed.course.name).eq("id", studentId).maybeSingle(),
    allowed.supabase.from("school_academic_periods").select("id,academic_year,term,status").eq("id", periodId).maybeSingle(),
  ]);
  if (studentError) throw studentError;
  if (periodError) throw periodError;
  if (!student) return fail("Choose an approved student in your assigned course.", 404);
  if (!period) return fail("Choose a valid academic term.", 400);
  return { student, period };
}
function failure(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (missing({ code })) return fail("Assessment storage is not configured. Ask your administrator to complete setup.", 503);
  if (code === "40001") return fail("This assessment changed in another session. Reload before saving.", 409);
  if (["23514", "23503", "23505", "22023"].includes(code ?? "")) return fail("Check the student, academic term and assessment details, then reload.", 409);
  return fail("The student assessment is unavailable. Please try again.", 500);
}
export async function GET(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    const params = new URL(request.url).searchParams;
    const studentId = params.get("studentId") ?? "", periodId = params.get("periodId") ?? "";
    if (!studentId || studentId.length > 150 || !uuid.test(periodId)) return fail("Choose a student and academic term.", 400);
    const chosen = await selection(allowed, studentId, periodId);
    if (chosen instanceof NextResponse) return chosen;
    const [identity, plan, assessment] = await Promise.all([
      allowed.supabase.from("applicants").select("current_address").eq("id", studentId).maybeSingle(),
      allowed.supabase.from("course_student_section_plans").select("sections").eq("course_id", allowed.course.id).eq("period_id", periodId).maybeSingle(),
      allowed.supabase.from("student_assessment_forms").select("content,revision,updated_at").eq("applicant_id", studentId).eq("course_id", allowed.course.id).eq("period_id", periodId).maybeSingle(),
    ]);
    if (identity.error) throw identity.error;
    if (plan.error && !missing(plan.error)) throw plan.error;
    if (assessment.error && !missing(assessment.error)) throw assessment.error;
    const section = (plan.data?.sections as StudentSection[] | undefined)?.find(item => item.studentIds.includes(studentId));
    const address = identity.data?.current_address;
    const result: AssessmentData = {
      student: { id: studentId, name: [chosen.student.last_name + ",", chosen.student.first_name, chosen.student.middle_name].filter(Boolean).join(" "),
        address: address && typeof address === "object" ? [address.street, address.barangay, address.city, address.province, address.country].filter(Boolean).join(", ") : "",
        course: allowed.course.name, section: section?.name ?? "", yearLevel: section?.yearLevel ?? 1 },
      period: chosen.period, form: assessment.data?.content ?? null,
      revision: assessment.data?.revision ?? 0, updatedAt: assessment.data?.updated_at ?? null,
      setupRequired: !!assessment.error,
    };
    return NextResponse.json(result, { headers });
  } catch (error) { return failure(error); }
}
export async function PUT(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) return fail("This request is not allowed.", 403);
    if (Number(request.headers.get("content-length")) > 500000) return fail("This assessment is too large.", 413);
    const raw = await request.text();
    if (raw.length > 500000) return fail("This assessment is too large.", 413);
    let body;
    try { body = JSON.parse(raw); } catch { return fail("Send a valid assessment form.", 400); }
    if (!body || typeof body.studentId !== "string" || !body.studentId || body.studentId.length > 150 || typeof body.periodId !== "string" || !uuid.test(body.periodId) || !Number.isSafeInteger(body.revision) || body.revision < 0) return fail("Choose a student and academic term, then reload the assessment.", 400);
    const problem = validateAssessment(body.form);
    if (problem) return fail(problem, 400);
    const chosen = await selection(allowed, body.studentId, body.periodId);
    if (chosen instanceof NextResponse) return chosen;
    if (chosen.period.status === "Closed") return fail("This academic term is closed. Assessments are read-only.", 409);
    const { data, error } = await allowed.supabase.rpc("save_student_assessment_form", {
      target_applicant_id: body.studentId, target_period_id: body.periodId,
      target_course_id: allowed.course.id, expected_revision: body.revision,
      form_content: body.form, faculty_id: allowed.session.id,
    });
    if (error) throw error;
    return NextResponse.json({ revision: data, updatedAt: new Date().toISOString() }, { headers });
  } catch (error) { return failure(error); }
}
