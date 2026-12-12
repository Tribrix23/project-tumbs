import { NextResponse } from "next/server";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { repairStatuses } from "@/lib/maintenance-repairs";
import { getRepairDatabase, readRepairAnalytics, readRepairRegister, repairPageSize } from "@/lib/maintenance-repairs-data";

const headers = { "Cache-Control": "private, no-store" };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to view repair reports.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("Repair reports require an active Super Administrator account with a personal password.", 403);
    }

    const params = new URL(request.url).searchParams;
    const search = (params.get("q") ?? "").trim();
    const status = params.get("status") ?? "all";
    const page = Number(params.get("page") ?? "1");
    const view = params.get("view") ?? "register";
    const period = params.get("period") ?? "all";
    if (view !== "register" && view !== "analytics") return fail("Choose a valid report view.", 400);
    if (view === "analytics" && period !== "all" && period !== "30" && period !== "90") {
      return fail("Choose a valid reporting period.", 400);
    }
    if (view === "register" && (!["all", "archived", ...repairStatuses].includes(status) || search.length > 100 ||
      !Number.isSafeInteger(page) || page < 1 || page > Math.floor(2_147_483_647 / repairPageSize))) {
      return fail("Check the search, status, and page number and try again.", 400);
    }

    const database = getRepairDatabase();
    if (!database) return fail("The repair database connection is not configured on this server.", 503);

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]);
    if (view === "analytics") {
      const since = period === "all" ? null : new Date(Date.now() - Number(period) * 86_400_000).toISOString();
      return NextResponse.json(await readRepairAnalytics(database, since, signal), { headers });
    }
    return NextResponse.json(await readRepairRegister(database, { search, status, page }, signal), { headers });
  } catch {
    return fail("Repair reports could not be loaded. Try refreshing in a moment.", 503);
  }
}
