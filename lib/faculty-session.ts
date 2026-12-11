import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const COOKIE = "jdjs_faculty_session";
const MAX_AGE = 8 * 60 * 60;
const cookieOptions = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/api/faculty",
} as const;

function sign(payload: string) {
  const key = process.env.SUPABASE_SECRET_APIKEY;
  if (!key) throw new Error("Faculty session signing is not configured.");
  return createHmac("sha256", key).update("jdjs:faculty-session:v1:").update(payload).digest();
}

function passwordVersion(hash: string) {
  return createHash("sha256").update(hash).digest("base64url");
}

export function setFacultySession(response: NextResponse, id: string, passwordHash: string) {
  const payload = Buffer.from(JSON.stringify({
    id,
    version: passwordVersion(passwordHash),
    expires: Math.floor(Date.now() / 1000) + MAX_AGE,
  })).toString("base64url");
  response.cookies.set(COOKIE, `${payload}.${sign(payload).toString("base64url")}`, {
    ...cookieOptions,
    maxAge: MAX_AGE,
  });
}

export function clearFacultySession(response: NextResponse) {
  response.cookies.set(COOKIE, "", { ...cookieOptions, maxAge: 0 });
}

export async function getFacultySession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token || token.length > 2048) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = sign(payload);
  const received = Buffer.from(signature, "base64url");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
    id: string;
    version: string;
    expires: number;
  };
  if (session.expires <= Math.floor(Date.now() / 1000)) return null;

  const { data, error } = await getSupabaseAdmin()
    .from("faculty_users")
    .select("id, email, role, is_active, must_change_password, password_hash, course_faculty, course_id")
    .eq("id", session.id)
    .maybeSingle();
  if (error) throw error;
  if (!data || !data.is_active || passwordVersion(data.password_hash) !== session.version) return null;
  return data;
}

export function isSuperAdministrator(role: string) {
  return ["super administrator", "super admin", "superadmin"].includes(role.trim().toLowerCase());
}
