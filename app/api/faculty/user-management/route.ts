import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { getSupabaseAdmin, hashPassword } from "@/lib/supabase-admin";
import { evaluatePassword } from "@/lib/password-rules";
import { CONNECTED_SITES, isConnectedSite, type AccountDirectory, type AccountListEntry } from "@/lib/connected-site-admins";
import { sendConnectedSiteAdminCreatedEmail } from "@/lib/mailer";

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
    columns: "id,display_name,email,site_key,is_active,password_hash",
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
  password_hash?: string | null;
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
  if (directory === "sites" && ["42P01", "42703", "PGRST204", "PGRST205", "42883", "PGRST202"].includes(code ?? "")) {
    return fail("Apply connected_site_accounts_without_auth.sql in Supabase, then retry.", 503, "SITE_ADMIN_SETUP_REQUIRED");
  }
  if (code === "23505") return fail("An administrator account already uses this email for that website. Set its password from the account list.", 409);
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
      : directory === "sites" && !row.password_hash ? "Password setup required"
      : directory === "applicants" && row.activated === false ? "Pending confirmation"
      : directory === "faculty" && row.must_change_password ? "Password change required" : "Active",
  };
}

function canDisableFaculty(id: string, role: string, administratorId: string) {
  return id !== administratorId && !isSuperAdministrator(role);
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
    const records = (data ?? []).map((row) => {
      const entry = listEntry(row, directory);
      if (directory === "faculty") {
        entry.canDisable = row.is_active === true && canDisableFaculty(row.id, row.role ?? "", allowed.id);
      }
      if (directory === "sites") entry.passwordRequired = !row.password_hash;
      return entry;
    });
    return NextResponse.json({ records, total: count ?? 0, pageSize }, { headers: noStore });
  } catch (error) {
    return serviceFailure(error, directory);
  }
}

async function createFaculty(body: unknown) {
  const fields = body as Record<string, unknown> | null;
  const name = typeof fields?.name === "string" ? fields.name.trim() : "";
  const email = typeof fields?.email === "string" ? fields.email.trim().toLowerCase() : "";
  const courseId = typeof fields?.courseId === "string" ? fields.courseId.trim() : "";
  const password = typeof fields?.password === "string" ? fields.password : "";
  if (!name || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !courseId || courseId.length > 150) {
    return fail("Enter the faculty name, a valid email, and a program.", 400);
  }
  if (password.length < 12 || password.length > 72 || !evaluatePassword(password).isValid) {
    return fail("Use 12 to 72 characters with uppercase, lowercase, a number, and a symbol.", 400);
  }

  const supabase = getSupabaseAdmin();
  const { data: course, error: courseError } = await supabase.from("courses")
    .select("id").eq("id", courseId).eq("is_active", true).maybeSingle();
  if (courseError) throw courseError;
  if (!course) return fail("Choose an active program from the catalog.", 400);

  const { error } = await supabase.from("faculty_users").insert({
    id: randomUUID(),
    full_name: name,
    email,
    role: "Course Faculty",
    course_faculty: true,
    course_id: course.id,
    password_hash: hashPassword(password),
    must_change_password: true,
    is_active: true,
  });
  if (error?.code === "23505") return fail("A faculty account already uses this email.", 409);
  if (error?.code === "42501") {
    return fail("The database service role needs INSERT access to faculty_users.", 503);
  }
  if (error) throw error;
  return NextResponse.json({ success: true }, { status: 201, headers: noStore });
}

async function disableFaculty(body: unknown, administratorId: string) {
  const fields = body as Record<string, unknown> | null;
  const id = fields?.id;
  if (typeof id !== "string" || !id.trim() || id.length > 150 || fields?.isActive !== false) {
    return fail("Choose a faculty account to disable.", 400);
  }

  const faculty = getSupabaseAdmin().from("faculty_users");
  const { data: account, error: lookupError } = await faculty
    .select("role,is_active").eq("id", id).maybeSingle();
  if (lookupError) throw lookupError;
  if (!account) return fail("That faculty account no longer exists.", 404);
  if (!canDisableFaculty(id, account.role, administratorId)) {
    return fail("Super Administrator accounts are protected.", 403);
  }
  if (account.is_active === false) return NextResponse.json({ success: true }, { headers: noStore });

  const { data: updated, error } = await faculty
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", id).eq("role", account.role).select("id").maybeSingle();
  if (error) throw error;
  if (!updated) return fail("That faculty account changed. Refresh the directory and try again.", 409);
  return NextResponse.json({ success: true }, { headers: noStore });
}

