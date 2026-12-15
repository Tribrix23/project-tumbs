import { NextResponse } from "next/server";
import { isConnectedSite } from "@/lib/connected-site-admins";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { isOperationDate } from "@/lib/operations-data";
import { loadWarehouseSources } from "@/lib/etl-server";
import { chooseOlapFocus } from "@/lib/olap-focus";
import {
  pivotDimensions, pivotMeasures, pivotOperations, parsePivotPath, pivotMeasureAllowed,
  type PivotQuery,
} from "@/lib/operations-pivot";

const headers = { "Cache-Control": "private, no-store" };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to use OLAP Explorer.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("OLAP Explorer requires an active Super Administrator account with a personal password.", 403);
    }

    const params = new URL(request.url).searchParams;
    const system = params.get("system") ?? "all";
    const rows = params.get("rows") ?? "month";
    const columns = params.get("columns") ?? "status";
    const measure = params.get("measure") ?? "records";
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    const category = params.get("category") ?? "";
    const status = params.get("status") ?? "";
    const path = params.get("path") ?? "";
    if (!pivotMeasureAllowed(system, measure)) return fail("Choose a record-count or percentage measure for maintenance or equipment. Participant targets apply only to club events.", 400);
    if ((system !== "all" && !isConnectedSite(system)) || !Object.hasOwn(pivotDimensions, rows) ||
      (columns !== "none" && !Object.hasOwn(pivotDimensions, columns)) || columns === rows ||
      !Object.hasOwn(pivotMeasures, measure) || (from && !isOperationDate(from)) ||
      (to && !isOperationDate(to)) || (from && to && from > to) ||
      category.length > 500 || status.length > 500 || path.length > 4000 || !parsePivotPath(path)) {
      return fail("Check the pivot dimensions, filters, hierarchy, and date range, then try again.", 400);
    }

    const sources = await loadWarehouseSources(request.signal);
    if (params.get("focus") === "1") {
      return NextResponse.json(chooseOlapFocus(sources, from, to, system === "all" ? undefined : system), { headers });
    }
    const result = pivotOperations(
      sources.flatMap(({ records }) => records),
      { system, rows, columns, measure, from, to, category, status, path } as PivotQuery,
      sources.map(({ source }) => source),
    );
    return NextResponse.json(result, { headers });
  } catch {
    return fail("OLAP Explorer could not load results. Try running the pivot again.", 503);
  }
}
