import { NextResponse } from "next/server";
import { isConnectedSite } from "@/lib/connected-site-admins";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { isOperationDate, type WarehouseFeed } from "@/lib/operations-data";
import { loadOperationSources } from "@/lib/operations-sources";

const headers = { "Cache-Control": "private, no-store" };
const pageSize = 15;

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to view Data Warehouse.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("Data Warehouse requires an active Super Administrator account with a personal password.", 403);
    }

    const params = new URL(request.url).searchParams;
    const system = params.get("system") ?? "all";
    const page = Number(params.get("page") ?? "1");
    const search = (params.get("q") ?? "").trim().toLowerCase();
    if ((system !== "all" && !isConnectedSite(system)) || !Number.isSafeInteger(page) ||
      page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / pageSize) || search.length > 100) {
      return fail("Check the system, page, and search filters.", 400);
    }

    const sources = await loadOperationSources(request.signal);
    const catalog = sources.map(({ source, records }) => {
      let firstDate: string | null = null;
      let lastDate: string | null = null;
      for (const { date } of records) {
        if (!date || !isOperationDate(date)) continue;
        if (!firstDate || date < firstDate) firstDate = date;
        if (!lastDate || date > lastDate) lastDate = date;
      }
      return { ...source, count: source.status === "connected" ? records.length : null, firstDate, lastDate };
    });
    const matches = sources.flatMap(({ source, records }) => system === "all" || source.system === system ? records : [])
      .filter((row) => !search || [row.title, row.group, row.category, row.status]
        .some((value) => value?.toLowerCase().includes(search)))
      .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") ||
        a.system.localeCompare(b.system) || a.id.localeCompare(b.id));
    const offset = (page - 1) * pageSize;
    return NextResponse.json({
      sources: catalog,
      records: matches.slice(offset, offset + pageSize),
      matches: matches.length,
      pageSize,
    } satisfies WarehouseFeed, { headers });
  } catch {
    return fail("Warehouse records could not be loaded. Try refreshing.", 503);
  }
}
