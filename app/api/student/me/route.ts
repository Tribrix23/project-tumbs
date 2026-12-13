import { NextResponse } from "next/server";
import { getStudentSession } from "@/lib/student-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { resolveStudentProfile } from "@/lib/student-profile";

export async function GET() {
  try {
    const session = await getStudentSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: row, error } = await getSupabaseAdmin()
      .from("student_accounts")
      .select("id, student_number, applicant_id, credential_id, email, full_name, course_id, must_change_password, is_active")
      .eq("id", session.id)
      .maybeSingle();

    if (error) throw error;
    if (!row || row.is_active === false) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const student = await resolveStudentProfile(row);
    return NextResponse.json({ student }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unable to load student profile." },
      { status: 500 }
    );
  }
}
