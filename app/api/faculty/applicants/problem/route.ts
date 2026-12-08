import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendApplicantProblemEmail } from "@/lib/mailer";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      applicantId?: string;
      email?: string;
      firstName?: string;
      lastName?: string;
      program?: string;
      documents?: string[];
      message?: string;
    };

    const applicantId = (body.applicantId ?? "").trim();
    const email = (body.email ?? "").trim();
    const documents = Array.isArray(body.documents)
      ? body.documents.filter((d) => typeof d === "string" && d.trim())
      : [];
    const message = (body.message ?? "").trim();

    if (!email || documents.length === 0 || !message) {
      return NextResponse.json(
        {
          error:
            "Applicant email, at least one selected paper, and a problem message are required.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    if (applicantId) {
      await supabase
        .from("applicants")
        .update({ status: "Waiting to be Updated" })
        .eq("id", applicantId);

      await supabase.from("notifications").insert({
        id: `notif_prob_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        applicant_id: applicantId,
        title: "Document Issue: Action Required",
        message: `Flagged paper(s): ${documents.join(", ")}. Proctor note: ${message}`,
        is_read: false,
      });
    } else {
      await supabase
        .from("applicants")
        .update({ status: "Waiting to be Updated" })
        .eq("email", email.toLowerCase());
    }

    const mailRes = await sendApplicantProblemEmail({
      toEmail: email,
      firstName: body.firstName || "Applicant",
      lastName: body.lastName || "",
      applicantId: applicantId || "N/A",
      program: body.program || "College Admissions",
      documents,
      message,
    });

    return NextResponse.json({
      ok: true,
      emailSent: mailRes.sent,
      emailError: mailRes.error,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to send problem notification.",
      },
      { status: 500 }
    );
  }
}
