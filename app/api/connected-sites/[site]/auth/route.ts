import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { isConnectedSite, type ConnectedSite } from "@/lib/connected-site-admins";
import { getSupabaseAdmin, hashPassword, verifyPassword } from "@/lib/supabase-admin";
import { CONNECTED_SITE_TOKEN_SECONDS, connectedSitePasswordVersion, createConnectedSiteToken, readConnectedSiteToken } from "@/lib/connected-site-session";

export const runtime = "nodejs";
const privateResponse = { "Cache-Control": "private, no-store", Vary: "Authorization" };
type RouteContext = { params: Promise<{ site: string }> };
type SiteAccount = { id: string; display_name: string; password_hash: string | null; is_active: boolean; updated_at: string };
const dummyHash = hashPassword(randomUUID());
const attempts = new Map<string, { count: number; expires: number }>();
const passwordReady = (value: unknown): value is string => typeof value === "string" && /^[\da-f]{32}:[\da-f]{128}$/i.test(value);
function failure(status: number, error: string, code: string) {
  const headers = code === "TOKEN_REQUIRED" || code === "INVALID_TOKEN"
    ? { ...privateResponse, "WWW-Authenticate": 'Bearer realm="connected-sites"' } : privateResponse;
  return NextResponse.json({ error, code }, { status, headers });
}
function admin(account: SiteAccount, site: ConnectedSite) {
  return { id: account.id, displayName: account.display_name, role: "admin", site };
}
export async function GET(request: Request, { params }: RouteContext) {
  const { site } = await params;
  if (!isConnectedSite(site)) return failure(404, "Connected site not found.", "UNKNOWN_SITE");
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return failure(401, "A JDJS connected-site access token is required.", "TOKEN_REQUIRED");
  try {
    const claims = readConnectedSiteToken(token, site);
    if (!claims) return failure(401, "The access token is invalid or has expired. Sign in again.", "INVALID_TOKEN");
    const { data, error } = await getSupabaseAdmin().from("connected_site_admins")
      .select("id,display_name,password_hash,is_active,updated_at").eq("id", claims.sub).eq("site_key", site).maybeSingle();
    if (error) return failure(503, "Site access could not be checked. Confirm connected-site account setup is complete.", "SITE_ACCESS_UNAVAILABLE");
    const account = data as SiteAccount | null;
    if (!account?.is_active || !passwordReady(account.password_hash)) return failure(403, "This account has no active admin access for this site.", "SITE_ACCESS_DENIED");
    if (connectedSitePasswordVersion(account.password_hash, account.updated_at) !== claims.version) return failure(401, "This session is no longer valid. Sign in again.", "INVALID_TOKEN");
    return NextResponse.json({ admin: admin(account, site) }, { headers: privateResponse });
  } catch { return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE"); }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { site } = await params;
  if (!isConnectedSite(site)) return failure(404, "Connected site sign-in not found.", "UNKNOWN_SITE");
  if (Number(request.headers.get("content-length")) > 8192) return failure(413, "The sign-in request is too large.", "INVALID_SIGN_IN_REQUEST");
  let body;
  try { const raw = await request.text(); if (raw.length > 8192) return failure(413, "The sign-in request is too large.", "INVALID_SIGN_IN_REQUEST"); body = JSON.parse(raw); }
  catch { return failure(400, "Enter the administrator email and password.", "INVALID_SIGN_IN_REQUEST"); }
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || new TextEncoder().encode(password).length > 72) return failure(400, "Enter the administrator email and password.", "INVALID_SIGN_IN_REQUEST");
  // Bound memory and throttle guesses per source and per source/account. A shared
  // gateway limit should also be used when running several server instances.
  const now = Date.now(), ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 100) || "local";
  for (const [key, value] of attempts) if (value.expires <= now) attempts.delete(key);
  const keys = ["ip:" + ip, createHash("sha256").update(JSON.stringify([ip, site, email])).digest("hex")];
  if (attempts.size >= 5000 || keys.some((key, i) => (attempts.get(key)?.count ?? 0) >= (i === 0 ? 50 : 10))) return failure(429, "Too many sign-in attempts. Try again later.", "SIGN_IN_RATE_LIMITED");
  for (const key of keys) { const previous = attempts.get(key); attempts.set(key, { count: (previous?.count ?? 0) + 1, expires: previous?.expires ?? now + 15 * 60_000 }); }
  try {
    const { data, error } = await getSupabaseAdmin().from("connected_site_admins")
      .select("id,display_name,password_hash,is_active,updated_at").eq("email", email).eq("site_key", site).maybeSingle();
    if (error) return failure(503, "Sign-in is unavailable. Confirm connected-site account setup is complete.", "AUTH_UNAVAILABLE");
    const account = data as SiteAccount | null;
    const valid = verifyPassword(password, passwordReady(account?.password_hash) ? account.password_hash : dummyHash);
    if (!account?.is_active || !passwordReady(account.password_hash) || !valid) return failure(401, "Could not sign in with that email and password.", "SIGN_IN_FAILED");
    const accessToken = createConnectedSiteToken(account.id, site, account.password_hash, account.updated_at);
    attempts.delete(keys[1]);
    return NextResponse.json({ admin: admin(account, site), accessToken, expiresIn: CONNECTED_SITE_TOKEN_SECONDS }, { headers: privateResponse });
  } catch { return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE"); }
}
