import { NextResponse } from "next/server";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { evaluatePassword } from "@/lib/password-rules";
import { isConnectedSite, type AccountDirectory, type AccountListEntry } from "@/lib/connected-site-admins";

const noStore = { "Cache-Control": "no-store" };
const pageSize = 25;
const directoryQueries = {
  faculty: {
    table: "faculty_users",
    columns: "id,full_name,email,role,is_active,must_change_password",
    search: ["full_name", "email"],
  },
  applicants: {
    table: "applicants",
    columns: "id,first_name,middle_name,last_name,email,program,is_active,activated",
    search: ["first_name", "last_name", "email", "program"],
  },
  sites: {
    table: "connected_site_admins",
    columns: "id,display_name,email,site_key,is_active",
    search: ["display_name", "email"],
  },
} as const;

type AccountRow = {
  id: string;
  email: string;
  is_active?: boolean | null;
  activated?: boolean | null;
  must_change_password?: boolean | null;
  full_name?: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  program?: string | null;
  role?: string | null;
  site_key?: string | null;
};

function fail(error: string, status: number, code?: string) {
  return NextResponse.json({ error, code }, { status, headers: noStore });
}

async function access() {
  const user = await getFacultySession();
  if (!user) return fail("Sign in again as a Super Administrator.", 401);
  if (!isSuperAdministrator(user.role) || user.must_change_password) {
    return fail("User Management requires a Super Administrator account with a personal password.", 403);
  }
  return user;
}

function serviceFailure(error: unknown, directory: AccountDirectory) {
  const code = (error as { code?: string } | null)?.code;
  if (directory === "sites" && ["42P01", "PGRST205", "42883", "PGRST202"].includes(code ?? "")) {
    return fail("Run the Connected Site Administrators SQL (031) in Supabase, then retry.", 503, "SITE_ADMIN_SETUP_REQUIRED");
  }
  if (code === "23505") return fail("This account already has an assignment for that site.", 409);
  return fail("User Management could not complete the request. Please try again.", 500);
}

function listEntry(row: AccountRow, directory: AccountDirectory): AccountListEntry {
  const applicantName = [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(" ");
  return {
    id: row.id,
    name: (directory === "faculty" ? row.full_name : directory === "sites" ? row.display_name : applicantName) || row.email,
    email: row.email,
    role: (directory === "faculty" ? row.role : directory === "sites" ? row.site_key : row.program) || "—",
    status: row.is_active === false ? "Inactive"
      : directory === "applicants" && row.activated === false ? "Pending confirmation"
      : directory === "faculty" && row.must_change_password ? "Password change required" : "Active",
  };
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const requested = params.get("directory") ?? "faculty";
  if (!Object.hasOwn(directoryQueries, requested)) return fail("Choose an account directory.", 400);
  const directory = requested as AccountDirectory;

  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;

    const page = Number(params.get("page") ?? "1");
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000) return fail("Choose a valid page.", 400);
    const { table, columns, search } = directoryQueries[directory];
    const query = getSupabaseAdmin().from(table).select(columns, { count: "exact" });
    const term = params.get("q")?.trim().slice(0, 100);
    if (term) {
      const pattern = `%${term.replace(/[\\%_]/g, "\\$&")}%`.replace(/["\\]/g, "\\$&");
      query.or(search.map((column) => `${column}.ilike."${pattern}"`).join(","));
    }
    const site = params.get("site");
    if (directory === "sites" && site !== null) {
      if (!isConnectedSite(site)) return fail("Choose a connected site.", 400);
      query.eq("site_key", site);
    }
    const start = (page - 1) * pageSize;
    const { data, count, error } = await query.order("email").order("id").range(start, start + pageSize - 1)
      .overrideTypes<AccountRow[], { merge: false }>();
    if (error) throw error;
    const records = (data ?? []).map((row) => listEntry(row, directory));
    return NextResponse.json({ records, total: count ?? 0, pageSize }, { headers: noStore });
  } catch (error) {
    return serviceFailure(error, directory);
  }
}

export async function POST(req: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    const body = await req.json().catch(() => null);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const site = body?.site;
    const mode = body?.mode;
    const password = typeof body?.password === "string" ? body.password : "";
    if (!name || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !isConnectedSite(site) || (mode !== "create" && mode !== "assign")) {
      return fail("Enter the administrator’s name, valid email, and site.", 400);
    }
    if (mode === "create" && (password.length < 12 || new TextEncoder().encode(password).length > 72 || !evaluatePassword(password).isValid)) {
      return fail("Use a password of at least 12 characters with uppercase, lowercase, a number, and a symbol, up to 72 bytes.", 400);
    }

    const supabase = getSupabaseAdmin();
    const { error: setupError } = await supabase.from("connected_site_admins").select("id").limit(1);
    if (setupError) throw setupError;
    const { data: existing, error: lookupError } = await supabase.rpc("find_connected_site_identity", { account_email: email });
    if (lookupError) throw lookupError;

    let authUserId: string;
    if (mode === "assign") {
      if (typeof existing !== "string") return fail("That email has no confirmed account in this Supabase project.", 404);
      authUserId = existing;
    } else {
      if (existing) return fail("An account already uses this email. Choose Assign existing account to grant access.", 409);
      const { data, error } = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
      if (error?.code === "email_exists" || error?.code === "user_already_exists") {
        return fail("An account already uses this email. Confirm the account, then choose Assign existing account.", 409);
      }
      if (error || !data.user) return fail("The Supabase sign-in account could not be created. Check the email and password and try again.", 400);
      authUserId = data.user.id;
    }

    const { error } = await supabase.from("connected_site_admins").insert({
      auth_user_id: authUserId, display_name: name, email, site_key: site, created_by: allowed.id,
    });
    if (error) {
      if (mode === "create" && error.code !== "23505") {
        return fail("Sign-in account created. Use Assign existing account to finish granting site access.", 503);
      }
      throw error;
    }
    return NextResponse.json({ success: true }, { status: 201, headers: noStore });
  } catch (error) {
    return serviceFailure(error, "sites");
  }
}

export async function PATCH(req: Request) {
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    const body = await req.json().catch(() => null);
    if (typeof body?.id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.id) ||
        typeof body.isActive !== "boolean") return fail("Choose an assignment and access status.", 400);
    const { data, error } = await getSupabaseAdmin().from("connected_site_admins")
      .update({ is_active: body.isActive }).eq("id", body.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return fail("That site assignment no longer exists.", 404);
    return NextResponse.json({ success: true }, { headers: noStore });
  } catch (error) {
    return serviceFailure(error, "sites");
  }
}
