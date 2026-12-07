import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

interface ConfirmBody {
  email?: string;
  token?: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ConfirmBody;
    const email = (body.email ?? "").trim().toLowerCase();
    const token = (body.token ?? "").trim();

    if (!email || !token) {
      return NextResponse.json(
        {
          status: "invalid",
          error: "Missing confirmation email or token.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { data: row, error } = await supabase
      .from("applicants")
      .select(
        "id, email, first_name, middle_name, last_name, mobile, dob, sex, program, status, is_active, activated, credentials_submitted, activation_token, activation_expires_at"
      )
      .eq("email", email)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { status: "invalid", error: error.message },
        { status: 500 }
      );
    }

    if (!row) {
      return NextResponse.json(
        {
          status: "invalid",
          error: "No admissions account found for this email.",
        },
        { status: 404 }
      );
    }

    const buildUserPayload = (statusOverride?: string) => ({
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
      status: statusOverride ?? row.status,
      isActive: row.is_active !== false,
      credentialsSubmitted: Boolean(row.credentials_submitted),
    });

    if (row.activated === true) {
      return NextResponse.json({
        status: "already_activated",
        applicant: buildUserPayload(),
      });
    }

    if (!row.activation_token || row.activation_token !== token) {
      return NextResponse.json(
        {
          status: "invalid",
          error: "This confirmation link is invalid or has already been used.",
        },
        { status: 400 }
      );
    }

    if (
      !row.activation_expires_at ||
      Date.now() > Date.parse(row.activation_expires_at)
    ) {
      return NextResponse.json(
        {
          status: "expired",
          error: "This confirmation link has expired. Please request a new one.",
        },
        { status: 410 }
      );
    }

    const { error: updateError } = await supabase
      .from("applicants")
      .update({
        activated: true,
        status: "Verified & Active",
        activation_token: null,
        activation_expires_at: null,
      })
      .eq("id", row.id);

    if (updateError) {
      return NextResponse.json(
        { status: "invalid", error: updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "activated",
      applicant: buildUserPayload("Verified & Active"),
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: "invalid",
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error during confirmation.",
      },
      { status: 500 }
    );
  }
}
