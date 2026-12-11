import { NextResponse } from "next/server";
import { isConnectedSite } from "@/lib/connected-site-admins";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const privateResponse = { "Cache-Control": "private, no-store", Vary: "Authorization" };

function failure(status: number, error: string, code: string) {
  const headers = status === 401
    ? { ...privateResponse, "WWW-Authenticate": 'Bearer realm="connected-sites"' }
    : privateResponse;
  return NextResponse.json({ error, code }, { status, headers });
}

export async function GET(request: Request, { params }: { params: Promise<{ site: string }> }) {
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
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);
    if (error) {
      if (!error.status || error.status >= 500 || error.status === 429) {
        return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE");
      }
      return failure(401, "The access token is invalid or has expired.", "INVALID_TOKEN");
    }
    const user = data.user;
    if (!user) return failure(401, "Sign in again to continue.", "INVALID_TOKEN");
    if (user.is_anonymous || !user.email_confirmed_at) {
      return failure(403, "A confirmed account with site admin access is required.", "SITE_ACCESS_DENIED");
    }

    const { data: assignment, error: assignmentError } = await supabase
      .from("connected_site_admins")
      .select("display_name")
      .eq("auth_user_id", user.id)
      .eq("site_key", site)
      .eq("is_active", true)
      .maybeSingle();
    if (assignmentError) return failure(503, "Site access could not be checked.", "SITE_ACCESS_UNAVAILABLE");
    if (!assignment) return failure(403, "This account has no active admin access for this site.", "SITE_ACCESS_DENIED");

    return NextResponse.json({
      admin: { id: user.id, displayName: assignment.display_name, role: "admin", site },
    }, { headers: privateResponse });
  } catch {
    return failure(503, "Authentication is temporarily unavailable.", "AUTH_UNAVAILABLE");
  }
}
