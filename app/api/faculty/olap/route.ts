import { NextResponse } from "next/server";
import { isConnectedSite } from "@/lib/connected-site-admins";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { isOperationDate } from "@/lib/operations-data";
import { loadOperationSources } from "@/lib/operations-sources";
import {
  pivotDimensions, pivotMeasures, pivotOperations,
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
    if ((system !== "all" && !isConnectedSite(system)) || !Object.hasOwn(pivotDimensions, rows) ||
      (columns !== "none" && !Object.hasOwn(pivotDimensions, columns)) || columns === rows ||
      !Object.hasOwn(pivotMeasures, measure) || (from && !isOperationDate(from)) ||
      (to && !isOperationDate(to)) || (from && to && from > to)) {
      return fail("Check the pivot dimensions and date range, then try again.", 400);
    }

    const sources = await loadOperationSources(request.signal);
    const result = pivotOperations(
      sources.flatMap(({ records }) => records),
      { system, rows, columns, measure, from, to } as PivotQuery,
      sources.map(({ source }) => source),
    );
    return NextResponse.json(result, { headers });
  } catch {
    return fail("OLAP Explorer could not load results. Try running the pivot again.", 503);
  }
}
