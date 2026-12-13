import { NextResponse } from "next/server";
import { getSupabaseAdmin, verifyPassword } from "@/lib/supabase-admin";
import { setStudentSession } from "@/lib/student-session";
import { resolveStudentProfile } from "@/lib/student-profile";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
    };
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Student email and password are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: row, error } = await supabase
      .from("student_accounts")
      .select("id, student_number, applicant_id, credential_id, email, full_name, course_id, password_hash, must_change_password, is_active")
      .eq("email", email)
      .maybeSingle();

    if (error) {
      const code = (error as { code?: string }).code;
      if (["42P01", "PGRST205"].includes(code ?? "")) {
        return NextResponse.json(
          { error: "Student accounts table is not set up yet. Run migration 043 in Supabase." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Invalid student email or password." },
        { status: 401 }
      );
    }

    if (row.is_active === false) {
      return NextResponse.json(
        { error: "This student account is currently inactive." },
        { status: 403 }
      );
    }

    const student = await resolveStudentProfile(row);
    const response = NextResponse.json({ student });
    setStudentSession(response, row.id, row.password_hash);
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Unexpected error during student login.",
      },
      { status: 500 }
    );
  }
}
