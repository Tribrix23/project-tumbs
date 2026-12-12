import { NextResponse } from "next/server";
import { loadAuditActivity } from "@/lib/audit-activity-data";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";

const headers = { "Cache-Control": "private, no-store" };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to view Audit Logs.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("Audit Logs requires an active Super Administrator account with a personal password.", 403);
    }
    return NextResponse.json(await loadAuditActivity(request.signal), { headers });
  } catch {
    return fail("Activity history could not be loaded. Try refreshing.", 503);
  }
}
