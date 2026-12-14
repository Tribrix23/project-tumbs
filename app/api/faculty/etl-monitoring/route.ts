import { after, NextResponse } from "next/server";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { checkEtlFreshness, claimEtlRun, executeEtlRun, getEtlOverview, saveEtlSchedule } from "@/lib/etl-server";

const headers = { "Cache-Control": "private, no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

async function authorize(request: Request) {
  const session = await getFacultySession();
  if (!session) return json({ error: "Sign in again to use ETL Monitoring." }, 401);
  if (!isSuperAdministrator(session.role) || session.must_change_password) {
    return json({ error: "ETL Monitoring requires an active Super Administrator account with a personal password." }, 403);
  }
  if (request.method !== "GET" && request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) {
    return json({ error: "This request must come from the dashboard." }, 403);
  }
  return null;
}

export async function GET(request: Request) {
  try {
    const rejected = await authorize(request);
    if (rejected) return rejected;
    return json(await getEtlOverview());
  } catch {
    return json({ error: "ETL history and scheduling are unavailable. Check the ETL storage configuration." }, 503);
  }
}

export async function POST(request: Request) {
  try {
    const rejected = await authorize(request);
    if (rejected) return rejected;
    const body = await request.json().catch(() => null);
    if (body?.action === "check") {
      return json(await checkEtlFreshness(request.signal));
    }
    if (body?.action !== "import") return json({ error: "Choose a source check or warehouse import." }, 400);
    const run = await claimEtlRun("manual");
    if (!run) return json({ error: "An import is already running. Follow its progress below." }, 409);
    after(() => executeEtlRun(run));
    return json({ run }, 202);
  } catch {
    return json({ error: "The ETL action could not be completed. Check storage and try again." }, 503);
  }
}

export async function PATCH(request: Request) {
  try {
    const rejected = await authorize(request);
    if (rejected) return rejected;
    const body = await request.json().catch(() => null);
    if (typeof body?.enabled !== "boolean" || !["hourly", "daily"].includes(body?.cadence)) {
      return json({ error: "Choose an hourly or daily schedule and its enabled state." }, 400);
    }
    if (body.enabled && !process.env.CRON_SECRET?.trim()) return json({ error: "Connect the scheduler before enabling automatic imports." }, 409);
    await saveEtlSchedule(body.enabled, body.cadence);
    return json(await getEtlOverview());
  } catch {
    return json({ error: "The ETL schedule could not be saved. Try again." }, 503);
  }
}
