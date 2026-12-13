import { NextResponse } from "next/server";
import { getFacultySession } from "@/lib/faculty-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isExampleEmail, sendCourseAcceptanceEmail } from "@/lib/mailer";

const headers = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
const isMissingTable = (error: { code?: string } | null) =>
  ["42P01", "PGRST205", "PGRST200", "PGRST202"].includes(error?.code ?? "");

export type PassedStudentRecord = {
  applicantId: string;
  name: string;
  email: string;
  totalScore: number;
  totalPossiblePoints: number;
  computedGpa: number;
  minGpaRequired: number | null;
  courseReviewStatus: string;
  accepted: boolean;
  acceptedAt: string | null;
  releasedAt: string;
};

export type AcceptStudentsData = {
  course: { id: string; name: string };
  students: PassedStudentRecord[];
  finalized: boolean;
  finalizedAt: string | null;
  setupRequired?: boolean;
};

async function access() {
  const session = await getFacultySession();
  if (!session) return fail("Sign in again to manage accepted students.", 401);
  if (session.must_change_password || (!session.course_faculty && session.role !== "Course Faculty")) {
    return fail("Accept Students requires a Course Faculty account.", 403);
  }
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

function handleError(error: unknown) {
  const code = (error as { code?: string })?.code;
  if (isMissingTable({ code })) {
    return fail("Database setup is required for Accept Students. Run migration 037 in Supabase.", 503);
  }
  if (["23514", "23503", "23505", "22P02"].includes(code ?? "")) {
    return fail("Could not update student acceptance. Reload and try again.", 409);
  }
  return fail("Unable to process Accept Students request. Please try again.", 500);
}

export async function GET() {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;

    // 1. Load active applicants in this course
    const applicantMap = new Map<
      string,
      {
        id: string;
        name: string;
        email: string;
        courseReviewStatus: string;
      }
    >();

    for (let offset = 0; ; offset += 250) {
      const { data, error } = await allowed.supabase
        .from("applicants")
        .select("id,first_name,middle_name,last_name,email,course_review_status")
        .eq("is_active", true)
        .eq("chosen_course", allowed.course.name)
        .neq("status", "Disqualified")
        .not("id", "like", "MOCK-%")
        .not("email", "like", "bscs.mock.%@example.test")
        .order("last_name")
        .order("first_name")
        .range(offset, offset + 249);

      if (error) throw error;
      for (const row of data ?? []) {
        applicantMap.set(row.id, {
          id: row.id,
          name: [row.last_name + ",", row.first_name, row.middle_name].filter(Boolean).join(" "),
          email: row.email,
          courseReviewStatus: row.course_review_status ?? "For Verification",
        });
      }
      if (!data || data.length < 250) break;
    }

    // 2. Load released passing exam results (qualified = true)
    const passedByApplicant = new Map<
      string,
      {
        totalScore: number;
        totalPossiblePoints: number;
        computedGpa: number;
        minGpaRequired: number | null;
        releasedAt: string;
      }
    >();

    for (let offset = 0; ; offset += 250) {
      const { data, error } = await allowed.supabase
        .from("exam_results")
        .select("applicant_id,total_score,total_possible_points,computed_gpa,min_gpa_required,released_at")
        .eq("is_active", true)
        .eq("status", "Released")
        .eq("qualified", true)
        .not("applicant_id", "is", null)
        .order("released_at", { ascending: false })
        .range(offset, offset + 249);

      if (error) throw error;
      for (const row of data ?? []) {
        if (!row.applicant_id || !applicantMap.has(row.applicant_id)) continue;
        if (!passedByApplicant.has(row.applicant_id)) {
          passedByApplicant.set(row.applicant_id, {
            totalScore: Number(row.total_score ?? 0),
            totalPossiblePoints: Number(row.total_possible_points ?? 0),
            computedGpa: Number(row.computed_gpa ?? 0),
            minGpaRequired: row.min_gpa_required !== null ? Number(row.min_gpa_required) : null,
            releasedAt: row.released_at,
          });
        }
      }
      if (!data || data.length < 250) break;
    }

    // 3. Load existing acceptances and submission lock for this course
    const acceptedMap = new Map<string, string>();
    let setupRequired = false;
    const [accRes, subRes] = await Promise.all([
      allowed.supabase
        .from("course_class_acceptances")
        .select("applicant_id,accepted_at")
        .eq("course_id", allowed.course.id),
      allowed.supabase
        .from("course_acceptance_submissions")
        .select("submitted_at")
        .eq("course_id", allowed.course.id)
        .maybeSingle(),
    ]);

    if (accRes.error) {
      if (isMissingTable(accRes.error)) setupRequired = true;
      else throw accRes.error;
    } else {
      for (const row of accRes.data ?? []) {
        acceptedMap.set(row.applicant_id, row.accepted_at);
      }
    }

    if (subRes.error) {
      if (isMissingTable(subRes.error)) setupRequired = true;
      else throw subRes.error;
    }

    const students: PassedStudentRecord[] = [];
    for (const [applicantId, exam] of passedByApplicant.entries()) {
      const app = applicantMap.get(applicantId);
      if (!app) continue;
      students.push({
        applicantId,
        name: app.name,
        email: app.email,
        totalScore: exam.totalScore,
        totalPossiblePoints: exam.totalPossiblePoints,
        computedGpa: exam.computedGpa,
        minGpaRequired: exam.minGpaRequired,
        courseReviewStatus: app.courseReviewStatus,
        accepted: acceptedMap.has(applicantId),
        acceptedAt: acceptedMap.get(applicantId) ?? null,
        releasedAt: exam.releasedAt,
      });
    }

    students.sort((a, b) => a.name.localeCompare(b.name));

    const payload: AcceptStudentsData = {
      course: allowed.course,
      students,
      finalized: !!subRes.data,
      finalizedAt: subRes.data?.submitted_at ?? null,
      setupRequired,
    };

    return NextResponse.json(payload, { headers });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) {
      return fail("This request is not allowed.", 403);
    }

    const body = await request.json().catch(() => null);

    // Check if the acceptance list is already finalized
    const { data: existingSub, error: subCheckError } = await allowed.supabase
      .from("course_acceptance_submissions")
      .select("submitted_at")
      .eq("course_id", allowed.course.id)
      .maybeSingle();
    if (subCheckError) throw subCheckError;
    if (existingSub) {
      return fail("The accepted students list has already been finalized. No further changes can be made.", 409);
    }

    if (body?.action === "finalize") {
      const submittedAt = new Date().toISOString();
      const { error: insertSubError } = await allowed.supabase
        .from("course_acceptance_submissions")
        .insert({
          course_id: allowed.course.id,
          submitted_by: allowed.session.id,
          submitted_at: submittedAt,
        });
      if (insertSubError) throw insertSubError;

      // Load all accepted applicants for this course to notify them
      const { data: acceptedRows, error: accLoadError } = await allowed.supabase
        .from("course_class_acceptances")
        .select("applicant_id")
        .eq("course_id", allowed.course.id);
      if (accLoadError) throw accLoadError;

      const acceptedIds = (acceptedRows ?? []).map((r) => r.applicant_id).filter(Boolean);
      let notificationsCount = 0;
      let emailsQueued = 0;
      let emailsSkipped = 0;

      if (acceptedIds.length > 0) {
        type AcceptedApplicant = { id: string; first_name: string; last_name: string; email: string };
        const acceptedApplicants: AcceptedApplicant[] = [];

        for (let i = 0; i < acceptedIds.length; i += 200) {
          const chunk = acceptedIds.slice(i, i + 200);
          const { data: appRows, error: appLoadError } = await allowed.supabase
            .from("applicants")
            .select("id,first_name,last_name,email")
            .in("id", chunk);
          if (appLoadError) throw appLoadError;
          acceptedApplicants.push(...((appRows ?? []) as AcceptedApplicant[]));
        }

        // 1. Insert in-system notifications for every accepted student
        const notifRows = acceptedApplicants.map((app) => ({
          id: `notif-accepted-${allowed.course.id}-${app.id}`,
          applicant_id: app.id,
          title: `Officially Accepted: ${allowed.course.name}`,
          message: `Congratulations, ${app.first_name}! You have been officially accepted into ${allowed.course.name} at JDJS University.`,
          is_read: false,
          created_at: submittedAt,
        }));

        for (let i = 0; i < notifRows.length; i += 200) {
          const { error: notifErr } = await allowed.supabase
            .from("notifications")
            .upsert(notifRows.slice(i, i + 200), { onConflict: "id" });
          if (!notifErr) {
            notificationsCount += Math.min(200, notifRows.length - i);
          }
        }

        // 2. Queue Gmail/SMTP notifications for non-example emails
        const realRecipients = acceptedApplicants.filter((app) => {
          if (!app.email || isExampleEmail(app.email)) {
            emailsSkipped += 1;
            return false;
          }
          return true;
        });

        emailsQueued = realRecipients.length;
        if (realRecipients.length > 0) {
          void (async () => {
            for (const app of realRecipients) {
              try {
                await sendCourseAcceptanceEmail({
                  toEmail: app.email,
                  firstName: app.first_name,
                  lastName: app.last_name,
                  applicantId: app.id,
                  courseName: allowed.course.name,
                });
              } catch {
                // Keep processing remaining queued emails
              }
              await new Promise((resolve) => setTimeout(resolve, 150));
            }
          })();
        }
      }

      return NextResponse.json(
        {
          finalized: true,
          finalizedAt: submittedAt,
          notificationsCount,
          emailsQueued,
          emailsSkipped,
        },
        { status: 201, headers }
      );
    }

    const ids: string[] = Array.isArray(body?.applicantIds)
      ? body.applicantIds.filter((id: unknown): id is string => typeof id === "string" && !!id.trim())
      : typeof body?.applicantId === "string" && body.applicantId.trim()
        ? [body.applicantId.trim()]
        : [];

    if (!ids.length || ids.length > 500) {
      return fail("Select at least one passed student to accept.", 400);
    }

    // Verify all requested students belong to this course and passed the exam
    const [{ data: applicants, error: appError }, { data: results, error: resError }] = await Promise.all([
      allowed.supabase
        .from("applicants")
        .select("id")
        .in("id", ids)
        .eq("chosen_course", allowed.course.name)
        .eq("is_active", true)
        .neq("status", "Disqualified"),
      allowed.supabase
        .from("exam_results")
        .select("applicant_id")
        .in("applicant_id", ids)
        .eq("is_active", true)
        .eq("status", "Released")
        .eq("qualified", true),
    ]);

    if (appError) throw appError;
    if (resError) throw resError;

    const validApps = new Set((applicants ?? []).map((a) => a.id));
    const passedApps = new Set((results ?? []).map((r) => r.applicant_id).filter(Boolean));
    const eligibleIds = ids.filter((id) => validApps.has(id) && passedApps.has(id));

    if (!eligibleIds.length) {
      return fail("No eligible passed students in your course were found for that selection.", 400);
    }

    const rows = eligibleIds.map((applicantId) => ({
      applicant_id: applicantId,
      course_id: allowed.course.id,
      accepted_by: allowed.session.id,
    }));

    const { error } = await allowed.supabase
      .from("course_class_acceptances")
      .upsert(rows, { onConflict: "applicant_id" });

    if (error) throw error;
    return NextResponse.json({ acceptedCount: eligibleIds.length }, { status: 201, headers });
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

    const applicantId = new URL(request.url).searchParams.get("applicantId")?.trim() ?? "";
    if (!applicantId) return fail("Missing applicant ID.", 400);

    const { data: existingSub, error: subCheckError } = await allowed.supabase
      .from("course_acceptance_submissions")
      .select("submitted_at")
      .eq("course_id", allowed.course.id)
      .maybeSingle();
    if (subCheckError) throw subCheckError;
    if (existingSub) {
      return fail("The accepted students list has already been finalized. No further changes can be made.", 409);
    }

    const { error } = await allowed.supabase
      .from("course_class_acceptances")
      .delete()
      .eq("applicant_id", applicantId)
      .eq("course_id", allowed.course.id);

    if (error) throw error;
    return NextResponse.json({ removed: true }, { headers });
  } catch (error) {
    return handleError(error);
  }
}
