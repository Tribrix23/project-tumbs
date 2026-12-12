"use client";

import { useEffect, useLayoutEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useNavigationLoader } from "@/app/components/NavigationProvider";
import { PasswordResetForm } from "@/app/components/PasswordResetForm";

export default function LoginPage() {
  const { navigateTo } = useNavigationLoader();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useLayoutEffect(() => {
    // Next.js preserves this page's state when it hides the route.
    return () => setResetOpen(false);
  }, []);

  // Auto-redirect if user is already logged in (persists across browser restarts)
  useEffect(() => {
    try {
      const raw =
        localStorage.getItem("jdjs_applicant") ||
        sessionStorage.getItem("jdjs_applicant");
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        email?: string;
        credentialsSubmitted?: boolean;
      };
      if (!parsed?.email) return;
      const alreadySubmitted =
        Boolean(parsed.credentialsSubmitted) ||
        localStorage.getItem(`jdjs_form_completed_${parsed.email}`) === "true";
      if (alreadySubmitted) {
        localStorage.setItem(`jdjs_form_completed_${parsed.email}`, "true");
      }
      navigateTo(
        alreadySubmitted ? "/dashboard" : "/portal",
        alreadySubmitted
          ? "Opening Student Homepage..."
          : "Opening Applicant Credentials..."
      );
    } catch {
      // ignore invalid stored session
    }
  }, []);

  // Reset loading state & fields if returned via browser history/bfcache or logout
  useEffect(() => {
    const resetOnReturn = () => {
      setResetOpen(false);
      setIsLoggingIn(false);
      setEmail("");
      setPassword("");
      setError("");
    };
    window.addEventListener("pageshow", resetOnReturn);
    window.addEventListener("popstate", resetOnReturn);
    return () => {
      window.removeEventListener("pageshow", resetOnReturn);
      window.removeEventListener("popstate", resetOnReturn);
    };
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setIsLoggingIn(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        error?: string;
        user?: { email: string; credentialsSubmitted?: boolean };
      };
      if (!res.ok || !json.user) {
        setError(json.error || "Invalid email or password.");
        setIsLoggingIn(false);
        return;
      }
      localStorage.setItem("jdjs_applicant", JSON.stringify(json.user));
      sessionStorage.setItem("jdjs_applicant", JSON.stringify(json.user));
      const alreadySubmitted = Boolean(json.user.credentialsSubmitted);
      if (alreadySubmitted) {
        localStorage.setItem(`jdjs_form_completed_${json.user.email}`, "true");
      } else {
        localStorage.removeItem(`jdjs_form_completed_${json.user.email}`);
      }
      setEmail("");
      setPassword("");
      setTimeout(() => setIsLoggingIn(false), 1200);
      navigateTo(
        alreadySubmitted ? "/dashboard" : "/portal",
        alreadySubmitted
          ? "Opening Student Homepage..."
          : "Opening Applicant Credentials..."
      );
    } catch {
      setError("Network error while signing in. Please try again.");
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="flex min-h-svh flex-col bg-white text-[#132337] sm:bg-[#f4f6f9]">
      <header className="bg-white sm:border-b sm:border-[#132337]/10">
        <div className="mx-auto flex h-16 max-w-md items-center px-6 sm:max-w-7xl sm:px-8">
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
        </div>
      </header>

      <main className="flex flex-1 justify-center px-6 pb-8 pt-10 sm:items-center sm:py-12">
        <div className="w-full max-w-md sm:rounded-2xl sm:border sm:border-[#132337]/10 sm:bg-white sm:p-8 sm:shadow-xl">
          <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
            JDJS Hub Portal
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[#132337]">
            Applicant Login
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#132337]/75">
            Sign in to submit your family background and Philippine college
            admission documents.
          </p>

          {error && (
            <div className="mt-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {resetOpen ? <PasswordResetForm accountType="applicant" initialEmail={email} onClose={(resetEmail) => {
            setEmail(resetEmail);
            setResetOpen(false);
          }} /> : <form
            onSubmit={handleSubmit}
            autoComplete="off"
            className="mt-6 space-y-4"
          >
            <div>
              <label htmlFor="applicant-email" className="mb-1 block text-sm font-semibold">
                Email Address
              </label>
              <input
                id="applicant-email"
                required
                autoComplete="off"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="applicant@jdjs.edu"
                className="min-h-11 w-full rounded-md border border-[#132337]/20 px-3 py-2 text-base focus:border-[#132337] focus:outline-none sm:text-sm"
              />
            </div>
            <div>
              <div className="mb-1 flex items-baseline justify-between gap-3">
                <label htmlFor="applicant-password" className="text-sm font-semibold">
                  Password
                </label>
                <button
                  type="button"
                  disabled={isLoggingIn}
                  className="cursor-pointer py-2 text-sm font-medium text-neutral-700 no-underline hover:text-neutral-950 disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={() => { setPassword(""); setError(""); setResetOpen(true); }}
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="applicant-password"
                  required
                  autoComplete="new-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-11 w-full rounded-md border border-[#132337]/20 px-3 py-2 pr-12 text-base focus:border-[#132337] focus:outline-none sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center rounded-r-md text-[#132337]/55 hover:text-[#132337]"
                >
                  {showPassword ? (
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                      />
                    </svg>
                  ) : (
                    <svg
                      className="h-4 w-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                      />
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="min-h-11 w-full rounded-md bg-[#132337] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0c1826] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
            >
              {isLoggingIn ? "Signing In..." : "Sign In to Applicant Portal ›"}
            </button>
          </form>}

          <p className="mt-5 text-center text-xs text-[#132337]/65">
            Don&apos;t have an account yet?{" "}
            <Link
              href="/apply"
              className="font-semibold text-[#132337] underline hover:text-[#d4a037]"
            >
              Sign up here
            </Link>
          </p>
        </div>
      </main>
      <footer className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <p className="mx-auto max-w-md text-center text-xs leading-relaxed text-slate-700">
          By continuing, you agree to JDJS University&apos;s{" "}
          <Link href="/terms" className="whitespace-nowrap font-semibold underline underline-offset-2 hover:text-slate-950">
            Terms of Service
          </Link>
          {" "}and{" "}
          <Link href="/privacy" className="whitespace-nowrap font-semibold underline underline-offset-2 hover:text-slate-950">
            Privacy Policy
          </Link>
          .
        </p>
      </footer>
    </div>
  );
}
