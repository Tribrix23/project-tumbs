import { NextResponse } from "next/server";
import { evaluatePassword } from "@/lib/password-rules";
import { getSupabaseAdmin, hashPassword } from "@/lib/supabase-admin";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      email?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    const id = (body.id ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const newPassword = body.newPassword ?? "";
    const confirmPassword = body.confirmPassword ?? "";

    if (!id && !email) {
      return NextResponse.json(
        { error: "Faculty account identifier is required." },
        { status: 400 }
      );
    }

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

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("faculty_users")
      .update({
        password_hash: hashPassword(newPassword),
        must_change_password: false,
        updated_at: new Date().toISOString(),
      });

    if (id) {
      query = query.eq("id", id);
    } else {
      query = query.eq("email", email);
    }

    const { error } = await query;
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
            : "Unexpected error updating password.",
      },
      { status: 500 }
    );
  }
}
