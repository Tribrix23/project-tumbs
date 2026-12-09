import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import type { AdmissionTest } from "@/lib/admission-test";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const publishedOnly = searchParams.get("publishedOnly") === "1";
    const forCourseFacultyParam = searchParams.get("forCourseFaculty");
    const createdByParam = (searchParams.get("createdBy") ?? "")
      .trim()
      .toLowerCase();

    if (forCourseFacultyParam === "true" && !createdByParam) {
      return NextResponse.json(
        { tests: [] },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("admission_tests")
      .select(
        "id, title, subject, status, is_active, created_by, for_course_faculty, course_id, config, updated_at"
      )
      .eq("is_active", true)
      .order("updated_at", { ascending: false });

    if (publishedOnly) {
      query = query.eq("status", "published");
    }

    if (forCourseFacultyParam === "true") {
      query = query
        .eq("for_course_faculty", true)
        .ilike("created_by", createdByParam);
    } else if (forCourseFacultyParam === "false") {
      query = query.eq("for_course_faculty", false);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const tests: AdmissionTest[] = (data ?? []).map((row) => {
      const cfg = (row.config ?? {}) as Partial<AdmissionTest>;
      return {
        ...cfg,
        id: row.id,
        title: row.title ?? cfg.title ?? "Untitled Test",
        subject: row.subject ?? cfg.subject ?? "General Admissions",
        status: row.status === "published" ? "published" : "draft",
        description: cfg.description ?? "",
        timeLimitMinutes: cfg.timeLimitMinutes ?? 60,
        timeLimitSeconds: cfg.timeLimitSeconds ?? 0,
        passingPercentage: cfg.passingPercentage ?? 75,
        shuffleQuestions: cfg.shuffleQuestions ?? false,
        showScoreImmediately: cfg.showScoreImmediately ?? false,
        questions: Array.isArray(cfg.questions) ? cfg.questions : [],
        createdBy: row.created_by ?? cfg.createdBy ?? undefined,
        forCourseFaculty: Boolean(
          row.for_course_faculty ?? cfg.forCourseFaculty ?? false
        ),
        courseId: row.course_id ?? cfg.courseId ?? undefined,
        updatedAt: row.updated_at ?? cfg.updatedAt ?? new Date().toISOString(),
      };
    });

    return NextResponse.json(
      { tests },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load admission tests.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      test?: AdmissionTest;
      tests?: AdmissionTest[];
      createdBy?: string;
      forCourseFaculty?: boolean;
      courseId?: string;
    };

    const list = body.tests ?? (body.test ? [body.test] : []);
    if (list.length === 0) {
      return NextResponse.json(
        { error: "Missing admission test payload." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();
    const rows = list.map((t) => {
      const createdBy = (t.createdBy ?? body.createdBy ?? "").trim() || null;
      const forCourseFaculty = Boolean(
        t.forCourseFaculty ?? body.forCourseFaculty ?? false
      );
      const courseId = (t.courseId ?? body.courseId ?? "").trim() || null;
      return {
        id: t.id,
        title: t.title || "Untitled Test",
        subject: t.subject || "General Admissions",
        status: t.status === "published" ? "published" : "draft",
        is_active: true,
        created_by: createdBy,
        for_course_faculty: forCourseFaculty,
        course_id: courseId,
        config: {
          ...t,
          ...(createdBy ? { createdBy } : {}),
          forCourseFaculty,
          ...(courseId ? { courseId } : {}),
          updatedAt: now,
        },
        updated_at: now,
      };
    });

    const { error } = await supabase
      .from("admission_tests")
      .upsert(rows, { onConflict: "id" });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, count: rows.length });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to save admission test.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing test id." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("admission_tests")
      .delete()
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to delete admission test.",
      },
      { status: 500 }
    );
  }
}
