"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { HARDCODED_APPLICANTS } from "@/lib/db";
import { useNavigationLoader } from "@/app/components/NavigationProvider";

export default function LoginPage() {
  const { navigateTo } = useNavigationLoader();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const demoUser = HARDCODED_APPLICANTS[0];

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
        user?: { email: string };
      };
      if (!res.ok || !json.user) {
        setError(
          json.error ||
            "Invalid email or password. Use your registered account or demo credentials."
        );
        setIsLoggingIn(false);
        return;
      }
      sessionStorage.setItem("jdjs_applicant", JSON.stringify(json.user));
      const alreadySubmitted =
        localStorage.getItem(`jdjs_form_completed_${json.user.email}`) ===
        "true";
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

  const fillDemo = () => {
    setEmail(demoUser.email);
    setPassword(demoUser.password);
    setError("");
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
            href="/apply"
            className="text-sm font-semibold text-[#132337] border border-[#132337]/20 rounded-md px-3.5 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
          >
            Back to Admissions
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl border border-[#132337]/10">
          <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
            JDJS Hub Portal
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[#132337]">
            Applicant Login
          </h1>
          <p className="mt-2 text-xs text-[#132337]/70">
            Sign in to submit your family background and Philippine college
            admission documents.
          </p>

          {/* Temporary Hardcoded Credentials Box */}
          <div className="mt-5 rounded-xl bg-[#132337] text-white p-4 text-xs border-l-4 border-[#d4a037]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#d4a037] uppercase tracking-wider">
                Temporary Demo Credentials
              </span>
              <button
                type="button"
                onClick={fillDemo}
                className="rounded bg-[#d4a037] text-[#0c1826] px-2.5 py-1 font-semibold hover:bg-white transition-colors cursor-pointer"
              >
                Auto-fill
              </button>
            </div>
            <p className="mt-2 text-white/85">
              Email: <span className="font-mono">{demoUser.email}</span>
            </p>
            <p className="mt-0.5 text-white/85">
              Password: <span className="font-mono">{demoUser.password}</span>
            </p>
          </div>

          {error && (
            <div className="mt-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#132337] mb-1">
                Email Address
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="applicant@jdjs.edu"
                className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#132337] mb-1">
                Password
              </label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={isLoggingIn}
              className="w-full rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-60 text-white font-semibold text-sm py-2.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {isLoggingIn ? "Signing In..." : "Sign In to Applicant Portal ›"}
            </button>
          </form>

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
    </div>
  );
}
