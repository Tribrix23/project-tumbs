import { NextResponse } from "next/server";
import { evaluatePassword } from "@/lib/password-rules";
import { getSupabaseAdmin, hashPassword } from "@/lib/supabase-admin";

const idempotencyCache = new Map<
  string,
  { status: number; body: unknown; expiresAt: number }
>();
const inFlightKeys = new Set<string>();

interface RegisterBody {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email?: string;
  password?: string;
  mobile?: string;
  dob?: string;
  sex?: string;
  program?: string;
}

export async function POST(req: Request) {
  const idempotencyKey = req.headers.get("x-idempotency-key")?.trim() || "";
  if (idempotencyKey) {
    const cached = idempotencyCache.get(idempotencyKey);
    if (cached && cached.expiresAt > Date.now()) {
      return NextResponse.json(cached.body, { status: cached.status });
    }
    if (inFlightKeys.has(idempotencyKey)) {
      return NextResponse.json(
        { error: "Registration request is already being processed." },
        { status: 409 }
      );
    }
    inFlightKeys.add(idempotencyKey);
  }

  try {
    const body = (await req.json()) as RegisterBody;

    const firstName = (body.firstName ?? "").trim();
    const middleName = (body.middleName ?? "").trim();
    const lastName = (body.lastName ?? "").trim();
    const email = (body.email ?? "").trim().toLowerCase();
    const password = body.password ?? "";
    const mobile = (body.mobile ?? "").trim();
    const dob = (body.dob ?? "").trim();
    const sex = (body.sex ?? "").trim().toUpperCase();
    const program = (body.program ?? "").trim();

    if (
      !firstName ||
      !lastName ||
      !email ||
      !password ||
      !mobile ||
      !dob ||
      (sex !== "M" && sex !== "F") ||
      !program
    ) {
      return NextResponse.json(
        { error: "All required registration fields must be filled out." },
        { status: 400 }
      );
    }

    const pwChecks = evaluatePassword(password);
    if (!pwChecks.isValid) {
      return NextResponse.json(
        {
          error:
            "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const applicantId = `JDJS-2027-${Math.floor(10000 + Math.random() * 90000)}`;

    // Create real user in Supabase Auth (works out-of-the-box over REST)
    const { data: authData, error: authError } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          id: applicantId,
          firstName,
          middleName,
          lastName,
          mobile,
          dob,
          sex,
          program,
          status: "For Verification",
          is_active: true,
        },
      });

    if (authError) {
      const msg = authError.message.toLowerCase();
      if (msg.includes("already") || msg.includes("registered")) {
        return NextResponse.json(
          {
            error:
              "An admissions account with this email already exists. Please sign in instead.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: authError.message }, { status: 400 });
    }

    // Best-effort sync to public.applicants table if it exists
    const { error: tableError } = await supabase.from("applicants").insert({
      id: applicantId,
      email,
      password_hash: hashPassword(password),
      first_name: firstName,
      middle_name: middleName,
      last_name: lastName,
      mobile,
      dob,
      sex,
      program,
      status: "For Verification",
      is_active: true,
    });

    if (tableError && tableError.code !== "PGRST205") {
      console.warn("Optional public.applicants sync failed:", tableError.message);
    }

    const meta = authData.user.user_metadata as Record<string, unknown>;

    const responsePayload = {
      applicant: {
        id: String(meta.id || applicantId),
        email: authData.user.email ?? email,
        firstName: String(meta.firstName || firstName),
        middleName: String(meta.middleName || middleName),
        lastName: String(meta.lastName || lastName),
        mobile: String(meta.mobile || mobile),
        dob: String(meta.dob || dob),
        sex: String(meta.sex || sex),
        program: String(meta.program || program),
        status: String(meta.status || "For Verification"),
        isActive: meta.is_active !== false,
      },
    };

    if (idempotencyKey) {
      idempotencyCache.set(idempotencyKey, {
        status: 201,
        body: responsePayload,
        expiresAt: Date.now() + 5 * 60 * 1000,
      });
    }

    return NextResponse.json(responsePayload, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error during registration.",
      },
      { status: 500 }
    );
  } finally {
    if (idempotencyKey) {
      inFlightKeys.delete(idempotencyKey);
    }
  }
}
