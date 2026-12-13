import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendApplicantVerifiedEmail } from "@/lib/mailer";
import { getFacultySession } from "@/lib/faculty-session";

interface ApplicantRow {
  id: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  email: string;
  mobile: string | null;
  dob: string | null;
  sex: string | null;
  program: string | null;
  chosen_course: string | null;
  status: string | null;
  course_review_status: string | null;
  credentials_submitted: boolean | null;
  course_signature_url: string | null;
  course_identity_submitted_at: string | null;
  created_at: string;
}

interface CredRow {
  applicant_id: string;
  address_info: Record<string, unknown> | null;
  family_info: Record<string, unknown> | null;
  elementary_background: Record<string, unknown> | null;
  shs_background: Record<string, unknown> | null;
  documents: Record<
    string,
    { fileName?: string; url?: string; contentType?: string }
  > | null;
  status: string | null;
  submitted_at: string | null;
}

async function facultyScope() {
  const session = await getFacultySession();
  if (!session) return NextResponse.json({ error: "Sign in again to review applicants." }, { status: 401 });
  if (session.must_change_password) return NextResponse.json({ error: "Change your temporary password before reviewing applicants." }, { status: 403 });
  const supabase = getSupabaseAdmin();
  const forCourseFaculty = Boolean(session.course_faculty || session.role === "Course Faculty");
  let courseName: string | null = null;
  if (forCourseFaculty) {
    const explicit = session.course_id?.trim();
    const legacy = !explicit && /^([a-z0-9]+)\.faculty@jdjs\.edu$/i.exec(session.email ?? "")?.[1];
    if (!explicit && !legacy) return NextResponse.json({ error: "Ask Admissions Faculty to assign your course first." }, { status: 403 });
    const query = supabase.from("courses").select("id,name");
    const { data, error } = await (explicit ? query.eq("id", explicit) : query.ilike("id", `CRS-${legacy}`)).limit(2);
    if (error) throw error;
    if (data?.length !== 1) return NextResponse.json({ error: "Your assigned course could not be found." }, { status: 403 });
    courseName = data[0].name;
  }
  return { supabase, forCourseFaculty, courseName };
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawQ = (searchParams.get("q") ?? "").trim();
    const safeQ = rawQ.replace(/[%_,()]/g, " ").trim();
    const scope = await facultyScope();
    if (scope instanceof NextResponse) return scope;
    const { supabase, forCourseFaculty, courseName } = scope;

    let applicantsQuery = supabase
      .from("applicants")
      .select(
        "id, first_name, middle_name, last_name, email, mobile, dob, sex, program, chosen_course, status, course_review_status, credentials_submitted, course_signature_url, course_identity_submitted_at, created_at"
      ).eq("is_active", true)
      .not("id", "like", "MOCK-%").not("email", "like", "bscs.mock.%@example.test");

    if (forCourseFaculty) {
      if (courseName) {
        applicantsQuery = applicantsQuery
          .eq("chosen_course", courseName)
          .eq("credentials_submitted", true);
      } else {
        return NextResponse.json(
          { applicants: [] },
          { headers: { "Cache-Control": "no-store, max-age=0" } }
        );
      }
    }

    if (safeQ) {
      applicantsQuery = applicantsQuery
        .or(
          `first_name.ilike.%${safeQ}%,last_name.ilike.%${safeQ}%,email.ilike.%${safeQ}%,program.ilike.%${safeQ}%`
        )
        .order("last_name", { ascending: true })
        .order("first_name", { ascending: true });
    } else {
      applicantsQuery = applicantsQuery.order("created_at", {
        ascending: false,
      });
    }

    const applicantRows: ApplicantRow[] = [];
    for (let offset = 0; ; offset += 250) {
      const { data, error } = await applicantsQuery.range(offset, offset + 249);
      if (error) throw error;
      applicantRows.push(...(data ?? []) as ApplicantRow[]);
      if (!data || data.length < 250) break;
    }
    const applicantIds = applicantRows.map((a) => a.id);

    const credsByApplicantId = new Map<string, CredRow>();
    for (let offset = 0; offset < applicantIds.length; offset += 100) {
      const { data: credsData, error: credsError } = await supabase
        .from("applicant_credentials")
        .select(
          "applicant_id, address_info, family_info, elementary_background, shs_background, documents, status, submitted_at"
        )
        .in("applicant_id", applicantIds.slice(offset, offset + 100));
      if (credsError) throw credsError;

      for (const c of (credsData ?? []) as CredRow[]) {
        credsByApplicantId.set(c.applicant_id, c);
      }
    }

    const applicants = applicantRows.map((a) => {
      const cred = credsByApplicantId.get(a.id);
      return {
        id: a.id,
        firstName: a.first_name,
        middleName: a.middle_name ?? "",
        lastName: a.last_name,
        email: a.email,
        mobile: a.mobile ?? "",
        dob: a.dob ?? "",
        sex: a.sex ?? "",
        intake: "AY 2027–2028 Term 1",
        program: (forCourseFaculty ? a.chosen_course : a.program) ?? "",
        status: forCourseFaculty
          ? a.course_review_status || "For Verification"
          : a.status || "For Verification",
        courseReviewStatus: a.course_review_status || "For Verification",
        credentialsSubmitted: Boolean(a.credentials_submitted),
        hasCourseSignature: Boolean(a.course_signature_url),
        addressInfo: cred?.address_info ?? null,
        familyInfo: cred?.family_info ?? null,
        elementaryBackground: cred?.elementary_background ?? null,
        shsBackground: cred?.shs_background ?? null,
        documents: cred?.documents ?? {},
      };
    });

    return NextResponse.json(
      { applicants },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load applicants.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      email?: string;
      status?: string;
      forCourseFaculty?: boolean;
    };
    const id = (body.id ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const status = (body.status ?? "").trim();
    const scope = await facultyScope();
    if (scope instanceof NextResponse) return scope;
    const { supabase, forCourseFaculty, courseName } = scope;

    if ((!id && !email) || !status) {
      return NextResponse.json(
        { error: "Applicant identifier and status are required." },
        { status: 400 }
      );
    }

    if (!["For Verification", "Waiting to be Updated", "Verified & Approved", "Disqualified"].includes(status)) return NextResponse.json({ error: "Choose a valid review status." }, { status: 400 });

    // Load applicant details for the verification notification and email.
    let lookupQuery = supabase
      .from("applicants")
      .select("id, email, first_name, last_name, program, status, course_review_status, credentials_submitted").eq("is_active", true)
      .not("id", "like", "MOCK-%").not("email", "like", "bscs.mock.%@example.test");
    if (forCourseFaculty) lookupQuery = lookupQuery.eq("chosen_course", courseName);
    if (id) {
      lookupQuery = lookupQuery.eq("id", id);
    } else {
      lookupQuery = lookupQuery.eq("email", email);
    }
    const { data: existingApp, error: lookupError } = await lookupQuery.maybeSingle();
    if (lookupError) throw lookupError;
    if (!existingApp) return NextResponse.json({ error: "Applicant not found in your review scope." }, { status: 404 });
    if (status === "Verified & Approved" && !existingApp.credentials_submitted) return NextResponse.json({ error: "Credentials must be submitted before approval." }, { status: 409 });

    if (status === "Verified & Approved") {
      const { data: credentials, error: credentialsError } = await supabase.from("applicant_credentials")
        .select("applicant_id").eq("applicant_id", existingApp.id).eq("status", "Submitted")
        .not("metadata", "cs", '{"synthetic":true}').maybeSingle();
      if (credentialsError) throw credentialsError;
      if (!credentials) return NextResponse.json({ error: "An actual credential submission is required before approval." }, { status: 409 });
    }

    let updateQuery = supabase
      .from("applicants")
      .update(forCourseFaculty ? { course_review_status: status } : { status });
    if (forCourseFaculty) updateQuery = updateQuery.eq("chosen_course", courseName);
    if (id) {
      updateQuery = updateQuery.eq("id", id);
    } else {
      updateQuery = updateQuery.eq("email", email);
    }

    const { error } = await updateQuery;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let emailSent = false;
    if (
      status === "Verified & Approved" &&
      existingApp &&
      (forCourseFaculty ? existingApp.course_review_status : existingApp.status) !== "Verified & Approved"
    ) {
      try {
        await supabase.from("notifications").insert({
          id: `notif_ver_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          applicant_id: existingApp.id,
          title: "Documents Verified & Approved",
          message: `Congratulations! Your submitted admission documents for ${existingApp.program || "your program"} have been verified and approved. You may now access your Exam Calendar and Online Examination.`,
          is_read: false,
        });
      } catch {
        // non-fatal notification insert error
      }

      if (existingApp.email) {
        const mailRes = await sendApplicantVerifiedEmail({
          toEmail: existingApp.email,
          firstName: existingApp.first_name ?? "Applicant",
          lastName: existingApp.last_name ?? "",
          applicantId: existingApp.id,
          program: existingApp.program ?? "College Admissions",
        });
        emailSent = mailRes.sent;
      }
    }

    return NextResponse.json({ ok: true, status, emailSent });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update applicant status.",
      },
      { status: 500 }
    );
  }
}
