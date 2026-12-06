import { NextResponse } from "next/server";
import { authenticateApplicant } from "@/lib/db";
import { getSupabaseAdmin, verifyPassword } from "@/lib/supabase-admin";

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
      return NextResponse.json({ user: safeDemo });
    }

    const supabase = getSupabaseAdmin();

    // Authenticate via Supabase Auth
    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({ email, password });

    if (!authError && authData.user) {
      const meta = (authData.user.user_metadata ?? {}) as Record<
        string,
        unknown
      >;
      if (meta.is_active === false) {
        return NextResponse.json(
          { error: "This applicant account is currently inactive." },
          { status: 403 }
        );
      }
      return NextResponse.json({
        user: {
          id: String(meta.id || authData.user.id),
          email: authData.user.email ?? email,
          firstName: String(meta.firstName ?? ""),
          middleName: String(meta.middleName ?? ""),
          lastName: String(meta.lastName ?? ""),
          mobile: String(meta.mobile ?? ""),
          dob: String(meta.dob ?? ""),
          sex: String(meta.sex ?? "M"),
          intake: "AY 2027–2028 Term 1",
          program: String(meta.program ?? "BS Computer Science"),
          status: String(meta.status ?? "For Verification"),
          isActive: meta.is_active !== false,
        },
      });
    }

    // Fallback check against public.applicants table if it exists
    const { data: row, error: tableError } = await supabase
      .from("applicants")
      .select(
        "id, email, password_hash, first_name, middle_name, last_name, mobile, dob, sex, program, status, is_active"
      )
      .eq("email", email)
      .maybeSingle();

    if (!tableError && row && verifyPassword(password, row.password_hash)) {
      if (row.is_active === false) {
        return NextResponse.json(
          { error: "This applicant account is currently inactive." },
          { status: 403 }
        );
      }
      return NextResponse.json({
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
        },
      });
    }

    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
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
