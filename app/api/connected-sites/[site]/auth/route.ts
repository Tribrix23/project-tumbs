import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { isConnectedSite, type ConnectedSite } from "@/lib/connected-site-admins";
import { createSupabaseAdmin, getSupabaseAdmin } from "@/lib/supabase-admin";

const privateResponse = { "Cache-Control": "private, no-store", Vary: "Authorization" };
type RouteContext = { params: Promise<{ site: string }> };

function failure(status: number, error: string, code: string) {
  const headers = code === "TOKEN_REQUIRED" || code === "INVALID_TOKEN"
    ? { ...privateResponse, "WWW-Authenticate": 'Bearer realm="connected-sites"' }
    : privateResponse;
  return NextResponse.json({ error, code }, { status, headers });
}

async function checkSiteAdmin(user: User, site: ConnectedSite) {
  if (user.is_anonymous || !user.email_confirmed_at) {
    return failure(403, "A confirmed account with site admin access is required.", "SITE_ACCESS_DENIED");
  }

  const { data: assignment, error } = await getSupabaseAdmin()
    .from("connected_site_admins")
    .select("display_name")
    .eq("auth_user_id", user.id)
    .eq("site_key", site)
    .eq("is_active", true)
    .maybeSingle();
  if (error) return failure(503, "Site access could not be checked.", "SITE_ACCESS_UNAVAILABLE");
  if (!assignment) return failure(403, "This account has no active admin access for this site.", "SITE_ACCESS_DENIED");

  return { id: user.id, displayName: assignment.display_name, role: "admin", site };
}

export async function GET(request: Request, { params }: RouteContext) {
  const { site } = await params;
  if (!isConnectedSite(site)) {
    return failure(404, "Connected site not found.", "UNKNOWN_SITE");
  }

  const authorization = request.headers.get("authorization");
  const token = authorization && authorization.length <= 8192
    ? /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authorization)?.[1]
    : undefined;
  if (!token) {
    return failure(401, "A Supabase access token is required.", "TOKEN_REQUIRED");
  }

  try {
    const { data, error } = await getSupabaseAdmin().auth.getUser(token);
    if (error) {
      if (!error.status || error.status >= 500 || error.status === 429) {
        return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE");
      }
      return failure(401, "The access token is invalid or has expired.", "INVALID_TOKEN");
    }
    if (!data.user) return failure(401, "Sign in again to continue.", "INVALID_TOKEN");

    const admin = await checkSiteAdmin(data.user, site);
    if (admin instanceof NextResponse) return admin;
    return NextResponse.json({ admin }, { headers: privateResponse });
  } catch {
    return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE");
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { site } = await params;
  if (site !== "clubs" && site !== "equipment") {
    return failure(404, "Connected site sign-in not found.", "UNKNOWN_SITE");
  }

  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || email.length > 254 || !password || password.length > 1024) {
    return failure(400, "Enter the administrator email and password.", "INVALID_SIGN_IN_REQUEST");
  }

  try {
    // Password sign-in sets a session on the client, so use a fresh instance for this request.
    const { data, error } = await createSupabaseAdmin().auth.signInWithPassword({ email, password });
    if (error?.status === 429) {
      return failure(429, "Too many sign-in attempts. Try again later.", "SIGN_IN_RATE_LIMITED");
    }
    if (error && (!error.status || error.status >= 500)) {
      return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE");
    }
    if (error || !data.user || !data.session) {
      return failure(401, "Could not sign in with that email and password.", "SIGN_IN_FAILED");
    }

    const admin = await checkSiteAdmin(data.user, site);
    if (admin instanceof NextResponse) return admin;

    return NextResponse.json({
      admin,
      accessToken: data.session.access_token,
      expiresIn: data.session.expires_in,
    }, { headers: privateResponse });
  } catch {
    return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE");
  }
}