export async function POST(req: Request) {
  const directory = new URL(req.url).searchParams.get("directory") ?? "sites";
  if (directory !== "faculty" && directory !== "sites") return fail("Choose a writable account directory.", 400);
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (req.headers.get("origin") && req.headers.get("origin") !== new URL(req.url).origin) return fail("This request is not allowed.", 403);
    const body = await req.json().catch(() => null);
    if (directory === "faculty") return await createFaculty(body);
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const site = body?.site;
    const mode = body?.mode;
    const password = typeof body?.password === "string" ? body.password : "";
    if (!name || name.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        !isConnectedSite(site) || (mode !== "create" && mode !== "reset")) {
      return fail("Enter the administrator’s name, valid email, and site.", 400);
    }
    if (password.length < 12 || new TextEncoder().encode(password).length > 72 || !evaluatePassword(password).isValid) {
      return fail("Use a password of at least 12 characters with uppercase, lowercase, a number, and a symbol, up to 72 bytes.", 400);
    }

    const supabase = getSupabaseAdmin();
    const passwordHash = hashPassword(password);
    if (mode === "reset") {
      if (typeof body.id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.id)) return fail("Choose the site administrator account to update.", 400);
      const update = supabase.from("connected_site_admins")
        .update({ password_hash: passwordHash, display_name: name, updated_at: new Date().toISOString() })
        .eq("id", body.id).eq("site_key", site).eq("email", email);
      // Initial password setup remains possible. Existing Club passwords use the
      // approval + owner inbox-verification flow, including for Super Admin UI.
      if (site === "clubs") update.is("password_hash", null);
      const { data, error } = await update.select("id").maybeSingle();
      if (error) throw error;
      if (!data) return fail(site === "clubs" ? "Existing Club passwords require a password change request and owner email verification." : "That account changed or no longer exists. Reload the directory.", 409);
      return NextResponse.json({ success: true }, { status: 201, headers: noStore });
    }

    const { error } = await supabase.from("connected_site_admins").insert({
      id: randomUUID(), display_name: name, email, site_key: site,
      password_hash: passwordHash, created_by: allowed.id,
    });
    if (error) throw error;

    const emailResult = await sendConnectedSiteAdminCreatedEmail({
      toEmail: email,
      displayName: name,
      systemName: CONNECTED_SITES[site],
      password,
    });
    return NextResponse.json(
      { success: true, emailSent: emailResult.sent, emailError: emailResult.error },
      { status: 201, headers: noStore },
    );
  } catch (error) {
    return serviceFailure(error, directory);
  }
}

export async function PATCH(req: Request) {
  const directory = new URL(req.url).searchParams.get("directory") ?? "sites";
  if (directory !== "faculty" && directory !== "sites") return fail("Choose a writable account directory.", 400);
  try {
    const allowed = await access();
    if (allowed instanceof NextResponse) return allowed;
    if (req.headers.get("origin") && req.headers.get("origin") !== new URL(req.url).origin) return fail("This request is not allowed.", 403);
    const body = await req.json().catch(() => null);
    if (directory === "faculty") return await disableFaculty(body, allowed.id);
    if (typeof body?.id !== "string" || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(body.id) ||
        typeof body.isActive !== "boolean") return fail("Choose an assignment and access status.", 400);
    const { data, error } = await getSupabaseAdmin().from("connected_site_admins")
      .update({ is_active: body.isActive, updated_at: new Date().toISOString() }).eq("id", body.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return fail("That site assignment no longer exists.", 404);
    return NextResponse.json({ success: true }, { headers: noStore });
  } catch (error) {
    return serviceFailure(error, directory);
  }
}
