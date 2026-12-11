import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const cookie = "jdjs_applicant_schedule";
const duration = 8 * 60 * 60;
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/portal/class-schedule",
} as const;

function signature(payload: string) {
  const secret = process.env.SUPABASE_SECRET_APIKEY;
  if (!secret) throw new Error("Applicant schedule authentication is not configured.");
  return createHmac("sha256", secret).update("jdjs:applicant-schedule:v1:").update(payload).digest();
}

function version(hash: string) {
  return createHash("sha256").update(hash).digest("base64url");
}

export function setApplicantScheduleSession(response: NextResponse, id: string, hash: string) {
  const expires = Math.floor(Date.now() / 1000) + duration;
  const body = Buffer.from(JSON.stringify({ id, expires, version: version(hash) })).toString("base64url");
  response.cookies.set(cookie, `${body}.${signature(body).toString("base64url")}`, { ...options, maxAge: duration });
}

export function clearApplicantScheduleSession(response: NextResponse) {
  response.cookies.set(cookie, "", { ...options, maxAge: 0 });
}

export async function getApplicantScheduleIdentity() {
  const token = (await cookies()).get(cookie)?.value;
  if (!token || token.length > 2048) return null;
  const [body, signed, extra] = token.split(".");
  if (!body || !signed || extra !== undefined) return null;
  const expected = signature(body);
  const actual = Buffer.from(signed, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const session = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { id: string; expires: number; version: string };
  if (session.expires <= Math.floor(Date.now() / 1000)) return null;

  const { data, error } = await getSupabaseAdmin().from("applicants")
    .select("id,password_hash,is_active,activated,status").eq("id", session.id).maybeSingle();
  if (error) throw error;
  if (!data?.is_active || !data.activated || version(data.password_hash) !== session.version) return null;
  return { id: data.id, disqualified: data.status === "Disqualified" };
}
