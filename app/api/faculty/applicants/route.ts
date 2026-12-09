import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendApplicantVerifiedEmail } from "@/lib/mailer";
import { COURSE_GPA_REQUIREMENTS } from "@/lib/admission-test";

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
  status: string | null;
  course_review_status: string | null;
  credentials_submitted: boolean | null;
  course_photo_url: string | null;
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

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawQ = (searchParams.get("q") ?? "").trim();
    const safeQ = rawQ.replace(/[%_,()]/g, " ").trim();
    const forCourseFaculty =
      searchParams.get("forCourseFaculty") === "true";
    const courseIdParam = (searchParams.get("courseId") ?? "").trim();
    const facultyEmailParam = (searchParams.get("facultyEmail") ?? "")
      .trim()
      .toLowerCase();

    const matchedCourse = forCourseFaculty
      ? COURSE_GPA_REQUIREMENTS.find(
          (c) =>
            (courseIdParam &&
              c.id.toLowerCase() === courseIdParam.toLowerCase()) ||
            (facultyEmailParam &&
              c.id.replace("CRS-", "").toLowerCase() ===
                facultyEmailParam.split(".")[0])
        )
      : undefined;

    const supabase = getSupabaseAdmin();

    let applicantsQuery = supabase
      .from("applicants")
      .select(
        "id, first_name, middle_name, last_name, email, mobile, dob, sex, program, status, course_review_status, credentials_submitted, course_photo_url, course_signature_url, course_identity_submitted_at, created_at"
      );

    if (forCourseFaculty) {
      if (matchedCourse) {
        applicantsQuery = applicantsQuery
          .ilike("chosen_course", matchedCourse.name)
          .not("course_identity_submitted_at", "is", null)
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

    const { data: applicantsData, error: appErr } = await applicantsQuery;

    if (appErr) {
      return NextResponse.json({ error: appErr.message }, { status: 500 });
    }

    const applicantRows = (applicantsData ?? []) as ApplicantRow[];
    const applicantIds = applicantRows.map((a) => a.id);

    const credsByApplicantId = new Map<string, CredRow>();
    if (applicantIds.length > 0) {
      const { data: credsData } = await supabase
        .from("applicant_credentials")
        .select(
          "applicant_id, address_info, family_info, elementary_background, shs_background, documents, status, submitted_at"
        )
        .in("applicant_id", applicantIds);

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
        program: a.program ?? "",
        status: forCourseFaculty
          ? a.course_review_status || "For Verification"
          : a.status || "For Verification",
        courseReviewStatus: a.course_review_status || "For Verification",
        credentialsSubmitted: Boolean(a.credentials_submitted),
        coursePhotoUrl: a.course_photo_url ?? null,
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
    const forCourseFaculty = Boolean(body.forCourseFaculty);

    if ((!id && !email) || !status) {
      return NextResponse.json(
        { error: "Applicant identifier and status are required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Load applicant details so we can send notification & Brevo email on verification
    let lookupQuery = supabase
      .from("applicants")
      .select("id, email, first_name, last_name, program, status");
    if (id) {
      lookupQuery = lookupQuery.eq("id", id);
    } else {
      lookupQuery = lookupQuery.eq("email", email);
    }
    const { data: existingApp } = await lookupQuery.maybeSingle();

    let updateQuery = supabase
      .from("applicants")
      .update(forCourseFaculty ? { course_review_status: status } : { status });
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
      !forCourseFaculty &&
      status === "Verified & Approved" &&
      existingApp &&
      existingApp.status !== "Verified & Approved"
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
