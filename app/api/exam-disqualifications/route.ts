import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { ExamDisqualification } from "@/lib/admission-test";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const testId = searchParams.get("testId");
    const applicantId = searchParams.get("applicantId");
    const applicantEmail = searchParams.get("applicantEmail");

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("exam_disqualifications")
      .select(
        "id, test_id, applicant_id, applicant_name, applicant_email, reason, warnings_count, answers, duration_seconds, disqualified_at"
      )
      .eq("is_active", true)
      .order("disqualified_at", { ascending: false });

    if (testId) {
      query = query.eq("test_id", testId);
    }
    if (applicantId) {
      query = query.eq("applicant_id", applicantId);
    }
    if (applicantEmail) {
      query = query.eq("applicant_email", applicantEmail);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const disqualifications: ExamDisqualification[] = (data ?? []).map(
      (row) => ({
        id: row.id,
        testId: row.test_id,
        applicantId: row.applicant_id ?? undefined,
        applicantName: row.applicant_name,
        applicantEmail: row.applicant_email,
        reason: row.reason,
        warningsCount: row.warnings_count ?? 3,
        answers: (row.answers ?? {}) as ExamDisqualification["answers"],
        durationSeconds: row.duration_seconds ?? 0,
        disqualifiedAt: row.disqualified_at,
      })
    );

    return NextResponse.json(
      { disqualifications },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load exam disqualifications.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      disqualification?: ExamDisqualification;
    };
    const d = body.disqualification;
    if (!d || !d.id || !d.testId) {
      return NextResponse.json(
        { error: "Missing disqualification payload." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    let validApplicantId: string | null = null;
    if (d.applicantId) {
      const { data: appRow } = await supabase
        .from("applicants")
        .select("id")
        .eq("id", d.applicantId)
        .maybeSingle();
      if (appRow?.id) validApplicantId = appRow.id;
    }

    const { error } = await supabase.from("exam_disqualifications").upsert(
      {
        id: d.id,
        test_id: d.testId,
        applicant_id: validApplicantId,
        applicant_name: d.applicantName || "Applicant",
        applicant_email: d.applicantEmail || "applicant@jdjs.edu",
        reason:
          d.reason ||
          "Repeated proctoring or tab-switching violation after final warning.",
        warnings_count: d.warningsCount ?? 3,
        answers: d.answers ?? {},
        duration_seconds: d.durationSeconds ?? 0,
        is_active: true,
        disqualified_at: d.disqualifiedAt || new Date().toISOString(),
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
            : "Failed to save exam disqualification.",
      },
      { status: 500 }
    );
  }
}
