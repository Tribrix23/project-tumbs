import { NextResponse } from "next/server";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { isOperationDate, type EtlCheck, type OperationRecord } from "@/lib/operations-data";
import { loadOperationSources } from "@/lib/operations-sources";

const headers = { "Cache-Control": "private, no-store" };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

function checkQuality(records: OperationRecord[]) {
  const ids = new Set<string>();
  const quality = { affected: 0, invalidDates: 0, missingTitles: 0, duplicateIds: 0 };
  for (const { id, title, date } of records) {
    const invalidDate = !date || !isOperationDate(date);
    const missingTitle = !title?.trim();
    const duplicateId = ids.has(id);
    ids.add(id);
    if (invalidDate) quality.invalidDates++;
    if (missingTitle) quality.missingTitles++;
    if (duplicateId) quality.duplicateIds++;
    if (invalidDate || missingTitle || duplicateId) quality.affected++;
  }
  return quality;
}

export async function GET(request: Request) {
  try {
    const session = await getFacultySession();
    if (!session) return fail("Sign in again to use ETL Monitoring.", 401);
    if (!isSuperAdministrator(session.role) || session.must_change_password) {
      return fail("ETL Monitoring requires an active Super Administrator account with a personal password.", 403);
    }

    const started = performance.now();
    const reads = await loadOperationSources(request.signal);
    const sources = reads.map(({ source, records, durationMs, failure }) => ({
      ...source,
      durationMs,
      failure,
      records: source.status === "connected" ? records.length : null,
      quality: source.status === "connected" ? checkQuality(records) : null,
    }));
    return NextResponse.json({
      checkedAt: new Date().toISOString(),
      durationMs: Math.round(performance.now() - started),
      sources,
    } satisfies EtlCheck, { headers });
  } catch {
    return fail("The ETL check could not be completed. Try running it again.", 503);
  }
}
