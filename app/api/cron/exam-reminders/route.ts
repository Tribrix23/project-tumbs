import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendCourseExamReminderEmail } from "@/lib/mailer";
import { COURSE_GPA_REQUIREMENTS } from "@/lib/admission-test";

function getManilaTodayPlusDays(days: number): {
  year: number;
  monthIndex: number;
  day: number;
  label: string;
} {
  const manilaNowStr = new Date().toLocaleString("en-US", {
    timeZone: "Asia/Manila",
  });
  const d = new Date(manilaNowStr);
  d.setDate(d.getDate() + days);
  return {
    year: d.getFullYear(),
    monthIndex: d.getMonth(),
    day: d.getDate(),
    label: d.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    }),
  };
}

export async function GET(req: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (cronSecret) {
      const authHeader = req.headers.get("authorization") ?? "";
      if (authHeader !== `Bearer ${cronSecret}`) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    // Target exam date = 2 days from today in Philippine Time (e.g., Dec 9 sends for Dec 11)
    const target = getManilaTodayPlusDays(2);
    const supabase = getSupabaseAdmin();

    const { data: settingsRows, error: settingsErr } = await supabase
      .from("exam_settings")
      .select("faculty_email, exam_months, exam_sessions")
      .eq("for_course_faculty", true)
      .not("faculty_email", "is", null);

    if (settingsErr) {
      return NextResponse.json({ error: settingsErr.message }, { status: 500 });
    }

    let sentCount = 0;
    const coursesNotified: string[] = [];

    for (const row of settingsRows ?? []) {
      const facultyEmail = String(row.faculty_email ?? "")
        .trim()
        .toLowerCase();
      if (!facultyEmail) continue;

      const examMonths = Array.isArray(row.exam_months)
        ? (row.exam_months as Array<{
            year?: number;
            monthIndex?: number;
            availableDays?: number[];
            dateSessions?: Record<
              number,
              {
                morningEnabled?: boolean;
                morningTime?: string;
                afternoonEnabled?: boolean;
                afternoonTime?: string;
              }
            >;
          }>)
        : [];

      const matchedMonth = examMonths.find(
        (m) =>
          m.year === target.year &&
          m.monthIndex === target.monthIndex &&
          Array.isArray(m.availableDays) &&
          m.availableDays.includes(target.day)
      );

      if (!matchedMonth) continue;

      const defaultSessions = (row.exam_sessions ?? {}) as {
        morningEnabled?: boolean;
        morningTime?: string;
        afternoonEnabled?: boolean;
        afternoonTime?: string;
      };
      const daySess =
        matchedMonth.dateSessions?.[target.day] ?? defaultSessions;
      const slots: string[] = [];
      if (daySess.morningEnabled !== false) {
        slots.push(
          `${daySess.morningTime || "8:00 AM - 11:00 AM"} (Morning Session)`
        );
      }
      if (daySess.afternoonEnabled !== false) {
        slots.push(
          `${daySess.afternoonTime || "1:00 PM - 4:00 PM"} (Afternoon Session)`
        );
      }
      const examTimeLabel = slots.join(" • ");

      const courseCode = facultyEmail.split(".")[0];
      const matchedCourse = COURSE_GPA_REQUIREMENTS.find(
        (c) => c.id.replace("CRS-", "").toLowerCase() === courseCode
      );
      if (!matchedCourse) continue;

      const { data: applicants } = await supabase
        .from("applicants")
        .select("id, email, first_name, last_name")
        .ilike("chosen_course", matchedCourse.name)
        .eq("course_review_status", "Verified & Approved")
        .not("course_identity_submitted_at", "is", null);

      for (const app of applicants ?? []) {
        if (!app.email) continue;
        const res = await sendCourseExamReminderEmail({
          toEmail: app.email,
          applicantName: `${app.first_name ?? ""} ${app.last_name ?? ""}`.trim(),
          courseName: matchedCourse.name,
          examDateLabel: target.label,
          examTimeLabel,
        });
        if (res.sent) sentCount += 1;
      }

      coursesNotified.push(matchedCourse.name);
    }

    return NextResponse.json({
      ok: true,
      targetExamDate: target.label,
      coursesNotified,
      sentCount,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to run exam reminders cron.",
      },
      { status: 500 }
    );
  }
}
