import { createHmac, randomInt } from "node:crypto";
import { after, NextResponse } from "next/server";
import { sendPasswordResetEmail } from "@/lib/mailer";
import { evaluatePassword } from "@/lib/password-rules";
import { getSupabaseAdmin, hashPassword } from "@/lib/supabase-admin";

const headers = { "Cache-Control": "no-store" };
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const kind = body?.accountType;
  const action = body?.action;
  if ((kind !== "applicant" && kind !== "faculty") || (action !== "send" && action !== "reset") ||
      email.length > 254 || !emailPattern.test(email)) {
    return fail("Enter a valid email address.", 400);
  }

  const code = action === "send" ? String(randomInt(1_000_000)).padStart(6, "0") : body.code;
  const password = body.password;
  if (action === "reset" && (typeof code !== "string" || !/^\d{6}$/.test(code) ||
      typeof password !== "string" || password.length > 128 || !evaluatePassword(password).isValid)) {
    return fail("Enter the six-digit code and a valid new password.", 400);
  }

  try {
    const secret = process.env.SUPABASE_SECRET_APIKEY;
    if (!secret) throw new Error("Password reset signing is unavailable.");
    const digest = createHmac("sha256", secret).update(JSON.stringify(["jdjs:password-reset:v1", kind, email, code])).digest("hex");
    const args = { kind, target_email: email, digest_value: digest };
    const supabase = getSupabaseAdmin();

    if (action === "send") {
      const { data, error } = await supabase.rpc("issue_account_password_reset", args);
      if (error) throw error;
      if (data === true) {
        after(async () => {
          const result = await sendPasswordResetEmail({ email, code, accountType: kind });
          if (!result.sent) console.warn("Password reset email delivery failed.", result.error);
        });
      }
    } else {
      const { data, error } = await supabase.rpc("complete_account_password_reset", {
        ...args, new_password_hash: hashPassword(password),
      });
      if (error) throw error;
      if (data !== true) return fail("This code is invalid or expired. Check the code or request a new one.", 400);
    }
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) {
    const errorCode = (error as { code?: unknown } | null)?.code;
    if (errorCode === "PGRST202") {
      console.error("Password reset database functions are unavailable. Apply supabase/migrations/034_password_resets.sql to the configured Supabase project.");
    } else {
      console.error("Password reset request failed.", { action });
    }
    return fail("Password reset is temporarily unavailable. Try again later.", 503);
  }
}
