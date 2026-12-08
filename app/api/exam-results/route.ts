import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendExamResultEmail } from "@/lib/mailer";
import {
  computeExamGpa,
  COURSE_GPA_REQUIREMENTS,
  type AdmissionTest,
  type ExamResult,
  type QuestionResponseValue,
} from "@/lib/admission-test";

async function loadCourseList(supabase: ReturnType<typeof getSupabaseAdmin>) {
  const { data: courses } = await supabase
    .from("courses")
    .select("name, minimum_gpa, is_board_course")
    .eq("is_active", true);

  if (courses && courses.length > 0) {
    return courses.map((c) => ({
      name: c.name as string,
      minGpa: Number(c.minimum_gpa ?? 2.2),
      isBoardCourse: Boolean(c.is_board_course),
    }));
  }
  return COURSE_GPA_REQUIREMENTS.map((c) => ({
    name: c.name,
    minGpa: c.minGpa,
    isBoardCourse: c.isBoardCourse,
  }));
}

async function releaseDueTestResults(
  supabase: ReturnType<typeof getSupabaseAdmin>
) {
  const { data: tests } = await supabase
    .from("admission_tests")
    .select("id, config")
    .eq("is_active", true);

  if (!tests || tests.length === 0) return;

  const nowMs = Date.now();
  const dueTests = tests.filter((t) => {
    const cfg = (t.config ?? {}) as Partial<AdmissionTest>;
    if (!cfg.autoReleaseResultsAt) return false;
    const ms = new Date(cfg.autoReleaseResultsAt).getTime();
    return Number.isFinite(ms) && ms <= nowMs;
  });

  if (dueTests.length === 0) return;

  const dueIds = dueTests.map((t) => t.id);

  const [{ data: responses }, { data: existingResults }, { data: courses }, { data: applicants }] =
    await Promise.all([
      supabase
        .from("admission_test_responses")
        .select(
          "id, test_id, applicant_id, applicant_name, applicant_email, answers, auto_score, total_possible_points"
        )
        .in("test_id", dueIds)
        .eq("is_active", true),
      supabase
        .from("exam_results")
        .select("response_id")
        .in("test_id", dueIds)
        .eq("is_active", true),
      supabase
        .from("courses")
        .select("name, minimum_gpa")
        .eq("is_active", true),
      supabase.from("applicants").select("id, email, program"),
    ]);

  const releasedSet = new Set(
    (existingResults ?? []).map((r) => r.response_id)
  );
  const courseMinByName = new Map<string, number>();
  for (const c of COURSE_GPA_REQUIREMENTS) {
    courseMinByName.set(c.name.toLowerCase(), c.minGpa);
  }
  for (const c of courses ?? []) {
    if (c.name && c.minimum_gpa !== null && c.minimum_gpa !== undefined) {
      courseMinByName.set(c.name.toLowerCase(), Number(c.minimum_gpa));
    }
  }
  const programByEmail = new Map<string, string>();
  for (const a of applicants ?? []) {
    if (a.email && a.program) {
      programByEmail.set(a.email.toLowerCase(), a.program);
    }
  }

  const testConfigMap = new Map<string, Partial<AdmissionTest>>();
  for (const t of dueTests) {
    testConfigMap.set(t.id, (t.config ?? {}) as Partial<AdmissionTest>);
  }

  const toInsert = (responses ?? [])
    .filter((r) => !releasedSet.has(r.id))
    .map((r) => {
      const cfg = testConfigMap.get(r.test_id);
      const answers = (r.answers ?? {}) as Record<string, QuestionResponseValue>;
      let manualTotal = 0;
      for (const q of cfg?.questions ?? []) {
        if (q.type === "section_break") continue;
        const val = answers[q.id];
        if (typeof val?.manualPoints === "number") {
          manualTotal += val.manualPoints;
        }
      }
      const totalScore = (r.auto_score ?? 0) + manualTotal;
      const totalPossible = r.total_possible_points ?? 0;
      const computedGpa = computeExamGpa(totalScore, totalPossible);
      const appliedProgram =
        programByEmail.get((r.applicant_email ?? "").toLowerCase()) ?? null;
      const minGpaRequired = appliedProgram
        ? courseMinByName.get(appliedProgram.toLowerCase()) ?? 2.2
        : null;
      const qualified =
        minGpaRequired !== null
          ? computedGpa >= minGpaRequired
          : totalPossible > 0
            ? (totalScore / totalPossible) * 100 >= (cfg?.passingPercentage ?? 75)
            : false;

      return {
        id: `res_${r.id}`,
        response_id: r.id,
        test_id: r.test_id,
        applicant_id: r.applicant_id || null,
        applicant_name: r.applicant_name || "Applicant",
        applicant_email: r.applicant_email || "applicant@jdjs.edu",
        applied_program: appliedProgram,
        total_score: totalScore,
        total_possible_points: totalPossible,
        computed_gpa: computedGpa,
        min_gpa_required: minGpaRequired,
        qualified,
        status: "Released",
        is_active: true,
        released_at: new Date().toISOString(),
      };
    });

  if (toInsert.length > 0) {
    await supabase
      .from("exam_results")
      .upsert(toInsert, { onConflict: "response_id" });

    const allCourses = await loadCourseList(supabase);
    for (const item of toInsert) {
      if (!item.applicant_email) continue;
      const cfg = testConfigMap.get(item.test_id);
      const availableCourses = allCourses.filter(
        (c) => item.computed_gpa >= c.minGpa
      );
      await sendExamResultEmail({
        toEmail: item.applicant_email,
        applicantName: item.applicant_name,
        testTitle: cfg?.title || "College Admission Test",
        appliedProgram: item.applied_program ?? undefined,
        totalScore: item.total_score,
        totalPossiblePoints: item.total_possible_points,
        computedGpa: item.computed_gpa,
        minGpaRequired: item.min_gpa_required ?? undefined,
        qualified: item.qualified,
        availableCourses,
      }).catch(() => {});
    }
  }
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const testId = searchParams.get("testId");
    const applicantId = searchParams.get("applicantId");
    const applicantEmail = searchParams.get("applicantEmail");

    const supabase = getSupabaseAdmin();

    // Auto-release any tests whose scheduled autoReleaseResultsAt has passed
    await releaseDueTestResults(supabase).catch(() => {});

    let query = supabase
      .from("exam_results")
      .select(
        "id, response_id, test_id, applicant_id, applicant_name, applicant_email, applied_program, total_score, total_possible_points, computed_gpa, min_gpa_required, qualified, status, released_at"
      )
      .eq("is_active", true)
      .order("released_at", { ascending: false });

    if (testId) query = query.eq("test_id", testId);
    if (applicantId) query = query.eq("applicant_id", applicantId);
    if (applicantEmail) query = query.eq("applicant_email", applicantEmail);

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const results: ExamResult[] = (data ?? []).map((row) => ({
      id: row.id,
      responseId: row.response_id,
      testId: row.test_id,
      applicantId: row.applicant_id ?? undefined,
      applicantName: row.applicant_name,
      applicantEmail: row.applicant_email,
      appliedProgram: row.applied_program ?? undefined,
      totalScore: row.total_score ?? 0,
      totalPossiblePoints: row.total_possible_points ?? 0,
      computedGpa: Number(row.computed_gpa ?? 0),
      minGpaRequired:
        row.min_gpa_required !== null && row.min_gpa_required !== undefined
          ? Number(row.min_gpa_required)
          : undefined,
      qualified: Boolean(row.qualified),
      status: row.status ?? "Released",
      releasedAt: row.released_at,
    }));

    return NextResponse.json(
      { results },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load exam results.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { result?: ExamResult };
    const r = body.result;
    if (!r || !r.responseId || !r.testId) {
      return NextResponse.json(
        { error: "Missing exam result payload." },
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

    const { error } = await supabase.from("exam_results").upsert(
      {
        id: r.id || `res_${r.responseId}`,
        response_id: r.responseId,
        test_id: r.testId,
        applicant_id: validApplicantId,
        applicant_name: r.applicantName || "Applicant",
        applicant_email: r.applicantEmail || "applicant@jdjs.edu",
        applied_program: r.appliedProgram || null,
        total_score: r.totalScore ?? 0,
        total_possible_points: r.totalPossiblePoints ?? 0,
        computed_gpa: r.computedGpa ?? 0,
        min_gpa_required: r.minGpaRequired ?? null,
        qualified: Boolean(r.qualified),
        status: r.status || "Released",
        is_active: true,
        released_at: r.releasedAt || new Date().toISOString(),
      },
      { onConflict: "response_id" }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (r.applicantEmail) {
      const [{ data: testRow }, allCourses] = await Promise.all([
        supabase
          .from("admission_tests")
          .select("title")
          .eq("id", r.testId)
          .maybeSingle(),
        loadCourseList(supabase),
      ]);
      const availableCourses = allCourses.filter(
        (c) => (r.computedGpa ?? 0) >= c.minGpa
      );
      await sendExamResultEmail({
        toEmail: r.applicantEmail,
        applicantName: r.applicantName || "Applicant",
        testTitle: testRow?.title || "College Admission Test",
        appliedProgram: r.appliedProgram,
        totalScore: r.totalScore ?? 0,
        totalPossiblePoints: r.totalPossiblePoints ?? 0,
        computedGpa: r.computedGpa ?? 0,
        minGpaRequired: r.minGpaRequired,
        qualified: Boolean(r.qualified),
        availableCourses,
      }).catch(() => {});
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save exam result.",
      },
      { status: 500 }
    );
  }
}
