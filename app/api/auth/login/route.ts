import { NextResponse } from "next/server";
import { authenticateApplicant } from "@/lib/db";
import { getSupabaseAdmin, verifyPassword } from "@/lib/supabase-admin";
import { clearApplicantScheduleSession, setApplicantScheduleSession } from "@/lib/applicant-schedule-session";

interface LoginBody {
  email?: string;
  password?: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as LoginBody;
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    // Support built-in demo account
    const demoUser = authenticateApplicant(email, password);
    if (demoUser) {
      const { password: _omit, ...safeDemo } = demoUser;
      void _omit;
      const response = NextResponse.json({ user: safeDemo });
      clearApplicantScheduleSession(response);
      return response;
    }

    const supabase = getSupabaseAdmin();

    // Authenticate exclusively against public.applicants
    const { data: row, error } = await supabase
      .from("applicants")
      .select(
        "id, email, password_hash, first_name, middle_name, last_name, mobile, dob, sex, program, status, is_active, activated, credentials_submitted"
      )
      .eq("email", email)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (row.is_active === false) {
      return NextResponse.json(
        { error: "This applicant account is currently inactive." },
        { status: 403 }
      );
    }

    if (row.activated === false) {
      return NextResponse.json(
        {
          error:
            "Your account is not activated yet. Please click the Confirm Account link sent to your email.",
          needsConfirmation: true,
        },
        { status: 403 }
      );
    }

    const response = NextResponse.json({
      user: {
        id: row.id,
        email: row.email,
        firstName: row.first_name,
        middleName: row.middle_name,
        lastName: row.last_name,
        mobile: row.mobile,
        dob: row.dob,
        sex: row.sex,
        intake: "AY 2027–2028 Term 1",
        program: row.program,
        status: row.status,
        isActive: row.is_active,
        credentialsSubmitted: Boolean(row.credentials_submitted),
      },
    });
    setApplicantScheduleSession(response, row.id, row.password_hash);
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Unexpected error during login.",
      },
      { status: 500 }
    );
  }
}
