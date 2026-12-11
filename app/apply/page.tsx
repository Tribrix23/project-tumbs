"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { evaluatePassword } from "@/lib/password-rules";
import { useNavigationLoader } from "@/app/components/NavigationProvider";
import { PhoneNumberInput } from "@/app/components/PhoneNumberInput";
import { PasswordInput } from "@/app/components/PasswordInput";

function SignupChevron() {
  return <span aria-hidden="true" className="size-1.5 -translate-y-px rotate-45 border-r-2 border-b-2 border-current" />;
}

const ANNOUNCEMENT_SLIDES = [
  [
    {
      number: "1",
      title: "Sign Up for an Admissions Account",
      body: "Begin your JDJS University journey now! Create your applicant profile to access the admissions portal.",
      date: "07/16/2026 12:00 AM",
    },
    {
      number: "2",
      title: "Complete your applicant profile",
      body: "Upload your academic credentials, personal details, and preferred degree program.",
      date: "07/16/2026 12:00 AM",
    },
  ],
  [
    {
      number: "3",
      title: "Schedule your Entrance Test",
      body: "Select your preferred testing center or online assessment schedule and generate your test permit.",
      date: "08/01/2026 08:00 AM",
    },
    {
      number: "4",
      title: "AY 2027–2028 College Admissions",
      body: "Undergraduate college applications for BS Computer Science, Engineering, Business, and more are open!",
      date: "09/15/2026 12:00 AM",
    },
  ],
];

const ACTIVE_APPLICATIONS = [
  {
    title: "Undergraduate Admissions – AY 2027–2028",
    level: "College Freshmen & Transferees",
    tracks: "1. BS Computer Science • 2. BS Information Technology • 3. BS Robotics",
    dates: "10/01/2026 – 05/31/2027",
  },
  {
    title: "Business & Design – AY 2027–2028",
    level: "College of Business & Architecture",
    tracks: "1. BS Accountancy • 2. BS Business Admin • 3. BS Architecture",
    dates: "10/01/2026 – 05/31/2027",
  },
  {
    title: "Health & Humanities – AY 2027–2028",
    level: "College of Health & Liberal Arts",
    tracks: "1. BS Nursing • 2. BS Psychology • 3. AB Communication",
    dates: "10/01/2026 – 04/30/2027",
  },
];

const APPLICATION_STEPS = [
  {
    step: "1",
    title: "Register for an online admissions account",
    description: "Sign up with your name, email, and preferred college course.",
  },
  {
    step: "2",
    title: "Log in & upload Philippine admission requirements",
    description:
      "Submit Form 138, Form 137, PSA Birth Certificate, Good Moral, and family details.",
  },
  {
    step: "3",
    title: "Pay the application fee & schedule test",
    description: "Settle the processing fee and download your entrance test permit.",
  },
  {
    step: "4",
    title: "Submit the application",
    description: "Finalize your submission and await your official admission result.",
  },
];

