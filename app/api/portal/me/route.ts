import { NextResponse } from "next/server";
import { HARDCODED_APPLICANTS } from "@/lib/db";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get("id") ?? "").trim();
    const email = (searchParams.get("email") ?? "").trim().toLowerCase();

    if (!id && !email) {
      return NextResponse.json(
        { error: "Applicant identifier is required." },
        { status: 400 }
      );
    }

    const demoMatch = HARDCODED_APPLICANTS.find(
      (u) =>
        (id && u.id === id) || (email && u.email.toLowerCase() === email)
    );
    if (demoMatch) {
      const { password: _omit, ...safeDemo } = demoMatch;
      void _omit;
      return NextResponse.json(
        { user: safeDemo },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: row, error } = await supabase
      .from("applicants")
      .select(
        "id, email, first_name, middle_name, last_name, mobile, dob, sex, program, status, is_active, activated, credentials_submitted"
      )
      .or(
        id && email
          ? `id.eq.${id},email.eq.${email}`
          : id
          ? `id.eq.${id}`
          : `email.eq.${email}`
      )
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!row) {
      return NextResponse.json(
        { error: "Applicant account no longer exists." },
        { status: 401 }
      );
    }

    if (row.is_active === false) {
      return NextResponse.json(
        { error: "Applicant account is inactive." },
        { status: 403 }
      );
    }

    const { data: credRow } = await supabase
      .from("applicant_credentials")
      .select(
        "address_info, family_info, elementary_background, shs_background, documents, status, submitted_at"
      )
      .eq("applicant_id", row.id)
      .maybeSingle();

    return NextResponse.json(
      {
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
          credentialsSubmitted: row.credentials_submitted,
        },
        credentials: credRow
          ? {
              addressInfo: credRow.address_info ?? {},
              familyInfo: credRow.family_info ?? {},
              elementaryBackground: credRow.elementary_background ?? {},
              shsBackground: credRow.shs_background ?? {},
              documents: credRow.documents ?? {},
              status: credRow.status,
              submittedAt: credRow.submitted_at,
            }
          : null,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error fetching applicant profile.",
      },
      { status: 500 }
    );
  }
}
