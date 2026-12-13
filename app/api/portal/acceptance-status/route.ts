import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const headers = { "Cache-Control": "no-store" };
const isMissingTable = (error: { code?: string } | null) =>
  ["42P01", "PGRST205", "PGRST200", "PGRST202"].includes(error?.code ?? "");

export async function GET(request: Request) {
  try {
    const email = new URL(request.url).searchParams.get("applicantEmail")?.trim().toLowerCase() ?? "";
    if (!email) {
      return NextResponse.json({ finalized: false, accepted: false, submittedAt: null }, { headers });
    }

    const supabase = getSupabaseAdmin();
    const { data: applicant, error: appErr } = await supabase
      .from("applicants")
      .select("id,chosen_course")
      .ilike("email", email)
      .eq("is_active", true)
      .maybeSingle();
    if (appErr) throw appErr;
    if (!applicant?.chosen_course) {
      return NextResponse.json({ finalized: false, accepted: false, submittedAt: null }, { headers });
    }

    const { data: course, error: courseErr } = await supabase
      .from("courses")
      .select("id")
      .eq("name", applicant.chosen_course)
      .maybeSingle();
    if (courseErr) throw courseErr;
    if (!course) {
      return NextResponse.json({ finalized: false, accepted: false, submittedAt: null }, { headers });
    }

    const [subRes, accRes] = await Promise.all([
      supabase
        .from("course_acceptance_submissions")
        .select("submitted_at")
        .eq("course_id", course.id)
        .maybeSingle(),
      supabase
        .from("course_class_acceptances")
        .select("applicant_id")
        .eq("applicant_id", applicant.id)
        .eq("course_id", course.id)
        .maybeSingle(),
    ]);

    if (subRes.error && !isMissingTable(subRes.error)) throw subRes.error;
    if (accRes.error && !isMissingTable(accRes.error)) throw accRes.error;

    return NextResponse.json(
      {
        finalized: !!subRes.data,
        accepted: !!accRes.data,
        submittedAt: subRes.data?.submitted_at ?? null,
      },
      { headers }
    );
  } catch {
    return NextResponse.json({ finalized: false, accepted: false, submittedAt: null }, { headers });
  }
}