export default function ApplyPage() {
  const { navigateTo } = useNavigationLoader();
  const formRef = useRef<HTMLFormElement>(null);
  const emailField = useRef<HTMLInputElement>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [activationStage, setActivationStage] = useState<
    "idle" | "sent" | "activated" | "redirecting"
  >("idle");
  const [submittedName, setSubmittedName] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [submittedId, setSubmittedId] = useState("");
  const [emailWarning, setEmailWarning] = useState("");
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendNotice, setResendNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [emailTaken, setEmailTaken] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");
  const [confirmPasswordValue, setConfirmPasswordValue] = useState("");
  const [programInput, setProgramInput] = useState("");
  const [courses, setCourses] = useState<string[]>([]);
  const [programDropdownOpen, setProgramDropdownOpen] = useState(false);
  const programBoxRef = useRef<HTMLDivElement>(null);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef("");

  useEffect(() => {
    idempotencyKeyRef.current =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `reg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        programDropdownOpen &&
        programBoxRef.current &&
        !programBoxRef.current.contains(e.target as Node)
      ) {
        setProgramDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [programDropdownOpen]);

  const filteredCourses = courses.filter((course) =>
    course.toLowerCase().includes(programInput.trim().toLowerCase())
  );

  useEffect(() => {
    const controller = new AbortController();
    const rafId = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const preselected = params.get("program");
      if (preselected) setProgramInput(preselected);
    });

    fetch("/api/courses", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as { courses?: Array<{ name: string }> };
        if (!controller.signal.aborted && Array.isArray(json.courses)) {
          setCourses(json.courses.map((course) => course.name));
        }
      })
      .catch(() => {});

    return () => {
      cancelAnimationFrame(rafId);
      controller.abort();
    };
  }, []);

  const pwChecks = evaluatePassword(passwordValue);
  const passwordsEntered = confirmPasswordValue.length > 0;
  const passwordsMatch =
    passwordValue.length > 0 && passwordValue === confirmPasswordValue;

  const navigateWithLoader = (href: string, label: string) => {
    navigateTo(href, label);
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIndex((prev) =>
        prev === ANNOUNCEMENT_SLIDES.length - 1 ? 0 : prev + 1
      );
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting || activationStage !== "idle") {
      return;
    }
    setSubmitError("");
    setEmailTaken(false);
    const data = new FormData(e.currentTarget);
    const first = String(data.get("firstName") || "").trim();
    const middle = String(data.get("middleName") || "").trim();
    const last = String(data.get("lastName") || "").trim();
    const email = String(data.get("email") || "").trim();
    const password = passwordValue;
    const confirmPassword = confirmPasswordValue;
    const mobile = String(data.get("mobile") || "").trim();
    const dob = String(data.get("dob") || "").trim();
    const sex = String(data.get("sex") || "").trim();
    const program = programInput.trim();

    const maxDobDate = `${new Date().getFullYear() - 15}-12-31`;
    if (!dob || dob < "1940-01-01" || dob > maxDobDate) {
      setSubmitError(
        `Please enter a valid college applicant date of birth (between 1940-01-01 and ${maxDobDate}).`
      );
      return;
    }

    if (!program) {
      setSubmitError("Please select or enter a Course / Program.");
      return;
    }

    if (!pwChecks.isValid) {
      setSubmitError(
        "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character."
      );
      return;
    }

    if (password !== confirmPassword) {
      setSubmitError("Passwords do not match.");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          firstName: first,
          middleName: middle,
          lastName: last,
          email,
          password,
          mobile,
          dob,
          sex,
          program,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        code?: string;
        emailSent?: boolean;
        emailError?: string;
        applicant?: {
          id: string;
          firstName: string;
          lastName: string;
          email: string;
        };
      };

      if (!res.ok || !json.applicant) {
        if (json.code === "EMAIL_TAKEN") {
          if (emailField.current?.value.trim().toLowerCase() === email.toLowerCase()) {
            setEmailTaken(true);
            emailField.current.focus();
          }
        } else {
          setSubmitError(json.error || "Unable to complete registration. Please try again.");
        }
        submitLockRef.current = false;
        setIsSubmitting(false);
        return;
      }

      setSubmittedId(json.applicant.id);
      setSubmittedName(
        `${json.applicant.firstName} ${json.applicant.lastName}`.trim() ||
          "Applicant"
      );
      setSubmittedEmail(json.applicant.email);
      if (json.emailSent === false) {
        setEmailWarning(
          json.emailError ||
            "Account created, but the confirmation email could not be delivered right now."
        );
      }
      setActivationStage("sent");
    } catch {
      setSubmitError("Network error while registering. Please try again.");
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#132337]">

      {/* Flowing Right-to-Left Marquee Banner Above Navbar */}
      <div className="bg-[#132337] text-white h-9 overflow-hidden flex items-center border-b border-white/10">
        <div className="animate-marquee items-center text-xs tracking-wide whitespace-nowrap">
          {[0, 1, 2, 3].map((dup) => (
            <div key={dup} className="flex shrink-0 items-center gap-8 pr-8">
              <span className="inline-flex items-center gap-2 font-serif font-semibold text-white">
                <Image
                  src="/902388482_2035060637139785_7112406203382343773_n.png"
                  alt="JDJS University Crest"
                  width={18}
                  height={18}
                  className="h-4 w-4 object-contain"
                />
                JDJS University
              </span>
              <span className="text-[#d4a037]">•</span>
              <span className="text-white/90">
                <strong className="text-[#d4a037]">
                  Learn, Grow, and Achieve
                </strong>
              </span>
              <span className="text-[#d4a037]">•</span>
              <span className="font-semibold text-white">
                Admissions for Academic Year 2027–2028 Now Open
              </span>
              <span className="text-[#d4a037]">•</span>
              <span className="text-white/80">
                Shaping Future Leaders in Computing, Engineering, Business &amp;
                Health Sciences
              </span>
              <span className="text-[#d4a037]">•</span>
            </div>
          ))}
        </div>
      </div>

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#132337]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#162638] p-1 flex items-center justify-center ring-1 ring-[#132337]/15">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest Logo"
                width={36}
                height={36}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <span className="font-serif text-lg sm:text-xl font-semibold text-[#132337]">
              JDJS University
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#132337]/80">
            <Link href="/" className="hover:text-[#132337] transition-colors">
              Home
            </Link>
            <a href="#applications" className="hover:text-[#132337] transition-colors">
              Applications
            </a>
            <a href="#steps" className="hover:text-[#132337] transition-colors">
              Steps
            </a>
            <a href="#announcements" className="hover:text-[#132337] transition-colors">
              Announcements
            </a>
            <Link href="/terms" className="hover:text-[#132337] transition-colors">
              Terms
            </Link>
            <Link href="/privacy" className="hover:text-[#132337] transition-colors">
              Privacy
            </Link>
          </nav>

          <Link
            href="/login"
            onClick={(e) => {
              e.preventDefault();
              navigateWithLoader("/login", "Opening Student Login...");
            }}
            className="text-sm font-semibold text-[#132337] border border-[#132337]/20 rounded-md px-4 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
          >
            Login ›
          </Link>
        </div>
      </header>

      <main className="flex-1">
        {/* Admissions Hub Hero + Overlapping Sign Up Card */}
        <section
          id="announcements"
          className="relative bg-gradient-to-br from-[#0c1826] via-[#132337] to-[#1d3552] pt-12 pb-20 px-4 sm:px-8"
        >
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Column: Title + Smooth Auto-Sliding Carousel (No < or > buttons) */}
            <div className="lg:col-span-6 text-white pt-4">
              <p className="text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold mb-2">
                Student Life Cycle Management
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight">
                JDJS Hub Admissions
              </h1>
              <p className="mt-4 text-sm sm:text-base text-white/80 leading-relaxed max-w-lg">
                Welcome to JDJS Hub, JDJS University&apos;s official online
                college admissions portal. Begin your academic journey and
                discover a community built to learn, grow, and achieve together.
              </p>

              {/* Smooth Sliding Carousel Track */}
              <div className="mt-10 overflow-hidden">
                <div
                  className="flex transition-transform duration-700 ease-in-out"
                  style={{ transform: `translateX(-${slideIndex * 100}%)` }}
                >
                  {ANNOUNCEMENT_SLIDES.map((slideGroup, gIdx) => (
                    <div
                      key={gIdx}
                      className="w-full shrink-0 grid grid-cols-1 sm:grid-cols-2 gap-4 pr-0.5"
                    >
                      {slideGroup.map((card) => (
                        <div
                          key={card.number}
                          onClick={() =>
                            setSlideIndex(
                              slideIndex === ANNOUNCEMENT_SLIDES.length - 1
                                ? 0
                                : slideIndex + 1
                            )
                          }
                          className="rounded-xl bg-white text-[#132337] p-5 shadow-lg flex flex-col justify-between min-h-[185px] cursor-pointer hover:ring-2 hover:ring-[#d4a037] transition-shadow"
                        >
                          <div>
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#132337]/10 text-xs font-bold text-[#132337]">
                              {card.number}
                            </span>
                            <h2 className="mt-3 text-sm font-bold text-[#132337]">
                              {card.title}
                            </h2>
                            <p className="mt-1.5 text-xs text-[#132337]/75 leading-relaxed">
                              {card.body}
                            </p>
                          </div>
                          <p className="mt-4 text-[11px] text-[#132337]/55 font-medium">
                            {card.date}
                          </p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>

                {/* Clickable Dots Only (No < or >) */}
                <div className="mt-5 flex items-center justify-center gap-2.5">
                  {ANNOUNCEMENT_SLIDES.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideIndex(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-2.5 rounded-full cursor-pointer transition-all duration-300 ${
                        slideIndex === idx
                          ? "w-7 bg-[#d4a037]"
                          : "w-2.5 bg-white/35 hover:bg-white/60"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: White Sign Up Card */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-[#132337]/10 min-h-[470px] flex flex-col">
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                    Sign up
                  </h2>
                  <p className="mt-1 text-xs text-[#132337]/65">
                    College Applicant Registration — AY 2027–2028
                  </p>
                </div>

                {activationStage !== "idle" ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-10">
                    {activationStage === "sent" && (
                      <>
                        <div className="h-16 w-16 rounded-full bg-[#132337] text-[#d4a037] flex items-center justify-center shadow-md">
                          <svg
                            className="h-8 w-8"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={1.8}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                            />
                          </svg>
                        </div>
                        <h3 className="mt-5 font-serif text-2xl font-semibold text-[#132337]">
                          Check Your Inbox to Confirm
                        </h3>
                        <p className="mt-2 text-sm text-[#132337]/75 max-w-sm leading-relaxed">
                          Welcome, <strong>{submittedName}</strong>
                          {submittedId ? ` (${submittedId})` : ""}! A
                          confirmation email has been sent to{" "}
                          <span className="font-semibold text-[#132337]">
                            {submittedEmail || "your email"}
                          </span>
                          . Click <strong>Confirm Account</strong> in the email
                          to activate your account.
                        </p>
                        <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#132337]/75">
                          If the email isn’t in your inbox, check your{" "}
                          <strong>Spam or Junk</strong> folder.
                        </p>

                        {emailWarning && (
                          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 max-w-sm">
                            {emailWarning}
                          </p>
                        )}

                        {resendNotice && (
                          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 max-w-sm">
                            {resendNotice}
                          </p>
                        )}

                        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            disabled={resendingEmail || !submittedEmail}
                            onClick={async () => {
                              setResendingEmail(true);
                              setResendNotice("");
                              try {
                                const r = await fetch(
                                  "/api/auth/resend-confirmation",
                                  {
                                    method: "POST",
                                    headers: {
                                      "Content-Type": "application/json",
                                    },
                                    body: JSON.stringify({
                                      email: submittedEmail,
                                    }),
                                  }
                                );
                                const j = (await r.json()) as {
                                  sent?: boolean;
                                  error?: string;
                                };
                                if (r.ok && j.sent) {
                                  setEmailWarning("");
                                  setResendNotice(
                                    "Confirmation email resent! Please check your inbox."
                                  );
                                } else {
                                  setEmailWarning(
                                    j.error || "Unable to resend email."
                                  );
                                }
                              } catch {
                                setEmailWarning(
                                  "Network error while resending email."
                                );
                              } finally {
                                setResendingEmail(false);
                              }
                            }}
                            className="rounded-md border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] disabled:opacity-50 cursor-pointer"
                          >
                            {resendingEmail
                              ? "Resending..."
                              : "Resend Confirmation"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigateWithLoader(
                                "/login",
                                "Opening Student Login..."
                              )
                            }
                            className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                          >
                            Go to Login ›
                          </button>
                        </div>
                      </>
                    )}

                    {activationStage === "activated" && (
                      <>
                        <div className="h-16 w-16 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md">
                          <svg
                            className="h-8 w-8"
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
                        <h3 className="mt-5 font-serif text-2xl font-semibold text-emerald-700">
                          Account Activated
                        </h3>
                        <p className="mt-2 text-sm text-[#132337]/75 max-w-sm">
                          Welcome, {submittedName}! Your JDJS University account
                          {submittedId ? ` (${submittedId})` : ""} is now active.
                        </p>
                      </>
                    )}

                    {activationStage === "redirecting" && (
                      <>
                        <div className="h-14 w-14 rounded-full border-3 border-[#132337]/20 border-t-[#132337] animate-spin" />
                        <h3 className="mt-5 font-serif text-2xl font-semibold text-[#132337]">
                          Redirecting to Login...
                        </h3>
                        <p className="mt-2 text-sm text-[#132337]/70 max-w-sm">
                          Taking you to the JDJS Applicant Login page.
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <form ref={formRef} onSubmit={handleSubmit} className="mt-6 space-y-4">
                    {submitError && (
                      <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                        {submitError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Last Name
                        </label>
                        <input
                          required
                          name="lastName"
                          type="text"
                          placeholder="e.g. Dela Cruz"
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * First Name
                        </label>
                        <input
                          required
                          name="firstName"
                          type="text"
                          placeholder="e.g. Juan"
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          Middle Name
                        </label>
                        <input
                          name="middleName"
                          type="text"
                          placeholder="e.g. Santos"
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label htmlFor="application-email" className="block text-xs font-semibold text-[#132337] mb-1">
                          * Email
                        </label>
                        <input
                          ref={emailField}
                          id="application-email"
                          required
                          name="email"
                          type="email"
                          aria-invalid={emailTaken || undefined}
                          aria-describedby={emailTaken ? "application-email-error" : undefined}
                          onChange={() => setEmailTaken(false)}
                          placeholder="e.g. juan@email.com"
                          className={`w-full rounded-md border px-3 py-2 text-sm focus:outline-none ${
                            emailTaken ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500"
                              : "border-[#132337]/20 focus:border-[#132337]"
                          }`}
                        />
                        {emailTaken && <p id="application-email-error" role="alert" className="mt-1.5 text-xs font-medium text-red-700">This email is taken.</p>}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Mobile No
                        </label>
                        <PhoneNumberInput name="mobile" required />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Date of Birth
                        </label>
                        <input
                          required
                          name="dob"
                          type="date"
                          min="1940-01-01"
                          max={`${new Date().getFullYear() - 15}-12-31`}
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="application-sex" className="block text-xs font-semibold text-[#132337] mb-1">
                          * Sex
                        </label>
                        <div className="relative">
                          <select
                            id="application-sex"
                            required
                            name="sex"
                            defaultValue=""
                            className="w-full appearance-none rounded-md border border-[#132337]/20 bg-white py-2 pr-9 pl-3 text-sm focus:border-[#132337] focus:outline-none forced-colors:appearance-auto"
                          >
                            <option value="" disabled>Please Select</option>
                            <option value="M">Male (M)</option>
                            <option value="F">Female (F)</option>
                          </select>
                          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 flex w-9 items-center justify-center text-[#132337] forced-colors:hidden">
                            <SignupChevron />
                          </span>
                        </div>
                      </div>
                      <div className="relative" ref={programBoxRef}>
                        <label htmlFor="application-program" className="block text-xs font-semibold text-[#132337] mb-1">
                          * Course / Program Interested In
                        </label>
                        <div className="relative">
                          <input
                            required
                            id="application-program"
                            name="program"
                            type="text"
                            autoComplete="off"
                            value={programInput}
                            onFocus={() => setProgramDropdownOpen(true)}
                            onChange={(e) => {
                              setProgramInput(e.target.value);
                              setProgramDropdownOpen(true);
                            }}
                            placeholder="Type or select a course..."
                            className="w-full rounded-md border border-[#132337]/20 bg-white py-2 pr-9 pl-3 text-sm focus:border-[#132337] focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="Toggle courses dropdown"
                            aria-expanded={programDropdownOpen}
                            onClick={() =>
                              setProgramDropdownOpen((prev) => !prev)
                            }
                            className="absolute inset-y-0 right-0 flex w-9 cursor-pointer items-center justify-center rounded-r-md text-[#132337] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]"
                          >
                            <SignupChevron />
                          </button>
                        </div>

                        {programDropdownOpen && (
                          <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-52 overflow-y-auto rounded-lg border border-[#132337]/20 bg-white shadow-xl py-1">
                            {filteredCourses.length > 0 ? (
                              filteredCourses.map((course) => (
                                <button
                                  key={course}
                                  type="button"
                                  onClick={() => {
                                    setProgramInput(course);
                                    setProgramDropdownOpen(false);
                                  }}
                                  className={`w-full text-left px-3 py-2 text-xs sm:text-sm hover:bg-[#f4f6f9] cursor-pointer ${
                                    programInput === course
                                      ? "bg-[#132337] text-white hover:bg-[#132337]"
                                      : "text-[#132337]"
                                  }`}
                                >
                                  {course}
                                </button>
                              ))
                            ) : (
                              <div className="px-3 py-2 text-xs text-[#132337]/60">
                                Using custom course:{" "}
                                <strong>{programInput}</strong>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Password
                        </label>
                        <PasswordInput
                          required
                          minLength={8}
                          name="password"
                          value={passwordValue}
                          onChange={(e) => setPasswordValue(e.target.value)}
                          placeholder="8+ chars, A-z, 0-9, symbol"
                          className={`w-full rounded-md border px-3 py-2 text-sm focus:outline-none ${
                            passwordValue.length > 0
                              ? pwChecks.isValid
                                ? "border-emerald-500 focus:border-emerald-600"
                                : "border-amber-400 focus:border-amber-500"
                              : "border-[#132337]/20 focus:border-[#132337]"
                          }`}
                        />
                        {passwordValue.length > 0 && (() => {
                          const score = [
                            pwChecks.minLength,
                            pwChecks.hasUpper,
                            pwChecks.hasLower,
                            pwChecks.hasNumber,
                            pwChecks.hasSpecial,
                          ].filter(Boolean).length;

                          const strengthMeta =
                            score <= 2
                              ? {
                                  label: "Weak",
                                  barColor: "bg-red-500",
                                  textColor: "text-red-600",
                                }
                              : score === 3
                              ? {
                                  label: "Fair",
                                  barColor: "bg-amber-500",
                                  textColor: "text-amber-600",
                                }
                              : score === 4
                              ? {
                                  label: "Good",
                                  barColor: "bg-sky-500",
                                  textColor: "text-sky-600",
                                }
                              : {
                                  label: "Strong",
                                  barColor: "bg-emerald-500",
                                  textColor: "text-emerald-700",
                                };

                          return (
                            <div className="mt-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <div className="grid flex-1 grid-cols-5 gap-1">
                                  {[1, 2, 3, 4, 5].map((step) => (
                                    <div
                                      key={step}
                                      className={`h-1.5 rounded-full transition-colors ${
                                        score >= step
                                          ? strengthMeta.barColor
                                          : "bg-[#132337]/10"
                                      }`}
                                    />
                                  ))}
                                </div>
                                <span
                                  className={`text-[11px] font-bold ${strengthMeta.textColor}`}
                                >
                                  {strengthMeta.label}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px]">
                                <span
                                  className={
                                    pwChecks.minLength
                                      ? "text-emerald-700 font-medium"
                                      : "text-[#132337]/55"
                                  }
                                >
                                  {pwChecks.minLength ? "✓" : "•"} 8+ characters
                                </span>
                                <span
                                  className={
                                    pwChecks.hasUpper
                                      ? "text-emerald-700 font-medium"
                                      : "text-[#132337]/55"
                                  }
                                >
                                  {pwChecks.hasUpper ? "✓" : "•"} Uppercase (A–Z)
                                </span>
                                <span
                                  className={
                                    pwChecks.hasLower
                                      ? "text-emerald-700 font-medium"
                                      : "text-[#132337]/55"
                                  }
                                >
                                  {pwChecks.hasLower ? "✓" : "•"} Lowercase (a–z)
                                </span>
                                <span
                                  className={
                                    pwChecks.hasNumber
                                      ? "text-emerald-700 font-medium"
                                      : "text-[#132337]/55"
                                  }
                                >
                                  {pwChecks.hasNumber ? "✓" : "•"} Number (0–9)
                                </span>
                                <span
                                  className={`col-span-2 ${
                                    pwChecks.hasSpecial
                                      ? "text-emerald-700 font-medium"
                                      : "text-[#132337]/55"
                                  }`}
                                >
                                  {pwChecks.hasSpecial ? "✓" : "•"} Special character
                                  (!@#$%^&amp;* etc.)
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Confirm Password
                        </label>
                        <PasswordInput
                          required
                          minLength={8}
                          name="confirmPassword"
                          value={confirmPasswordValue}
                          onChange={(e) =>
                            setConfirmPasswordValue(e.target.value)
                          }
                          placeholder="Re-enter password"
                          className={`w-full rounded-md border px-3 py-2 text-sm focus:outline-none ${
                            passwordsEntered
                              ? passwordsMatch
                                ? "border-emerald-500 focus:border-emerald-600"
                                : "border-red-400 focus:border-red-500"
                              : "border-[#132337]/20 focus:border-[#132337]"
                          }`}
                        />
                        {passwordsEntered && (
                          <p
                            className={`mt-1 text-[11px] font-semibold ${
                              passwordsMatch
                                ? "text-emerald-700"
                                : "text-red-600"
                            }`}
                          >
                            {passwordsMatch
                              ? "✓ Passwords match"
                              : "✕ Passwords do not match"}
                          </p>
                        )}
                      </div>
                    </div>

                    <label className="flex items-start gap-2 text-xs text-[#132337]/75 pt-1 cursor-pointer">
                      <input
                        required
                        type="checkbox"
                        className="mt-0.5 rounded border-[#132337]/30"
                      />
                      <span>
                        I hereby agree to the{" "}
                        <Link
                          href="/terms"
                          className="font-semibold text-[#132337] underline hover:text-[#d4a037]"
                        >
                          Terms &amp; Conditions
                        </Link>{" "}
                        and{" "}
                        <Link
                          href="/privacy"
                          className="font-semibold text-[#132337] underline hover:text-[#d4a037]"
                        >
                          Privacy Policy
                        </Link>{" "}
                        of JDJS University.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={isSubmitting || activationStage !== "idle"}
                      className="rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 text-white font-semibold text-sm px-6 py-2.5 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? "Registering..." : "Register ›"}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Active Applications Section */}
        <section id="applications" className="py-16 px-4 sm:px-8 bg-white">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-3">
              <h2 className="font-serif text-3xl font-semibold text-[#132337]">
                Applications
              </h2>
              <p className="mt-2 text-xs sm:text-sm text-[#132337]/70 leading-relaxed">
                Navigate through our active college degree applications and
                carve your future at JDJS University.
              </p>
            </div>

            <div className="lg:col-span-9 grid grid-cols-1 md:grid-cols-3 gap-5">
              {ACTIVE_APPLICATIONS.map((app, idx) => (
                <div
                  key={app.title}
                  className="rounded-xl bg-[#f4f6f9] border border-[#132337]/10 p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#e3ebf5] p-2 shadow-xs">
                      {idx === 0 && (
                        <svg viewBox="0 0 64 64" className="h-full w-full">
                          <rect
                            x="14"
                            y="10"
                            width="32"
                            height="42"
                            rx="5"
                            fill="#ffffff"
                            stroke="#132337"
                            strokeWidth="2.5"
                          />
                          <rect
                            x="20"
                            y="17"
                            width="16"
                            height="5"
                            rx="2"
                            fill="#d4a037"
                          />
                          <path
                            d="M20 28h20M20 35h14"
                            stroke="#132337"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                          <circle
                            cx="44"
                            cy="44"
                            r="10"
                            fill="#132337"
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                          <path
                            d="M40 44l3 3 5-6"
                            fill="none"
                            stroke="#d4a037"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                      {idx === 1 && (
                        <svg viewBox="0 0 64 64" className="h-full w-full">
                          <rect
                            x="12"
                            y="14"
                            width="36"
                            height="36"
                            rx="6"
                            fill="#ffffff"
                            stroke="#132337"
                            strokeWidth="2.5"
                          />
                          <path
                            d="M20 42V30M30 42V23M40 42V27"
                            stroke="#132337"
                            strokeWidth="4"
                            strokeLinecap="round"
                          />
                          <circle
                            cx="46"
                            cy="18"
                            r="8"
                            fill="#d4a037"
                            stroke="#ffffff"
                            strokeWidth="2"
                          />
                          <path
                            d="M43 18h6M46 15v6"
                            stroke="#132337"
                            strokeWidth="2"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                      {idx === 2 && (
                        <svg viewBox="0 0 64 64" className="h-full w-full">
                          <path
                            d="M14 18c0-3 2-5 5-5h26c3 0 5 2 5 5v28c0 3-2 5-5 5H19c-3 0-5-2-5-5V18z"
                            fill="#ffffff"
                            stroke="#132337"
                            strokeWidth="2.5"
                          />
                          <path
                            d="M32 22l12 6-12 6-12-6 12-6z"
                            fill="#d4a037"
                            stroke="#132337"
                            strokeWidth="2"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M23 32v7c0 3 4 5 9 5s9-2 9-5v-7"
                            fill="none"
                            stroke="#132337"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                          />
                        </svg>
                      )}
                    </div>
                    <h3 className="mt-4 text-sm font-bold text-[#132337]">
                      {app.title}
                    </h3>
                    <p className="mt-1 text-xs font-medium text-[#132337]/75">
                      {app.level}
                    </p>
                    <p className="mt-2 text-xs text-[#132337]/65 leading-relaxed">
                      {app.tracks}
                    </p>
                  </div>
                  <p className="mt-5 pt-3 border-t border-[#132337]/10 text-[11px] font-medium text-[#132337]/60">
                    {app.dates}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Application Steps Section */}
        <section id="steps" className="py-12 px-4 sm:px-8 bg-[#f4f6f9] border-t border-[#132337]/10">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5 rounded-3xl bg-gradient-to-br from-[#0c1826] to-[#1d3552] text-white p-10 sm:p-12 shadow-lg">
              <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold mb-2">
                Admissions Guide
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold">
                Application Steps
              </h2>
              <p className="mt-3 text-sm text-white/80 leading-relaxed">
                Ensure the completion of your JDJS University college admission
                application by following steps 1–4.
              </p>
            </div>

            <div className="lg:col-span-7 space-y-4">
              {APPLICATION_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl bg-white p-5 border border-[#132337]/10 shadow-xs flex items-start gap-4"
                >
                  <span className="h-9 w-9 shrink-0 rounded-lg bg-[#132337] text-[#d4a037] font-serif text-lg font-bold flex items-center justify-center">
                    {item.step}
                  </span>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#132337]">
                      {item.step}. {item.title}
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-[#132337]/70">
                      {item.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#0c1826] text-white/75 py-8 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p className="font-serif text-base font-semibold text-white">
            JDJS University — Hub Admissions
          </p>
          <div className="flex items-center gap-6">
            <Link href="/terms" className="hover:text-white transition-colors">
              Terms &amp; Conditions
            </Link>
            <Link href="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <span className="text-white/50">
              © 2026 JDJS University. All rights reserved.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
