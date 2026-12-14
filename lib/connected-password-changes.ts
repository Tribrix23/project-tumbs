import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { connectedSitePasswordVersion, readConnectedSiteToken } from "@/lib/connected-site-session";
import { getSupabaseAdmin, hashPassword } from "@/lib/supabase-admin";
import { evaluatePassword } from "@/lib/password-rules";
import { sendConnectedPasswordChangeCode } from "@/lib/mailer";

export type PasswordChangeRow = {
  id: string; account_id: string; reason: string; identity_version: string;
  status: "pending" | "approved" | "rejected" | "expired" | "completed";
  created_at: string; expires_at: string; decided_by: string | null; decided_at: string | null;
  decision_reason: string | null; approval_nonce: string | null; completed_at: string | null;
};
type Account = { id: string; email: string; password_hash: string | null; updated_at: string; is_active: boolean; site_key: string };
type Mutation = { error?: string; request?: PasswordChangeRow; ok?: boolean; replayed?: boolean };
type Store = {
  account: (id: string) => Promise<Account | null>;
  row: (id: string, owner: string) => Promise<PasswordChangeRow | null>;
  latest: (owner: string) => Promise<PasswordChangeRow | null>;
  list: () => Promise<(PasswordChangeRow & { account?: { display_name: string; email: string } })[]>;
  mutate: (args: Record<string, unknown>) => Promise<Mutation>;
};
function defaultStore(): Store {
  const db = getSupabaseAdmin();
  const result = async <T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> => {
    const { data, error } = await query; if (error) throw new Error("Database unavailable"); return data as T;
  };
  return {
    account: (id) => result(db.from("connected_site_admins").select("id,email,password_hash,updated_at,is_active,site_key").eq("id", id).eq("site_key", "clubs").maybeSingle()),
    row: (id, owner) => result(db.from("connected_password_change_requests").select("*").eq("id", id).eq("account_id", owner).maybeSingle()),
    latest: (owner) => result(db.from("connected_password_change_requests").select("*").eq("account_id", owner).order("created_at", { ascending: false }).order("id").limit(1).maybeSingle()),
    list: () => result(db.from("connected_password_change_requests").select("*,account:connected_site_admins(display_name,email)").order("created_at", { ascending: false }).order("id").limit(50)),
    mutate: (args) => result(db.rpc("connected_password_change", args)),
  };
}
const headers = { "Cache-Control": "private, no-store", Vary: "Authorization", "X-Content-Type-Options": "nosniff" };
const uuid = (value: unknown): value is string => typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const effectiveStatus = (row: PasswordChangeRow) => ["pending", "approved"].includes(row.status) && Date.parse(row.expires_at) <= Date.now() ? "expired" : row.status;
function publicRow(row: PasswordChangeRow) {
  return { id: row.id, status: effectiveStatus(row), createdAt: row.created_at, expiresAt: row.expires_at,
    reason: row.reason, decisionReason: row.decision_reason, decidedAt: row.decided_at, completedAt: row.completed_at };
}
class RequestError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.code = code; }
}
const messages: Record<string, [number, string]> = {
  INVALID_REQUEST: [400, "Check the request fields and Idempotency-Key header."], INVALID_IDENTITY: [401, "Sign in again with a valid JDJS Club account."],
  FORBIDDEN: [403, "Only the JDJS Super Administrator can review password changes."], NOT_FOUND: [404, "Password change request not found."],
  IDEMPOTENCY_CONFLICT: [409, "That Idempotency-Key was already used with different content."], ACTIVE_REQUEST_EXISTS: [409, "An active request already exists. Check its current status."],
  REQUEST_EXPIRED: [409, "The request or approval expired. Submit a new request."], ALREADY_DECIDED: [409, "This request was already reviewed. Refresh its status."],
  APPROVAL_REQUIRED: [403, "A valid, unexpired approval for this account and request is required."], APPROVAL_CONSUMED: [409, "This approval has already been used."],
  INVALID_EMAIL_CODE: [400, "The email code is invalid or expired. Check it or request a new code."], RATE_LIMITED: [429, "Too many requests. Wait before trying again."],
  EMAIL_UNAVAILABLE: [503, "The verification email could not be sent. Wait one minute, then request another code."],
};
type Dependencies = {
  store?: () => Store; getSecret?: () => string | undefined;
  readToken?: typeof readConnectedSiteToken; getAdmin?: typeof getFacultySession;
  sendCode?: typeof sendConnectedPasswordChangeCode; hash?: typeof hashPassword;
};

