"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useNavigationLoader } from "@/app/components/NavigationProvider";
import { PasswordInput } from "@/app/components/PasswordInput";

export default function StudentLoginPage() {
  const { navigateTo } = useNavigationLoader();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const pendingRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const resetOnReturn = () => {
      pendingRequest.current?.abort();
      pendingRequest.current = null;
      setIsLoading(false); setEmail(""); setPassword(""); setError("");
    };
    window.addEventListener("pageshow", resetOnReturn);
    window.addEventListener("popstate", resetOnReturn);
    try {
      const raw = sessionStorage.getItem("jdjs_student");
      if (raw) {
        const parsed = JSON.parse(raw) as { email?: string };
        if (parsed?.email) {
          navigateTo("/student/dashboard");
        }
      }
    } catch {
      // ignore invalid session
    }
    return () => {
      pendingRequest.current?.abort();
      window.removeEventListener("pageshow", resetOnReturn);
      window.removeEventListener("popstate", resetOnReturn);
    };
  }, [navigateTo]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading || pendingRequest.current) return;
    setError("");
    setIsLoading(true);
    const controller = new AbortController();
    pendingRequest.current = controller;

    try {
      const res = await fetch("/api/student/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
        signal: controller.signal,
      });
      const json = (await res.json()) as {
        error?: string;
        student?: {
          id: string;
          studentNumber: string;
          email: string;
          fullName: string;
          courseId: string | null;
          mustChangePassword?: boolean;
        };
      };

      if (controller.signal.aborted) return;
      if (!res.ok || !json.student) {
        setError(json.error || "Invalid student email or password.");
        setIsLoading(false);
        return;
      }

      sessionStorage.setItem("jdjs_student", JSON.stringify(json.student));
      // Clear secrets before navigation, even when Next preserves this page.
      setEmail(""); setPassword(""); setIsLoading(false);
      navigateTo("/student/dashboard", "Opening Student Portal...");
    } catch {
      if (controller.signal.aborted) return;
      setError("Network error while signing in. Please try again.");
      setIsLoading(false);
    } finally {
      if (pendingRequest.current === controller) { pendingRequest.current = null; setIsLoading(false); }
    }
  };

  return (
    <div className="flex min-h-svh flex-col bg-white text-[#132337] sm:bg-[#f4f6f9]">
      <header className="bg-white sm:border-b sm:border-[#132337]/10">
        <div className="mx-auto flex h-16 max-w-md items-center px-6 sm:max-w-7xl sm:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#162638] p-1">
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
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d4a037]">
            JDJS University • Student Portal
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[#132337]">
            Student Login
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#132337]/75">
            Sign in with your university email to access your academic records,
            class schedule, and student services.
          </p>

          {error && (
            <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            autoComplete="off"
            className="mt-6 space-y-4"
          >
            <div>
              <label htmlFor="student-email" className="mb-1 block text-sm font-semibold">
                Email
              </label>
              <input
                id="student-email"
                required
                type="email"
                name="student_login_email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@jdjs.edu"
                className="min-h-11 w-full rounded-md border border-[#132337]/20 px-3 py-2 text-base focus:border-[#132337] focus:outline-none sm:text-sm"
              />
            </div>
            <div>
              <label htmlFor="student-password" className="mb-1 block text-sm font-semibold">
                Password
              </label>
              <PasswordInput
                id="student-password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="min-h-11 w-full rounded-md border border-[#132337]/20 px-3 py-2 text-base focus:border-[#132337] focus:outline-none sm:text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="min-h-11 w-full cursor-pointer rounded-md bg-[#132337] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0c1826] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? "Signing In..." : "Sign In to Student Portal ›"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#132337]/75">
            Applying for admission?{" "}
            <Link href="/login" className="font-semibold text-[#132337] underline underline-offset-2 hover:text-[#376186]">
              Go to Applicant Login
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
