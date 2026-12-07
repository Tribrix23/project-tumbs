import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const SETTINGS_ID = "default";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("exam_settings")
      .select("exam_months, exam_sessions, app_dates, updated_at")
      .eq("id", SETTINGS_ID)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        examMonths: data?.exam_months ?? null,
        sessions: data?.exam_sessions ?? null,
        appDates: data?.app_dates ?? null,
        updatedAt: data?.updated_at ?? null,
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
    };

    const supabase = getSupabaseAdmin();
    const { data: existing } = await supabase
      .from("exam_settings")
      .select("exam_months, exam_sessions, app_dates")
      .eq("id", SETTINGS_ID)
      .maybeSingle();

    const payload = {
      id: SETTINGS_ID,
      exam_months: body.examMonths ?? existing?.exam_months ?? null,
      exam_sessions: body.sessions ?? existing?.exam_sessions ?? null,
      app_dates: body.appDates ?? existing?.app_dates ?? null,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("exam_settings")
      .upsert(payload, { onConflict: "id" });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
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
