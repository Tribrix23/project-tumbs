import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { computeAutoReleaseDateFromMonths } from "@/lib/admission-test";

const DEFAULT_SETTINGS_ID = "default";
const COURSE_FACULTY_SETTINGS_ID = "course_faculty";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const forCourseFaculty =
      url.searchParams.get("forCourseFaculty") === "true";
    const facultyEmail = (url.searchParams.get("facultyEmail") ?? "")
      .trim()
      .toLowerCase();

    const supabase = getSupabaseAdmin();
    const { data: defaultRow, error: defaultErr } = await supabase
      .from("exam_settings")
      .select("exam_months, exam_sessions, app_dates, updated_at")
      .eq("id", DEFAULT_SETTINGS_ID)
      .maybeSingle();

    if (defaultErr) {
      return NextResponse.json({ error: defaultErr.message }, { status: 500 });
    }

    if (!forCourseFaculty) {
      const existingAppDates =
        (defaultRow?.app_dates as Record<string, string> | null) ?? null;
      const computedDeadline = computeAutoReleaseDateFromMonths(
        defaultRow?.exam_months as Array<{
          label?: string;
          year?: number;
          availableDays?: number[];
        }> | null
      );
      let resolvedAppDates = existingAppDates;
      if (computedDeadline && !existingAppDates?.courseFacultyDeadline) {
        resolvedAppDates = {
          ...(existingAppDates ?? {}),
          courseFacultyDeadline: computedDeadline,
        };
        await supabase
          .from("exam_settings")
          .upsert(
            {
              id: DEFAULT_SETTINGS_ID,
              for_course_faculty: false,
              app_dates: resolvedAppDates,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "id" }
          );
      }
      const { data: courseRows } = await supabase
        .from("exam_settings")
        .select("faculty_email, exam_months, exam_sessions, app_dates, updated_at")
        .eq("for_course_faculty", true)
        .not("faculty_email", "is", null);

      const courseSchedules = (courseRows ?? [])
        .filter(
          (r) =>
            Array.isArray(r.exam_months) &&
            r.exam_months.some(
              (m: { availableDays?: number[] }) =>
                Array.isArray(m.availableDays) && m.availableDays.length > 0
            )
        )
        .map((r) => ({
          facultyEmail: r.faculty_email ?? null,
          examMonths: r.exam_months ?? [],
          sessions: r.exam_sessions ?? null,
          appDates: r.app_dates ?? null,
          updatedAt: r.updated_at ?? null,
        }));

      return NextResponse.json(
        {
          examMonths: defaultRow?.exam_months ?? null,
          sessions: defaultRow?.exam_sessions ?? null,
          appDates: resolvedAppDates,
          courseSchedules,
          updatedAt: defaultRow?.updated_at ?? null,
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const courseTargetId = facultyEmail
      ? `${COURSE_FACULTY_SETTINGS_ID}:${facultyEmail}`
      : COURSE_FACULTY_SETTINGS_ID;

    let courseQuery = supabase
      .from("exam_settings")
      .select("exam_months, exam_sessions, app_dates, updated_at")
      .eq("id", courseTargetId)
      .eq("for_course_faculty", true);

    if (facultyEmail) {
      courseQuery = courseQuery.eq("faculty_email", facultyEmail);
    }

    const { data: courseRow, error: courseErr } = await courseQuery.maybeSingle();

    if (courseErr) {
      return NextResponse.json({ error: courseErr.message }, { status: 500 });
    }

    const defaultAppDates =
      (defaultRow?.app_dates as Record<string, string> | null) ?? null;
    const computedDefaultDeadline = computeAutoReleaseDateFromMonths(
      defaultRow?.exam_months as Array<{
        label?: string;
        year?: number;
        availableDays?: number[];
      }> | null
    );
    const resolvedCourseFacultyDeadline =
      defaultAppDates?.courseFacultyDeadline ?? computedDefaultDeadline;
    if (resolvedCourseFacultyDeadline && !defaultAppDates?.courseFacultyDeadline) {
      await supabase
        .from("exam_settings")
        .upsert(
          {
            id: DEFAULT_SETTINGS_ID,
            for_course_faculty: false,
            app_dates: {
              ...(defaultAppDates ?? {}),
              courseFacultyDeadline: resolvedCourseFacultyDeadline,
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        );
    }
    const courseAppDates =
      (courseRow?.app_dates as Record<string, string> | null) ?? null;
    const mergedAppDates =
      courseAppDates || resolvedCourseFacultyDeadline
        ? {
            ...(courseAppDates ?? {}),
            ...(resolvedCourseFacultyDeadline
              ? { courseFacultyDeadline: resolvedCourseFacultyDeadline }
              : {}),
          }
        : null;

    return NextResponse.json(
      {
        examMonths: courseRow?.exam_months ?? null,
        sessions: courseRow?.exam_sessions ?? null,
        appDates: mergedAppDates,
        updatedAt: courseRow?.updated_at ?? null,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load exam settings.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      examMonths?: unknown;
      sessions?: unknown;
      appDates?: unknown;
      forCourseFaculty?: boolean;
      facultyEmail?: string;
    };

    const forCourseFaculty = Boolean(body.forCourseFaculty);
    const facultyEmail = (body.facultyEmail ?? "").trim().toLowerCase() || null;
    const targetId = forCourseFaculty
      ? facultyEmail
        ? `${COURSE_FACULTY_SETTINGS_ID}:${facultyEmail}`
        : COURSE_FACULTY_SETTINGS_ID
      : DEFAULT_SETTINGS_ID;

    const supabase = getSupabaseAdmin();
    const { data: existing } = await supabase
      .from("exam_settings")
      .select("exam_months, exam_sessions, app_dates")
      .eq("id", targetId)
      .maybeSingle();

    const payload = {
      id: targetId,
      for_course_faculty: forCourseFaculty,
      faculty_email: facultyEmail,
      exam_months: body.examMonths ?? existing?.exam_months ?? null,
      exam_sessions: body.sessions ?? existing?.exam_sessions ?? null,
      app_dates: body.appDates ?? existing?.app_dates ?? null,
      updated_at: new Date().toISOString(),
    };

    // Recalculate autoReleaseResultsAt (last exam date + 30 days) on all active admission_tests
    // Only when the main Admission Faculty updates the default exam schedule.
    const nextAutoReleaseAt = !forCourseFaculty
      ? computeAutoReleaseDateFromMonths(
          payload.exam_months as Array<{
            label?: string;
            year?: number;
            availableDays?: number[];
          }> | null
        )
      : undefined;

    if (!forCourseFaculty && nextAutoReleaseAt) {
      const currentAppDates =
        (payload.app_dates as Record<string, string> | null) ?? {};
      if (!currentAppDates.courseFacultyDeadline) {
        payload.app_dates = {
          ...currentAppDates,
          courseFacultyDeadline: nextAutoReleaseAt,
        };
      }
    }

    const { error } = await supabase
      .from("exam_settings")
      .upsert(payload, { onConflict: "id" });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (nextAutoReleaseAt) {
      const { data: activeTests } = await supabase
        .from("admission_tests")
        .select("id, config")
        .eq("is_active", true);
      if (activeTests && activeTests.length > 0) {
        const nowIso = new Date().toISOString();
        for (const t of activeTests) {
          const cfg = (t.config ?? {}) as Record<string, unknown>;
          await supabase
            .from("admission_tests")
            .update({
              config: {
                ...cfg,
                autoReleaseResultsAt: nextAutoReleaseAt,
              },
              updated_at: nowIso,
            })
            .eq("id", t.id);
        }
      }
    }

    return NextResponse.json({ ok: true, autoReleaseResultsAt: nextAutoReleaseAt ?? null });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save exam settings.",
      },
      { status: 500 }
    );
  }
}
