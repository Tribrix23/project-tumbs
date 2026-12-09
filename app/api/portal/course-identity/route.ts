import { NextResponse } from "next/server";
import { uploadFileToR2 } from "@/lib/r2";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const rawApplicantId = (searchParams.get("applicantId") ?? "").trim();
    const applicantEmail = (searchParams.get("applicantEmail") ?? "")
      .trim()
      .toLowerCase();

    if (!rawApplicantId && !applicantEmail) {
      return NextResponse.json(
        { error: "Applicant identifier is required." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("applicants")
      .select(
        "id, program, previous_program, chosen_course, course_photo_url, course_signature_url, course_identity_submitted_at"
      )
      .or(
        rawApplicantId && applicantEmail
          ? `id.eq.${rawApplicantId},email.eq.${applicantEmail}`
          : rawApplicantId
          ? `id.eq.${rawApplicantId}`
          : `email.eq.${applicantEmail}`
      )
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        chosenCourse: data?.chosen_course ?? null,
        coursePhotoUrl: data?.course_photo_url ?? null,
        courseSignatureUrl: data?.course_signature_url ?? null,
        courseIdentitySubmittedAt: data?.course_identity_submitted_at ?? null,
        program: data?.program ?? null,
        previousProgram: data?.previous_program ?? null,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load course identity.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();

    const rawApplicantId = String(formData.get("applicantId") ?? "").trim();
    const applicantEmail = String(formData.get("applicantEmail") ?? "")
      .trim()
      .toLowerCase();
    const chosenCourse = String(formData.get("chosenCourse") ?? "").trim();
    const photo = formData.get("photo");
    const signature = formData.get("signature");

    if (!rawApplicantId && !applicantEmail) {
      return NextResponse.json(
        { error: "Applicant identifier is required." },
        { status: 400 }
      );
    }
    if (!chosenCourse) {
      return NextResponse.json(
        { error: "Chosen course is required." },
        { status: 400 }
      );
    }
    if (!(photo instanceof File) || photo.size === 0) {
      return NextResponse.json(
        { error: "Please upload your photo." },
        { status: 400 }
      );
    }
    if (!(signature instanceof File) || signature.size === 0) {
      return NextResponse.json(
        { error: "Please draw your signature." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: applicantRow, error: lookupError } = await supabase
      .from("applicants")
      .select("id, email, program, previous_program")
      .or(
        rawApplicantId && applicantEmail
          ? `id.eq.${rawApplicantId},email.eq.${applicantEmail}`
          : rawApplicantId
          ? `id.eq.${rawApplicantId}`
          : `email.eq.${applicantEmail}`
      )
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json({ error: lookupError.message }, { status: 500 });
    }
    if (!applicantRow?.id) {
      return NextResponse.json(
        { error: "Applicant record not found." },
        { status: 404 }
      );
    }

    const [photoUpload, signatureUpload] = await Promise.all([
      uploadFileToR2({
        applicantId: applicantRow.id,
        docKey: "coursePhoto",
        file: photo,
      }),
      uploadFileToR2({
        applicantId: applicantRow.id,
        docKey: "courseSignature",
        file: signature,
      }),
    ]);

    const currentProgram = (applicantRow.program ?? "").trim();
    const isCourseChanged =
      currentProgram.toLowerCase() !== chosenCourse.toLowerCase();
    const previousProgram = isCourseChanged
      ? applicantRow.previous_program ?? (currentProgram || null)
      : applicantRow.previous_program ?? null;

    const { error: updateError } = await supabase
      .from("applicants")
      .update({
        program: chosenCourse,
        previous_program: previousProgram,
        chosen_course: chosenCourse,
        course_photo_url: photoUpload.url,
        course_signature_url: signatureUpload.url,
        course_identity_submitted_at: new Date().toISOString(),
      })
      .eq("id", applicantRow.id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      program: chosenCourse,
      previousProgram,
      chosenCourse,
      photoUrl: photoUpload.url,
      signatureUrl: signatureUpload.url,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to save photo and signature.",
      },
      { status: 500 }
    );
  }
}