export function createPasswordChangeHandlers(dependencies: Dependencies = {}) {
  const store = dependencies.store ?? defaultStore;
  const readToken = dependencies.readToken ?? readConnectedSiteToken;
  const getAdmin = dependencies.getAdmin ?? getFacultySession;
  const sign = (purpose: string, values: unknown[]) => {
    const secret = dependencies.getSecret ? dependencies.getSecret() : process.env.CONNECTED_SITE_TOKEN_SECRET || process.env.SUPABASE_SECRET_APIKEY;
    if (!secret) throw new Error("Signing unavailable");
    return createHmac("sha256", secret).update(JSON.stringify([`jdjs:club-password:${purpose}:v1`, ...values])).digest("hex");
  };
  const capability = (row: PasswordChangeRow) => sign("approval", [row.id, row.account_id, row.identity_version, row.approval_nonce, row.expires_at]);
  const requireCapability = (row: PasswordChangeRow, value: unknown) => {
    if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value) || !row.approval_nonce
      || !timingSafeEqual(Buffer.from(value, "hex"), Buffer.from(capability(row), "hex"))) throw new RequestError("APPROVAL_REQUIRED");
  };
  const key = (req: Request) => {
    const value = req.headers.get("idempotency-key");
    if (!value || !/^[A-Za-z0-9_-]{8,128}$/.test(value)) throw new RequestError("INVALID_REQUEST");
    return sha(value);
  };
  const body = async (req: Request, allowed: string[]) => {
    if (!req.headers.get("content-type")?.includes("application/json") || !req.body) throw new RequestError("INVALID_REQUEST");
    const reader = req.body.getReader(); let length = 0; const chunks: Uint8Array[] = [];
    try {
      while (true) { const { value, done } = await reader.read(); if (done) break; length += value.byteLength;
        if (length > 8192) { await reader.cancel(); throw new RequestError("INVALID_REQUEST"); } chunks.push(value); }
    } finally { reader.releaseLock(); }
    let value;
    try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new RequestError("INVALID_REQUEST"); }
    if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some((field) => !allowed.includes(field))) throw new RequestError("INVALID_REQUEST");
    return value as Record<string, unknown>;
  };
  const reason = (value: unknown) => {
    if (typeof value !== "string" || !value.trim() || value.length > 1000) throw new RequestError("INVALID_REQUEST");
    return value.trim();
  };
  const identity = async (req: Request, allowStale = false) => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
    const claims = token ? readToken(token, "clubs") : null;
    if (!claims) throw new RequestError("INVALID_IDENTITY");
    const db = store(), account = await db.account(claims.sub);
    if (!account?.is_active || !account.password_hash || account.site_key !== "clubs") throw new RequestError("INVALID_IDENTITY");
    const current = connectedSitePasswordVersion(account.password_hash, account.updated_at) === claims.version;
    if (!current && !allowStale) throw new RequestError("INVALID_IDENTITY");
    return { db, account, claims, current, args: { p_account: account.id, p_identity: claims.version,
      p_fingerprint: sha(account.password_hash), p_updated: account.updated_at } };
  };
  const admin = async (req: Request) => {
    if (req.headers.has("authorization")) throw new RequestError("FORBIDDEN");
    const origin = req.headers.get("origin");
    if (origin && origin !== new URL(req.url).origin) throw new RequestError("FORBIDDEN");
    const user = await getAdmin();
    if (!user || !isSuperAdministrator(user.role) || user.must_change_password) throw new RequestError("FORBIDDEN");
    return user;
  };
  const mutate = async (db: Store, args: Record<string, unknown>) => {
    const result = await db.mutate(args); if (result.error) throw new RequestError(result.error); return result;
  };
  const ownedRow = async (db: Store, id: string, owner: string) => {
    if (!uuid(id)) throw new RequestError("NOT_FOUND");
    const row = await db.row(id, owner); if (!row) throw new RequestError("NOT_FOUND"); return row;
  };
  const safe = <T extends unknown[]>(handler: (req: Request, ...args: T) => Promise<Response>) => async (req: Request, ...args: T) => {
    try { return await handler(req, ...args); }
    catch (error) {
      const [status, message] = error instanceof RequestError && messages[error.code] ? messages[error.code] : [503, "Password changes are temporarily unavailable. Check JDJS setup and try again."];
      return Response.json({ error: message, code: error instanceof RequestError ? error.code : "SERVICE_UNAVAILABLE" }, { status, headers });
    }
  };
  return {
    request: safe(async (req) => {
      const user = await identity(req); const fields = await body(req, ["reason"]);
      const result = await mutate(user.db, { ...user.args, p_action: "request", p_key: key(req), p_reason: reason(fields.reason) });
      if (!result.request) throw new Error("Missing request");
      return Response.json(publicRow(result.request), { status: 201, headers });
    }),
    current: safe(async (req) => {
      const user = await identity(req); const row = await user.db.latest(user.account.id);
      if (!row) return Response.json({ request: null }, { headers });
      const changed = ["pending", "approved"].includes(row.status) && row.identity_version !== user.claims.version;
      const approved = effectiveStatus(row) === "approved" && !changed;
      return Response.json({ request: { ...publicRow(row), ...(changed ? { status: "expired" } : {}), ...(approved ? { approvalCapability: capability(row) } : {}) } }, { headers });
    }),
    emailCode: safe(async (req, id: string) => {
      const user = await identity(req), fields = await body(req, ["approvalCapability"]);
      const row = await ownedRow(user.db, id, user.account.id); requireCapability(row, fields.approvalCapability);
      const code = String(randomInt(1_000_000)).padStart(6, "0");
      await mutate(user.db, { ...user.args, p_action: "code", p_request: id, p_nonce: row.approval_nonce, p_code_digest: sign("code", [id, user.account.id, code]) });
      const sent = await (dependencies.sendCode ?? sendConnectedPasswordChangeCode)({ email: user.account.email, code });
      if (!sent.sent) throw new RequestError("EMAIL_UNAVAILABLE");
      return Response.json({ sent: true }, { headers });
    }),
    complete: safe(async (req, id: string) => {
      const user = await identity(req, true), fields = await body(req, ["password", "code", "approvalCapability"]);
      const row = await ownedRow(user.db, id, user.account.id);
      // Stale tokens have exactly one exception: retrying the same completed
      // request. The RPC checks the original identity, key and full payload.
      if (!user.current && !(row.status === "completed" && row.identity_version === user.claims.version)) throw new RequestError("INVALID_IDENTITY");
      requireCapability(row, fields.approvalCapability);
      const password = fields.password, code = fields.code;
      if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password, "utf8") > 72 || !evaluatePassword(password).isValid
        || typeof code !== "string" || !/^\d{6}$/.test(code)) throw new RequestError("INVALID_REQUEST");
      const result = await mutate(user.db, { ...user.args, p_action: "complete", p_request: id, p_key: key(req), p_nonce: row.approval_nonce,
        p_code_digest: sign("code", [id, user.account.id, code]), p_new_hash: (dependencies.hash ?? hashPassword)(password),
        p_completion_digest: sign("completion", [id, password, code, fields.approvalCapability]) });
      if (!result.request) throw new Error("Missing completion");
      return Response.json({ id, status: "completed", completedAt: result.request.completed_at, requiresSignIn: true }, { headers });
    }),
    list: safe(async (req) => {
      await admin(req); const rows = await store().list();
      return Response.json({ requests: rows.map((row) => ({ ...publicRow(row), accountId: row.account_id, account: row.account, decidedBy: row.decided_by })) }, { headers });
    }),
    decide: safe(async (req) => {
      const user = await admin(req), fields = await body(req, ["id", "decision", "reason"]);
      if (!uuid(fields.id) || !["approve", "reject"].includes(String(fields.decision))) throw new RequestError("INVALID_REQUEST");
      const result = await mutate(store(), { p_action: fields.decision, p_request: fields.id, p_actor: user.id, p_reason: reason(fields.reason) });
      if (!result.request) throw new Error("Missing decision");
      return Response.json(publicRow(result.request), { headers });
    }),
  };
}

export const connectedPasswordChanges = createPasswordChangeHandlers();
