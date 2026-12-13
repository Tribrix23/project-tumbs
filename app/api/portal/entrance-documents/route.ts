import { NextResponse } from "next/server";
import { uploadFileToR2, type UploadedR2Document } from "@/lib/r2";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const headers = { "Cache-Control": "no-store" };
const isMissingTable = (error: { code?: string } | null) =>
  ["42P01", "PGRST205", "PGRST200", "PGRST202"].includes(error?.code ?? "");

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

async function resolveApplicant(supabase: ReturnType<typeof getSupabaseAdmin>, email: string, applicantId: string) {
  let query = supabase
    .from("applicants")
    .select("id,chosen_course,email")
    .eq("is_active", true);

  if (applicantId) {
    query = query.eq("id", applicantId);
  } else {
    query = query.ilike("email", email);
  }

  const { data: applicant, error: appErr } = await query.maybeSingle();
  if (appErr) throw appErr;
  if (!applicant?.id || !applicant.chosen_course) return null;

  const { data: course, error: courseErr } = await supabase
    .from("courses")
    .select("id,name")
    .eq("name", applicant.chosen_course)
    .maybeSingle();
  if (courseErr) throw courseErr;
  if (!course) return null;

  return { applicant, course };
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const email = (params.get("applicantEmail") ?? "").trim().toLowerCase();
    const applicantId = (params.get("applicantId") ?? "").trim();
    if (!email && !applicantId) {
      return NextResponse.json({ document: null }, { headers });
    }

    const supabase = getSupabaseAdmin();
    const resolved = await resolveApplicant(supabase, email, applicantId);
    if (!resolved) {
      return NextResponse.json({ document: null }, { headers });
    }

    const [{ data, error }, { data: deadlineRow, error: deadlineErr }] = await Promise.all([
      supabase
        .from("applicant_entrance_documents")
        .select("xray_doc,med_cert_doc,has_scholarship,scholarship_name,scholarship_doc,submitted_at,updated_at")
        .eq("applicant_id", resolved.applicant.id)
        .maybeSingle(),
      supabase
        .from("course_requirement_deadlines")
        .select("deadline_at")
        .eq("course_id", resolved.course.id)
        .maybeSingle(),
    ]);

    if (error) {
      if (isMissingTable(error)) {
        return NextResponse.json({ document: null, deadlineAt: null, setupRequired: true }, { headers });
      }
      throw error;
    }

    const deadlineAt = !deadlineErr && deadlineRow?.deadline_at ? deadlineRow.deadline_at : null;
    return NextResponse.json({ document: data ?? null, deadlineAt }, { headers });
  } catch {
    return NextResponse.json({ error: "Could not load entrance documents." }, { status: 500, headers });
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const applicantId = String(formData.get("applicantId") ?? "").trim();
    const applicantEmail = String(formData.get("applicantEmail") ?? "").trim().toLowerCase();
    const hasScholarship = String(formData.get("hasScholarship") ?? "false") === "true";
    const scholarshipName = String(formData.get("scholarshipName") ?? "").trim();

    if (!applicantId && !applicantEmail) {
      return NextResponse.json({ error: "Applicant identifier is required." }, { status: 400, headers });
    }
    if (hasScholarship && !scholarshipName) {
      return NextResponse.json(
        { error: "Please enter the name of your scholarship." },
        { status: 400, headers }
      );
    }
    if (scholarshipName.length > 200) {
      return NextResponse.json(
        { error: "Scholarship name must be at most 200 characters." },
        { status: 400, headers }
      );
    }

    const supabase = getSupabaseAdmin();
    const resolved = await resolveApplicant(supabase, applicantEmail, applicantId);
    if (!resolved) {
      return NextResponse.json({ error: "Applicant or course not found." }, { status: 404, headers });
    }

    const { data: deadlineRow, error: deadlineErr } = await supabase
      .from("course_requirement_deadlines")
      .select("deadline_at")
      .eq("course_id", resolved.course.id)
      .maybeSingle();

    if (!deadlineErr && deadlineRow?.deadline_at && Date.now() > new Date(deadlineRow.deadline_at).getTime()) {
      return NextResponse.json(
        { error: "The submission deadline for entrance documents has passed." },
        { status: 409, headers }
      );
    }

    // Load existing record so partial updates keep previously uploaded files
    const { data: existing, error: existingErr } = await supabase
      .from("applicant_entrance_documents")
      .select("xray_doc,med_cert_doc,scholarship_doc")
      .eq("applicant_id", resolved.applicant.id)
      .maybeSingle();

    if (existingErr) {
      if (isMissingTable(existingErr)) {
        return NextResponse.json(
          { error: "Database setup is required. Run migration 039 in Supabase SQL Editor." },
          { status: 503, headers }
        );
      }
      throw existingErr;
    }

    const xrayEntry = formData.get("xrayFile");
    const medCertEntry = formData.get("medCertFile");
    const scholarshipEntry = formData.get("scholarshipFile");

    const validateFile = (entry: FormDataEntryValue | null, label: string): File | null => {
      if (!entry || !(entry instanceof File) || entry.size === 0) return null;
      if (entry.size > MAX_FILE_BYTES) {
        throw new Error(`${label} must be 10 MB or smaller.`);
      }
      return entry;
    };

    let xrayFile: File | null = null;
    let medCertFile: File | null = null;
    let scholarshipFile: File | null = null;
    try {
      xrayFile = validateFile(xrayEntry, "X-Ray file");
      medCertFile = validateFile(medCertEntry, "Medical Certificate");
      scholarshipFile = validateFile(scholarshipEntry, "Scholarship document");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Invalid file." },
        { status: 400, headers }
      );
    }

    let xrayDoc = (existing?.xray_doc as UploadedR2Document | null) ?? null;
    let medCertDoc = (existing?.med_cert_doc as UploadedR2Document | null) ?? null;
    let scholarshipDoc = hasScholarship
      ? ((existing?.scholarship_doc as UploadedR2Document | null) ?? null)
      : null;

    if (xrayFile) {
      xrayDoc = await uploadFileToR2({
        applicantId: resolved.applicant.id,
        docKey: "entrance_xray",
        file: xrayFile,
      });
    }
    if (medCertFile) {
      medCertDoc = await uploadFileToR2({
        applicantId: resolved.applicant.id,
        docKey: "entrance_med_cert",
        file: medCertFile,
      });
    }
    if (hasScholarship && scholarshipFile) {
      scholarshipDoc = await uploadFileToR2({
        applicantId: resolved.applicant.id,
        docKey: "entrance_scholarship",
        file: scholarshipFile,
      });
    }

    if (!xrayDoc || !medCertDoc) {
      return NextResponse.json(
        { error: "Both X-Ray and Medical Certificate are required." },
        { status: 400, headers }
      );
    }

    const now = new Date().toISOString();
    const { data: saved, error: upsertErr } = await supabase
      .from("applicant_entrance_documents")
      .upsert(
        {
          applicant_id: resolved.applicant.id,
          course_id: resolved.course.id,
          xray_doc: xrayDoc,
          med_cert_doc: medCertDoc,
          has_scholarship: hasScholarship,
          scholarship_name: hasScholarship ? scholarshipName : "",
          scholarship_doc: hasScholarship ? scholarshipDoc : null,
          updated_at: now,
        },
        { onConflict: "applicant_id" }
      )
      .select("xray_doc,med_cert_doc,has_scholarship,scholarship_name,scholarship_doc,submitted_at,updated_at")
      .single();

    if (upsertErr) throw upsertErr;

    return NextResponse.json({ document: saved }, { headers });
  } catch {
    return NextResponse.json(
      { error: "Could not save entrance documents. Please try again." },
      { status: 500, headers }
    );
  }
}
