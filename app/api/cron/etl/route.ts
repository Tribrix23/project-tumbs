import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { schedulerTick } from "@/lib/etl-server";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "ETL scheduler is not configured." }, { status: 503, headers });
  const hash = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers });
  }
  try {
    const runId = await schedulerTick();
    return NextResponse.json({ ok: true, runId, skipped: runId === null }, { headers });
  } catch {
    return NextResponse.json({ error: "The ETL scheduler could not complete its tick." }, { status: 503, headers });
  }
}
