import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { AdmissionTestResponse } from "@/lib/admission-test";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const testId = searchParams.get("testId");
    const applicantId = searchParams.get("applicantId");
    const applicantEmail = searchParams.get("applicantEmail");
    const forCourseFacultyParam = searchParams.get("forCourseFaculty");
    const facultyEmailParam = (searchParams.get("facultyEmail") ?? "")
      .trim()
      .toLowerCase();

    if (forCourseFacultyParam === "true" && !facultyEmailParam) {
      return NextResponse.json(
        { responses: [] },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("admission_test_responses")
      .select(
        "id, test_id, applicant_id, applicant_name, applicant_email, answers, auto_score, total_possible_points, duration_seconds, for_course_faculty, faculty_email, submitted_at"
      )
      .eq("is_active", true)
      .order("submitted_at", { ascending: false });

    if (testId) {
      query = query.eq("test_id", testId);
    }
    if (applicantId) {
      query = query.eq("applicant_id", applicantId);
    }
    if (applicantEmail) {
      query = query.eq("applicant_email", applicantEmail);
    }
    if (forCourseFacultyParam === "true") {
      query = query
        .eq("for_course_faculty", true)
        .ilike("faculty_email", facultyEmailParam);
    } else if (forCourseFacultyParam === "false") {
      query = query.eq("for_course_faculty", false);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const responses: AdmissionTestResponse[] = (data ?? []).map((row) => ({
      id: row.id,
      testId: row.test_id,
      applicantId: row.applicant_id ?? undefined,
      applicantName: row.applicant_name,
      applicantEmail: row.applicant_email,
      submittedAt: row.submitted_at,
      durationSeconds: row.duration_seconds ?? 0,
      answers: (row.answers ?? {}) as AdmissionTestResponse["answers"],
      autoScore: row.auto_score ?? 0,
      totalPossiblePoints: row.total_possible_points ?? 0,
      forCourseFaculty: Boolean(row.for_course_faculty),
      facultyEmail: row.faculty_email ?? undefined,
    }));

    return NextResponse.json(
      { responses },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load test responses.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      response?: AdmissionTestResponse;
    };
    const r = body.response;
    if (!r || !r.id || !r.testId) {
      return NextResponse.json(
        { error: "Missing response payload." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    let validApplicantId: string | null = null;
    if (r.applicantId) {
      const { data: appRow } = await supabase
        .from("applicants")
        .select("id")
        .eq("id", r.applicantId)
        .maybeSingle();
      if (appRow?.id) validApplicantId = appRow.id;
    }

    let forCourseFaculty = Boolean(r.forCourseFaculty);
    let facultyEmail: string | null = r.facultyEmail ?? null;
    if (r.forCourseFaculty === undefined || !facultyEmail) {
      const { data: testRow } = await supabase
        .from("admission_tests")
        .select("for_course_faculty, created_by")
        .eq("id", r.testId)
        .maybeSingle();
      if (testRow) {
        if (r.forCourseFaculty === undefined) {
          forCourseFaculty = Boolean(testRow.for_course_faculty);
        }
        if (!facultyEmail && testRow.created_by) {
          facultyEmail = testRow.created_by;
        }
      }
    }

    const { error } = await supabase.from("admission_test_responses").upsert(
      {
        id: r.id,
        test_id: r.testId,
        applicant_id: validApplicantId,
        applicant_name: r.applicantName || "Applicant",
        applicant_email: r.applicantEmail || "applicant@jdjs.edu",
        answers: r.answers ?? {},
        auto_score: r.autoScore ?? 0,
        total_possible_points: r.totalPossiblePoints ?? 0,
        duration_seconds: r.durationSeconds ?? 0,
        for_course_faculty: forCourseFaculty,
        faculty_email: facultyEmail,
        is_active: true,
        submitted_at: r.submittedAt || new Date().toISOString(),
      },
      { onConflict: "id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to save test response.",
      },
      { status: 500 }
    );
  }
}
