import { NextResponse } from "next/server";
import {
  getR2PublicMeta,
  uploadFileToR2,
  type UploadedR2Document,
} from "@/lib/r2";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { SHS_GWA_PATTERN } from "@/lib/shs-grades";

const gwaPattern = new RegExp(`^${SHS_GWA_PATTERN}$`);

const DOC_KEYS = [
  "form138",
  "form137",
  "psa",
  "goodMoral",
  "idPhoto",
  "shsDiploma",
] as const;

function verifiedCredentialsResponse() {
  return NextResponse.json(
    {
      code: "CREDENTIALS_VERIFIED",
      error: "Your verified credentials and documents are read-only.",
    },
    { status: 409 }
  );
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();

    const rawApplicantId = String(formData.get("applicantId") ?? "").trim();
    const applicantEmail = String(formData.get("applicantEmail") ?? "")
      .trim()
      .toLowerCase();
    const addressInfoRaw = String(formData.get("addressInfo") ?? "{}");
    const familyInfoRaw = String(formData.get("familyInfo") ?? "{}");
    const elementaryBackgroundRaw = String(
      formData.get("elementaryBackground") ?? "{}"
    );
    const shsBackgroundRaw = String(formData.get("shsBackground") ?? "{}");
    const mockFileNamesRaw = String(formData.get("mockFileNames") ?? "{}");

    if (!rawApplicantId && !applicantEmail) {
      return NextResponse.json(
        { error: "Applicant identifier is required." },
        { status: 400 }
      );
    }

    let addressInfo: Record<string, unknown> = {};
    let familyInfo: Record<string, unknown> = {};
    let elementaryBackground: Record<string, unknown> = {};
    let shsBackground: Record<string, unknown> = {};
    let mockFileNames: Record<string, string> = {};
    try {
      addressInfo = JSON.parse(addressInfoRaw) as Record<string, unknown>;
      familyInfo = JSON.parse(familyInfoRaw) as Record<string, unknown>;
      elementaryBackground = JSON.parse(
        elementaryBackgroundRaw
      ) as Record<string, unknown>;
      shsBackground = JSON.parse(shsBackgroundRaw) as Record<string, unknown>;
      mockFileNames = JSON.parse(mockFileNamesRaw) as Record<string, string>;
    } catch {
      return NextResponse.json(
        { error: "Invalid credentials JSON payload." },
        { status: 400 }
      );
    }

    const graduationYear = shsBackground?.yearGraduated;
    if (typeof graduationYear !== "string" || !/^[0-9]{4}$/.test(graduationYear)) {
      return NextResponse.json(
        { error: "Enter a four-digit graduation year." },
        { status: 400 }
      );
    }

    const gwa = shsBackground?.gwa;
    if (typeof gwa !== "string" || !gwaPattern.test(gwa)) {
      return NextResponse.json(
        { error: "Enter a numeric General Weighted Average (GWA), such as 95.5." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Resolve applicant row in public.applicants so FK constraint is satisfied
    const { data: applicantRow, error: lookupError } = await supabase
      .from("applicants")
      .select("id, email, first_name, last_name, status")
      .or(
        rawApplicantId && applicantEmail
          ? `id.eq.${rawApplicantId},email.eq.${applicantEmail}`
          : rawApplicantId
          ? `id.eq.${rawApplicantId}`
          : `email.eq.${applicantEmail}`
      )
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json(
        { error: lookupError.message },
        { status: 500 }
      );
    }

    if (!applicantRow) {
      return NextResponse.json(
        {
          error:
            "Applicant record not found in public.applicants. Please register and confirm your account first.",
        },
        { status: 404 }
      );
    }

    if (applicantRow.status === "Verified & Approved") {
      return verifiedCredentialsResponse();
    }

    // Preserve previously uploaded R2 document URLs when updating credentials
    const { data: existingCreds } = await supabase
      .from("applicant_credentials")
      .select("documents")
      .eq("applicant_id", applicantRow.id)
      .maybeSingle();

    const uploadedDocuments: Record<string, UploadedR2Document> =
      existingCreds?.documents && typeof existingCreds.documents === "object"
        ? { ...(existingCreds.documents as Record<string, UploadedR2Document>) }
        : {};

    // Upload newly attached files to Cloudflare R2 in parallel
    const uploadTasks = DOC_KEYS.map(async (key) => {
      const entry = formData.get(key);
      if (entry instanceof File && entry.size > 0) {
        const uploaded = await uploadFileToR2({
          applicantId: applicantRow.id,
          docKey: key,
          file: entry,
        });
        return [key, uploaded] as const;
      }
      if (mockFileNames[key] && !uploadedDocuments[key]) {
        const virtualDoc: UploadedR2Document = {
          key: `virtual/${applicantRow.id}/${mockFileNames[key]}`,
          url: "",
          fileName: mockFileNames[key],
          contentType: "application/octet-stream",
          size: 0,
          uploadedAt: new Date().toISOString(),
        };
        return [key, virtualDoc] as const;
      }
      return null;
    });

    const uploadResults = await Promise.all(uploadTasks);
    for (const item of uploadResults) {
      if (item) {
        uploadedDocuments[item[0]] = item[1];
      }
    }

    const r2Meta = getR2PublicMeta();
    const nowIso = new Date().toISOString();
    const credentialId = `CRED-${applicantRow.id}`;

    const metadata = {
      applicantEmail: applicantRow.email,
      applicantName:
        `${applicantRow.first_name} ${applicantRow.last_name}`.trim(),
      storageProvider: "cloudflare-r2",
      bucket: r2Meta.bucket,
      publicBaseUrl: r2Meta.publicBaseUrl,
      uploadedCount: Object.keys(uploadedDocuments).length,
      r2UploadedCount: Object.values(uploadedDocuments).filter(
        (d) => d.size > 0
      ).length,
      userAgent: req.headers.get("user-agent") ?? "unknown",
      submittedAt: nowIso,
    };

    const { data: savedCreds, error: upsertError } = await supabase
      .from("applicant_credentials")
      .upsert(
        {
          id: credentialId,
          applicant_id: applicantRow.id,
          address_info: addressInfo,
          family_info: familyInfo,
          elementary_background: elementaryBackground,
          shs_background: shsBackground,
          documents: uploadedDocuments,
          metadata,
          status: "Submitted",
          submitted_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: "applicant_id" }
      )
      .select("id, applicant_id, documents, metadata, status, submitted_at")
      .single();

    if (upsertError) {
      if (upsertError.code === "P0409") return verifiedCredentialsResponse();
      return NextResponse.json(
        { error: upsertError.message },
        { status: 500 }
      );
    }

    // Update applicant submission flags & addresses on public.applicants
    await supabase
      .from("applicants")
      .update({
        status: "For Verification",
        credentials_submitted: true,
        credentials_submitted_at: nowIso,
        current_address: addressInfo.currentAddress ?? null,
        permanent_address: addressInfo.permanentAddress ?? null,
        birth_address: addressInfo.birthAddress ?? null,
      })
      .eq("id", applicantRow.id)
      .neq("status", "Verified & Approved");

    // Record notification in Supabase (non-blocking if table isn't migrated yet)
    try {
      await supabase.from("notifications").upsert(
        {
          id: `notif-creds-${applicantRow.id}`,
          applicant_id: applicantRow.id,
          title: "Application Credentials Submitted",
          message:
            "Your family background, academic details, and admission documents have been received and are queued for Registrar verification.",
          image_url: "/JDJS_LOGO.png",
          is_read: false,
          created_at: nowIso,
        },
        { onConflict: "id" }
      );
    } catch {
      // Ignore if notifications table hasn't been created yet
    }

    return NextResponse.json({
      credentials: savedCreds,
      documents: uploadedDocuments,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error saving credentials.",
      },
      { status: 500 }
    );
  }
}
