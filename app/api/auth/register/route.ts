import { randomBytes, randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { sendConfirmationEmail } from "@/lib/mailer";
import { evaluatePassword } from "@/lib/password-rules";
import { getSupabaseAdmin, hashPassword } from "@/lib/supabase-admin";

async function generateUniqueApplicantId(
  supabase: ReturnType<typeof getSupabaseAdmin>
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = `APP-2027-${randomInt(100000, 1000000)}`;
    const { data } = await supabase
      .from("applicants")
      .select("id")
      .eq("id", candidate)
      .maybeSingle();
    if (!data) return candidate;
  }
  return `APP-2027-${Date.now().toString().slice(-6)}${randomInt(10, 99)}`;
}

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

const idempotencyCache = new Map<
  string,
  { status: number; body: unknown; expiresAt: number }
>();
const inFlightKeys = new Set<string>();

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

    const maxDobDate = `${new Date().getFullYear() - 15}-12-31`;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
      Number.isNaN(new Date(`${dob}T00:00:00Z`).getTime()) ||
      dob < "1940-01-01" ||
      dob > maxDobDate
    ) {
      return NextResponse.json(
        {
          error: `Please enter a valid college applicant date of birth (between 1940-01-01 and ${maxDobDate}).`,
        },
        { status: 400 }
      );
    }

    if (!/^[0-9+\-\s]{7,20}$/.test(mobile)) {
      return NextResponse.json(
        { error: "Mobile number must contain digits only (7–20 characters)." },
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

    // Check public.applicants directly (never use auth schema)
    const { data: existing, error: lookupError } = await supabase
      .from("applicants")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json(
        { error: lookupError.message },
        { status: 500 }
      );
    }

    if (existing) {
      return NextResponse.json(
        {
          code: "EMAIL_TAKEN",
          error:
            "Email is already taken. Please use a different email or sign in instead.",
        },
        { status: 409 }
      );
    }

    const activationToken = randomBytes(32).toString("hex");
    const activationExpiresAt = new Date(
      Date.now() + 24 * 60 * 60 * 1000
    ).toISOString();
    const passwordHash = hashPassword(password);

    let applicantId = "";
    let created: {
      id: string;
      email: string;
      first_name: string;
      middle_name: string;
      last_name: string;
      mobile: string;
      dob: string;
      sex: string;
      program: string;
      status: string;
      is_active: boolean;
    } | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      applicantId = await generateUniqueApplicantId(supabase);
      const { data, error: insertError } = await supabase
        .from("applicants")
        .insert({
          id: applicantId,
          email,
          password_hash: passwordHash,
          first_name: firstName,
          middle_name: middleName,
          last_name: lastName,
          mobile,
          dob,
          sex,
          program,
          status: "Pending Email Confirmation",
          is_active: true,
          activated: false,
          activation_token: activationToken,
          activation_expires_at: activationExpiresAt,
        })
        .select(
          "id, email, first_name, middle_name, last_name, mobile, dob, sex, program, status, is_active"
        )
        .single();

      if (!insertError && data) {
        created = data;
        break;
      }

      if (insertError?.code === "23505") {
        const msg = `${insertError.message} ${insertError.details ?? ""}`.toLowerCase();
        if (msg.includes("email")) {
          return NextResponse.json(
            {
              code: "EMAIL_TAKEN",
              error:
                "Email is already taken. Please use a different email or sign in instead.",
            },
            { status: 409 }
          );
        }
        // Primary key ID collision — retry with a fresh unique ID
        continue;
      }

      return NextResponse.json(
        { error: insertError?.message || "Failed to create applicant record." },
        { status: 500 }
      );
    }

    if (!created) {
      return NextResponse.json(
        { error: "Unable to allocate a unique Applicant ID. Please try again." },
        { status: 500 }
      );
    }

    const origin = new URL(req.url).origin;
    const confirmUrl = `${origin}/auth/confirm?token=${encodeURIComponent(
      activationToken
    )}&email=${encodeURIComponent(email)}`;

    const mailResult = await sendConfirmationEmail({
      toEmail: email,
      firstName,
      lastName,
      applicantId,
      program,
      confirmUrl,
    });

    const responsePayload = {
      applicant: {
        id: created.id,
        email: created.email,
        firstName: created.first_name,
        middleName: created.middle_name,
        lastName: created.last_name,
        mobile: created.mobile,
        dob: created.dob,
        sex: created.sex,
        program: created.program,
        status: created.status,
        isActive: created.is_active,
      },
      emailSent: mailResult.sent,
      emailError: mailResult.error,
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
