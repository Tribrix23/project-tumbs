import { NextResponse } from "next/server";
import { evaluatePassword } from "@/lib/password-rules";
import { getSupabaseAdmin, hashPassword } from "@/lib/supabase-admin";
import { getFacultySession, setFacultySession } from "@/lib/faculty-session";

export async function POST(req: Request) {
  try {
    const faculty = await getFacultySession();
    if (!faculty) {
      return NextResponse.json({ error: "Sign in again to change your password." }, { status: 401 });
    }
    if (!faculty.must_change_password) {
      return NextResponse.json({ error: "This account has already changed its temporary password." }, { status: 409 });
    }
    const body = (await req.json()) as {
      newPassword?: string;
      confirmPassword?: string;
    };

    const newPassword = body.newPassword ?? "";
    const confirmPassword = body.confirmPassword ?? "";

    const checks = evaluatePassword(newPassword);
    if (!checks.isValid) {
      return NextResponse.json(
        {
          error:
            "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.",
        },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match." },
        { status: 400 }
      );
    }

    const passwordHash = hashPassword(newPassword);
    const { data, error } = await getSupabaseAdmin()
      .from("faculty_users")
      .update({
        password_hash: passwordHash,
        must_change_password: false,
        updated_at: new Date().toISOString(),
      })
      .eq("id", faculty.id)
      .eq("is_active", true)
      .eq("password_hash", faculty.password_hash)
      .eq("must_change_password", true)
      .select("id")
      .maybeSingle();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Sign in again before updating your password." }, { status: 409 });
    }
    const response = NextResponse.json({ ok: true });
    setFacultySession(response, faculty.id, passwordHash);
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error updating password.",
      },
      { status: 500 }
    );
  }
}
