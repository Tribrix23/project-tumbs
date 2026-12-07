import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { sendConfirmationEmail } from "@/lib/mailer";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string };
    const email = (body.email ?? "").trim().toLowerCase();

    if (!email) {
      return NextResponse.json(
        { error: "Email address is required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: row, error } = await supabase
      .from("applicants")
      .select("id, email, first_name, last_name, program, activated")
      .eq("email", email)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!row) {
      return NextResponse.json(
        { error: "No admissions account found for this email." },
        { status: 404 }
      );
    }

    if (row.activated === true) {
      return NextResponse.json(
        { error: "This account is already activated. You may sign in." },
        { status: 400 }
      );
    }

    const activationToken = randomBytes(32).toString("hex");
    const activationExpiresAt = new Date(
      Date.now() + 24 * 60 * 60 * 1000
    ).toISOString();

    const { error: updateError } = await supabase
      .from("applicants")
      .update({
        activated: false,
        activation_token: activationToken,
        activation_expires_at: activationExpiresAt,
      })
      .eq("id", row.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    const origin = new URL(req.url).origin;
    const confirmUrl = `${origin}/auth/confirm?token=${encodeURIComponent(
      activationToken
    )}&email=${encodeURIComponent(email)}`;

    const mailResult = await sendConfirmationEmail({
      toEmail: email,
      firstName: row.first_name || "Applicant",
      lastName: row.last_name || "",
      applicantId: row.id,
      program: row.program || "Undergraduate Admissions",
      confirmUrl,
    });

    if (!mailResult.sent) {
      return NextResponse.json(
        {
          error:
            mailResult.error ||
            "Unable to send confirmation email. Please check your email settings.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ sent: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error resending confirmation email.",
      },
      { status: 500 }
    );
  }
}
