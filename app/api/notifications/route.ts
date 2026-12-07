import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

interface NotificationRow {
  id: string;
  applicant_id: string | null;
  title: string;
  message: string;
  image_url: string | null;
  is_read: boolean;
  created_at: string;
}

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(diffMs) || diffMs < 60_000) return "Just now";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const applicantId = (searchParams.get("applicantId") ?? "").trim();

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("notifications")
      .select("id, applicant_id, title, message, image_url, is_read, created_at")
      .order("created_at", { ascending: false })
      .limit(20);

    if (applicantId) {
      query = query.or(`applicant_id.eq.${applicantId},applicant_id.is.null`);
    } else {
      query = query.is("applicant_id", null);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const items = ((data ?? []) as NotificationRow[]).map((row) => ({
      id: row.id,
      title: row.title,
      message: row.message,
      imageUrl: row.image_url ?? undefined,
      timeAgo: formatTimeAgo(row.created_at),
      unread: !row.is_read,
    }));

    return NextResponse.json(
      { notifications: items },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load notifications.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      applicantId?: string;
      markAll?: boolean;
    };
    const supabase = getSupabaseAdmin();

    if (body.markAll) {
      let query = supabase.from("notifications").update({ is_read: true });
      if (body.applicantId) {
        query = query.or(
          `applicant_id.eq.${body.applicantId},applicant_id.is.null`
        );
      } else {
        query = query.is("applicant_id", null);
      }
      const { error } = await query;
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (body.id) {
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", body.id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(
      { error: "Notification id or markAll is required." },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to update notification.",
      },
      { status: 500 }
    );
  }
}
