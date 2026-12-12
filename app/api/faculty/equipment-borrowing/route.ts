import { NextResponse } from "next/server";
import { equipmentPageSize, getEquipmentDatabase, readEquipmentAnalytics, readEquipmentBorrowing } from "@/lib/equipment-borrowing-data";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";

const headers = { "Cache-Control": "private, no-store" };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to view equipment borrowing.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("Equipment borrowing requires an active Super Administrator account with a personal password.", 403);
    }

    const params = new URL(request.url).searchParams;
    const view = params.get("view") ?? "requests";
    const search = (params.get("q") ?? "").trim();
    const page = Number(params.get("page") ?? "1");
    const period = params.get("period") ?? "all";
    if ((view !== "requests" && view !== "inventory" && view !== "analytics") ||
      (view === "analytics" && period !== "all" && period !== "30" && period !== "90") || search.length > 100 ||
      !Number.isSafeInteger(page) || page < 1 || page > Math.floor(2_147_483_647 / equipmentPageSize)) {
      return fail("Check the selected view, search, and page number and try again.", 400);
    }

    const database = getEquipmentDatabase();
    if (!database) return fail("The equipment database connection is not configured on this server.", 503);

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
    if (view === "analytics") {
      const since = period === "all" ? null : new Date(Date.now() - Number(period) * 86_400_000).toISOString();
      return NextResponse.json(await readEquipmentAnalytics(database, since, signal), { headers });
    }

    const feed = await readEquipmentBorrowing(database, view, search, page, signal);
    return NextResponse.json(feed, { headers });
  } catch {
    return fail("Equipment borrowing records could not be loaded. Try refreshing in a moment.", 503);
  }
}
