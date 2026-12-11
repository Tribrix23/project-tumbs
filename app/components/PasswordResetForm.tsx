"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { evaluatePassword } from "@/lib/password-rules";
import { PasswordInput } from "./PasswordInput";

const input = "w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none focus:ring-1 focus:ring-[#132337]";
const action = "w-full cursor-pointer rounded-md bg-[#132337] py-2.5 text-sm font-semibold text-white disabled:cursor-default disabled:opacity-60";
const link = "cursor-pointer text-sm font-semibold text-[#132337] underline underline-offset-2 disabled:cursor-default disabled:opacity-50";

export function PasswordResetForm({ accountType, initialEmail, onClose }: {
  accountType: "applicant" | "faculty";
  initialEmail: string;
  onClose: (email: string) => void;
}) {
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendLocked, setResendLocked] = useState(false);
  const emailField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step === "email") emailField.current?.focus();
    if (step === "code") codeField.current?.focus();
    if (step === "done") doneHeading.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!resendLocked) return;
    const timer = window.setTimeout(() => setResendLocked(false), 60_000);
    return () => window.clearTimeout(timer);
  }, [resendLocked]);

  async function send(action: "send" | "reset") {
    if (busy) return;
    setError("");
    if (action === "reset") {
      if (!evaluatePassword(password).isValid) {
        setError("Use at least 8 characters with uppercase and lowercase letters, a number, and a symbol.");
        return;
      }
      if (confirm !== password) {
        setError("The passwords don’t match.");
        return;
      }
    }
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountType, action, email, ...(action === "reset" ? { code, password } : {}) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not complete password reset.");
      setCode("");
      if (action === "send") {
        setResendLocked(true);
        setStep("code");
        codeField.current?.focus();
      } else {
        setPassword("");
        setConfirm("");
        setStep("done");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not complete password reset.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(step === "email" ? "send" : "reset");
  }

  return (
    <section className="mt-6 border-t border-[#132337]/10 pt-5">
      <h2 ref={doneHeading} tabIndex={step === "done" ? -1 : undefined} className="font-serif text-xl font-semibold text-[#132337]">
        {step === "done" ? "Password reset complete" : "Reset your password"}
      </h2>
      {step === "done" ? (
        <div className="mt-3 space-y-4">
          <p className="text-sm text-slate-600">Sign in using your new password.</p>
          <button className={action} type="button" onClick={() => onClose(email)}>Back to sign in</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-4">
          {step === "email" ? (
            <label className="block space-y-1 text-sm">
              <span className="font-semibold">Account email</span>
              <input ref={emailField} value={email} onChange={(event) => setEmail(event.target.value)}
                type="email" autoComplete="email" maxLength={254} required className={input} />
            </label>
          ) : (
            <>
              <p id="reset-code-help" className="text-sm text-slate-600">
                If your email matches an account, you’ll receive a six-digit code. Check your inbox and Spam or Junk folder. The code expires in 10 minutes.
              </p>
              <div className="space-y-1.5">
                <label htmlFor="reset-code" className="text-sm font-semibold">Six-digit reset code</label>
                <div className="relative rounded-md focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#376186]">
                  <div aria-hidden="true" className="grid grid-cols-6 gap-2">
                    {Array.from({ length: 6 }, (_, i) => (
                      <span key={i} className="flex h-11 min-w-0 items-center justify-center rounded-md border border-[#132337]/25 bg-slate-50 font-mono text-lg font-semibold text-[#132337]">
                        {code[i] ?? ""}
                      </span>
                    ))}
                  </div>
                  <input ref={codeField} id="reset-code" aria-describedby="reset-code-help" type="text"
                    inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="absolute inset-0 h-full w-full cursor-text opacity-0" />
                </div>
              </div>
              <label className="block space-y-1 text-sm">
                <span className="font-semibold">New password</span>
                <PasswordInput autoComplete="new-password" required minLength={8} maxLength={128} value={password}
                  onChange={(event) => setPassword(event.target.value)} className={input} />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-semibold">Confirm new password</span>
                <PasswordInput autoComplete="new-password" required maxLength={128} value={confirm}
                  onChange={(event) => setConfirm(event.target.value)} className={input} />
              </label>
            </>
          )}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit" className={action} disabled={busy || (step === "code" && code.length !== 6)}>
            {busy ? "Please wait…" : step === "email" ? "Send reset code" : "Reset password"}
          </button>
          <div className="flex flex-wrap justify-between gap-3">
            <button type="button" className={link} disabled={busy} onClick={() => onClose(email)}>Back to sign in</button>
            {step === "code" && <button type="button" className={link} disabled={busy || resendLocked}
              onClick={() => void send("send")}>Resend code</button>}
          </div>
          {step === "code" && resendLocked && <p className="text-xs text-slate-600">You can request another code after one minute.</p>}
        </form>
      )}
    </section>
  );
}
