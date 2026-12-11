"use client";

import { useEffect, useLayoutEffect, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useNavigationLoader } from "@/app/components/NavigationProvider";
import { PasswordInput } from "@/app/components/PasswordInput";
import { PasswordResetForm } from "@/app/components/PasswordResetForm";
import { clearSchoolCatalogCache } from "@/lib/school-catalog-cache";

export default function FacultyLoginPage() {
  const { navigateTo } = useNavigationLoader();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  useLayoutEffect(() => {
    // Next.js preserves this page's state when it hides the route.
    return () => setResetOpen(false);
  }, []);

  useEffect(() => {
    try {
      const rawFac = sessionStorage.getItem("jdjs_faculty");
      if (rawFac) {
        const parsed = JSON.parse(rawFac) as { email?: string };
        if (parsed?.email) {
          navigateTo("/faculty/dashboard");
          return;
        }
      }
    } catch {
      // ignore invalid session
    }
    setIsLoading(false);
    setEmail("");
    setPassword("");
    setError("");
    const resetOnReturn = () => {
      setResetOpen(false);
      setIsLoading(false);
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
    if (isLoading) return;
    setError("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/faculty/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        error?: string;
        faculty?: {
          id: string;
          email: string;
          fullName: string;
          role: string;
          mustChangePassword?: boolean;
        };
      };

      if (!res.ok || !json.faculty) {
        setError(json.error || "Invalid faculty email or password.");
        setIsLoading(false);
        return;
      }

      clearSchoolCatalogCache();
      sessionStorage.setItem("jdjs_faculty", JSON.stringify(json.faculty));
      navigateTo("/faculty/dashboard", "Opening Faculty Admin Portal...");
    } catch {
      setError("Network error while signing in. Please try again.");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f6f9] text-[#132337]">
      <header className="bg-white border-b border-[#132337]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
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
          <Link
            href="/"
            className="text-sm font-semibold text-[#132337] border border-[#132337]/20 rounded-md px-3.5 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
          >
            Back to Home
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl border border-[#132337]/10">
          <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
            Admissions &amp; Testing Administration
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[#132337]">
            Admission Faculty Login
          </h1>
          <p className="mt-2 text-xs text-[#132337]/70">
            Sign in with your university faculty account to configure official
            entrance exam schedules, admission tests, and verify applicant
            records.
          </p>

          {error && (
            <div className="mt-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {resetOpen ? <PasswordResetForm accountType="faculty" initialEmail={email} onClose={(resetEmail) => {
            setEmail(resetEmail);
            setResetOpen(false);
          }} /> : <form
            onSubmit={handleSubmit}
            autoComplete="off"
            className="mt-6 space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-[#132337] mb-1">
                Faculty Email
              </label>
              <input
                required
                type="email"
                name="faculty_login_email"
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@jdjs.edu"
                className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#132337] mb-1">
                Password
              </label>
              <PasswordInput
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
              />
            </div>

            <div className="text-right">
              <button type="button" disabled={isLoading} className="cursor-pointer text-xs font-semibold text-[#244a70] underline underline-offset-2"
                onClick={() => { setPassword(""); setError(""); setResetOpen(true); }}>
                Forgot password?
              </button>
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-60 text-white font-semibold text-sm py-2.5 transition-colors cursor-pointer"
            >
              {isLoading ? "Signing In..." : "Sign In to Faculty Admin ›"}
            </button>
          </form>}
        </div>
      </main>
    </div>
  );
}
