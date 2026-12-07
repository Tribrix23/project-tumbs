"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useNavigationLoader } from "@/app/components/NavigationProvider";

type ConfirmState =
  | "verifying"
  | "activated"
  | "already_activated"
  | "expired"
  | "invalid";

interface ConfirmedApplicant {
  id: string;
  email: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  mobile?: string;
  dob?: string;
  sex?: string;
  intake?: string;
  program?: string;
  status?: string;
  isActive?: boolean;
  credentialsSubmitted?: boolean;
}

interface ConfirmApiResult {
  status?: ConfirmState;
  error?: string;
  applicant?: ConfirmedApplicant;
}

const confirmInFlight = new Map<string, Promise<ConfirmApiResult>>();

function verifyTokenOnce(
  email: string,
  token: string
): Promise<ConfirmApiResult> {
  const key = `${email}::${token}`;
  const existing = confirmInFlight.get(key);
  if (existing) return existing;

  const promise = fetch("/api/auth/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, email }),
  }).then(async (res) => {
    const json = (await res.json()) as ConfirmApiResult;
    return {
      status: json.status ?? (res.ok ? "activated" : "invalid"),
      error: json.error,
      applicant: json.applicant,
    };
  });

  confirmInFlight.set(key, promise);
  return promise;
}

function ConfirmAccountContent() {
  const searchParams = useSearchParams();
  const { navigateTo } = useNavigationLoader();
  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";

  const [state, setState] = useState<ConfirmState>("verifying");
  const [message, setMessage] = useState("");
  const [applicant, setApplicant] = useState<ConfirmedApplicant | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const [countdown, setCountdown] = useState(3);

  useEffect(() => {
    if (!token || !email) {
      const id = requestAnimationFrame(() => {
        setState("invalid");
        setMessage("Missing confirmation token or email address in the link.");
      });
      return () => cancelAnimationFrame(id);
    }

    let active = true;
    verifyTokenOnce(email, token)
      .then((json) => {
        if (!active) return;
        setState(json.status ?? "invalid");
        if (json.applicant) setApplicant(json.applicant);
        if (json.error) setMessage(json.error);
      })
      .catch(() => {
        if (!active) return;
        setState("invalid");
        setMessage("Network error while verifying your confirmation link.");
      });

    return () => {
      active = false;
    };
  }, [email, token]);

  // Automatically store session and redirect after a short countdown once confirmed
  useEffect(() => {
    if (
      (state !== "activated" && state !== "already_activated") ||
      !applicant
    ) {
      return;
    }

    try {
      localStorage.setItem("jdjs_applicant", JSON.stringify(applicant));
      sessionStorage.setItem("jdjs_applicant", JSON.stringify(applicant));
    } catch {
      // ignore storage errors
    }

    const alreadySubmitted =
      Boolean(applicant.credentialsSubmitted) ||
      (typeof window !== "undefined" &&
        localStorage.getItem(`jdjs_form_completed_${applicant.email}`) ===
          "true");
    if (alreadySubmitted) {
      try {
        localStorage.setItem(
          `jdjs_form_completed_${applicant.email}`,
          "true"
        );
      } catch {
        // ignore
      }
    }
    const targetPath = alreadySubmitted ? "/dashboard" : "/portal";
    const targetLabel = alreadySubmitted
      ? "Opening Student Homepage..."
      : "Opening Applicant Credentials...";

    const interval = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 1));
    }, 1000);

    const timer = setTimeout(() => {
      navigateTo(targetPath, targetLabel);
    }, 2800);

    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [state, applicant, navigateTo]);

  const handleResend = async () => {
    if (!email || resending) return;
    setResending(true);
    setResendMessage("");
    try {
      const res = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = (await res.json()) as { sent?: boolean; error?: string };
      if (res.ok && json.sent) {
        setResendMessage(
          `A fresh confirmation link has been sent to ${email}.`
        );
      } else {
        setResendMessage(
          json.error || "Unable to resend confirmation email right now."
        );
      }
    } catch {
      setResendMessage("Network error while resending confirmation email.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] text-[#132337]">
      {/* Consistent JDJS University Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#132337]/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#162638] p-1 flex items-center justify-center">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest"
                width={36}
                height={36}
                className="h-full w-full object-contain"
              />
            </div>
            <span className="font-serif text-lg font-semibold text-[#132337]">
              JDJS University
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/apply"
              className="text-xs sm:text-sm font-semibold text-[#132337]/75 hover:text-[#132337] px-2 py-1.5"
            >
              Admissions
            </Link>
            <Link
              href="/login"
              className="text-xs sm:text-sm font-semibold text-[#132337] border border-[#132337]/20 rounded-md px-3.5 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </header>

      {/* Main Confirmation Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg rounded-2xl bg-white border-t-8 border-t-[#d4a037] border border-[#132337]/10 p-8 sm:p-10 shadow-xl text-center">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4a037] font-bold">
            JDJS Hub Admissions • Account Verification
          </p>

          {state === "verifying" && (
            <div className="mt-6 flex flex-col items-center">
              <div className="h-14 w-14 rounded-full border-3 border-[#132337]/15 border-t-[#132337] animate-spin" />
              <h1 className="mt-5 font-serif text-2xl sm:text-3xl font-semibold text-[#132337]">
                Verifying Your Account…
              </h1>
              <p className="mt-2 text-sm text-[#132337]/70">
                Checking your confirmation token and activation status.
              </p>
            </div>
          )}

          {(state === "activated" || state === "already_activated") && (
            <div className="mt-6 flex flex-col items-center">
              <div className="h-14 w-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <svg
                  className="h-7 w-7"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <h1 className="mt-5 font-serif text-2xl sm:text-3xl font-semibold text-emerald-800">
                {state === "activated"
                  ? "Account Activated!"
                  : "Account Already Active"}
              </h1>
              <p className="mt-2 text-sm text-[#132337]/75 max-w-md leading-relaxed">
                {state === "activated"
                  ? `Welcome${
                      applicant?.firstName ? `, ${applicant.firstName}` : ""
                    }! Your JDJS University admissions account is now confirmed and active.`
                  : "Your email address has already been confirmed. You may sign in to the Applicant Portal."}
              </p>

              {applicant && (
                <div className="mt-5 w-full rounded-xl bg-[#f4f6f9] border border-[#132337]/10 p-4 text-xs text-left space-y-1">
                  <p>
                    <span className="text-[#132337]/60">Applicant ID:</span>{" "}
                    <strong className="text-[#132337]">{applicant.id}</strong>
                  </p>
                  <p>
                    <span className="text-[#132337]/60">Email:</span>{" "}
                    <strong className="text-[#132337]">
                      {applicant.email}
                    </strong>
                  </p>
                </div>
              )}

              <p className="mt-4 text-xs font-semibold text-[#b5831d]">
                Automatically signing you in and redirecting in {countdown}s…
              </p>

              <button
                type="button"
                onClick={() => {
                  if (applicant) {
                    localStorage.setItem(
                      "jdjs_applicant",
                      JSON.stringify(applicant)
                    );
                    sessionStorage.setItem(
                      "jdjs_applicant",
                      JSON.stringify(applicant)
                    );
                  }
                  const alreadySubmitted =
                    applicant &&
                    localStorage.getItem(
                      `jdjs_form_completed_${applicant.email}`
                    ) === "true";
                  navigateTo(
                    alreadySubmitted ? "/dashboard" : "/portal",
                    alreadySubmitted
                      ? "Opening Student Homepage..."
                      : "Opening Applicant Credentials..."
                  );
                }}
                className="mt-4 w-full sm:w-auto rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white font-semibold text-sm px-7 py-2.5 transition-colors cursor-pointer"
              >
                Continue to Applicant Portal ›
              </button>
            </div>
          )}

          {state === "expired" && (
            <div className="mt-6 flex flex-col items-center">
              <div className="h-14 w-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center text-2xl font-bold">
                !
              </div>
              <h1 className="mt-5 font-serif text-2xl sm:text-3xl font-semibold text-[#132337]">
                Confirmation Link Expired
              </h1>
              <p className="mt-2 text-sm text-[#132337]/75 max-w-md leading-relaxed">
                {message ||
                  "For your security, confirmation links expire after 24 hours. Request a new link below to activate your account."}
              </p>

              {resendMessage && (
                <p className="mt-4 rounded-lg bg-[#f4f6f9] border border-[#132337]/15 px-3.5 py-2 text-xs font-semibold text-[#132337]">
                  {resendMessage}
                </p>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={resending || !email}
                  onClick={handleResend}
                  className="rounded-lg bg-[#d4a037] hover:bg-[#c3902c] disabled:opacity-50 text-[#0c1826] font-bold text-sm px-5 py-2.5 transition-colors cursor-pointer"
                >
                  {resending ? "Sending..." : "Resend Confirmation Email"}
                </button>
                <Link
                  href="/apply"
                  className="rounded-lg border border-[#132337]/20 px-5 py-2.5 text-sm font-semibold text-[#132337] hover:bg-[#f4f6f9]"
                >
                  Back to Admissions
                </Link>
              </div>
            </div>
          )}

          {state === "invalid" && (
            <div className="mt-6 flex flex-col items-center">
              <div className="h-14 w-14 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-2xl font-bold">
                ✕
              </div>
              <h1 className="mt-5 font-serif text-2xl sm:text-3xl font-semibold text-[#132337]">
                Invalid Confirmation Link
              </h1>
              <p className="mt-2 text-sm text-[#132337]/75 max-w-md leading-relaxed">
                {message ||
                  "We could not verify this confirmation link. Please check your email or register again."}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/login"
                  className="rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white font-semibold text-sm px-5 py-2.5 transition-colors"
                >
                  Go to Login
                </Link>
                <Link
                  href="/apply"
                  className="rounded-lg border border-[#132337]/20 px-5 py-2.5 text-sm font-semibold text-[#132337] hover:bg-[#f4f6f9]"
                >
                  Back to Admissions
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function ConfirmAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f4f6f9] text-sm font-semibold text-[#132337]">
          Loading verification...
        </div>
      }
    >
      <ConfirmAccountContent />
    </Suspense>
  );
}
