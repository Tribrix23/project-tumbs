import { NextResponse } from "next/server";
import { getSupabaseAdmin, verifyPassword } from "@/lib/supabase-admin";
import { setFacultySession } from "@/lib/faculty-session";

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
        { error: "Faculty email and password are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: row, error } = await supabase
      .from("faculty_users")
      .select(
        "id, email, full_name, role, password_hash, must_change_password, is_active, course_faculty, course_id"
      )
      .eq("email", email)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!row || !verifyPassword(password, row.password_hash)) {
      return NextResponse.json(
        { error: "Invalid faculty email or password." },
        { status: 401 }
      );
    }

    if (row.is_active === false) {
      return NextResponse.json(
        { error: "This faculty account is currently inactive." },
        { status: 403 }
      );
    }

    const nameParts = String(row.full_name ?? "").trim().split(/\s+/);
    const firstName = nameParts[0] || "Admin";
    const lastName = nameParts.slice(1).join(" ") || "";

    const response = NextResponse.json({
      faculty: {
        id: row.id,
        email: row.email,
        fullName: row.full_name,
        firstName,
        lastName,
        role: row.role,
        mustChangePassword: Boolean(row.must_change_password),
        courseFaculty: Boolean(row.course_faculty),
        courseId: row.course_id ?? null,
      },
    });
    setFacultySession(response, row.id, row.password_hash);
    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error during faculty login.",
      },
      { status: 500 }
    );
  }
}
