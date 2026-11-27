"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { COLLEGE_COURSES } from "@/lib/db";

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
  const formRef = useRef<HTMLFormElement>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [submittedName, setSubmittedName] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState("");

  const fillTestSignup = () => {
    const form = formRef.current;
    if (!form) return;
    const setVal = (name: string, value: string) => {
      const el = form.elements.namedItem(name) as
        | HTMLInputElement
        | HTMLSelectElement
        | null;
      if (el) el.value = value;
    };
    setVal("lastName", "Dela Cruz");
    setVal("firstName", "Juan");
    setVal("middleName", "Santos");
    setVal("email", "applicant@jdjs.edu");
    setVal("mobile", "0917 123 4567");
    setVal("dob", "2008-05-14");
    setVal("intake", "ay2728-t1");
    setVal("program", "BS Computer Science");
    const checkbox = form.querySelector(
      'input[type="checkbox"]'
    ) as HTMLInputElement | null;
    if (checkbox) checkbox.checked = true;
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setSlideIndex((prev) =>
        prev === ANNOUNCEMENT_SLIDES.length - 1 ? 0 : prev + 1
      );
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const first = String(data.get("firstName") || "").trim();
    const last = String(data.get("lastName") || "").trim();
    const email = String(data.get("email") || "").trim();
    setSubmittedName(`${first} ${last}`.trim() || "Applicant");
    setSubmittedEmail(email);
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#132337]">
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
              <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-[#132337]/10">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                      Sign up
                    </h2>
                    <p className="mt-1 text-xs text-[#132337]/65">
                      College Applicant Registration — AY 2027–2028
                    </p>
                  </div>
                  <Link
                    href="/login"
                    className="text-xs font-semibold text-[#132337] underline hover:text-[#d4a037]"
                  >
                    Already registered? Login
                  </Link>
                </div>

                {submitted ? (
                  <div className="mt-6 rounded-xl bg-[#f4f6f9] border-l-4 border-[#d4a037] p-6">
                    <p className="text-xs uppercase tracking-[0.18em] text-[#d4a037] font-bold">
                      Account Registered
                    </p>
                    <h3 className="mt-1 font-serif text-xl font-semibold text-[#132337]">
                      Welcome, {submittedName}!
                    </h3>
                    <p className="mt-2 text-sm text-[#132337]/75 leading-relaxed">
                      Your JDJS University college admissions account has been
                      created{submittedEmail ? ` for ${submittedEmail}` : ""}.
                      Log in to complete your family details and upload your
                      Philippine college admission documents.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <Link
                        href="/login"
                        className="rounded-md bg-[#132337] text-white px-4 py-2 text-xs font-semibold hover:bg-[#0c1826] transition-colors"
                      >
                        Go to Login ›
                      </Link>
                      <button
                        type="button"
                        onClick={() => setSubmitted(false)}
                        className="rounded-md border border-[#132337]/20 text-[#132337] px-4 py-2 text-xs font-semibold hover:bg-white transition-colors cursor-pointer"
                      >
                        Register Another
                      </button>
                    </div>
                  </div>
                ) : (
                  <form ref={formRef} onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={fillTestSignup}
                        className="rounded-md bg-[#d4a037]/20 hover:bg-[#d4a037] text-[#132337] border border-[#d4a037] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Auto-fill Test Form
                      </button>
                    </div>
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
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Email
                        </label>
                        <input
                          required
                          name="email"
                          type="email"
                          placeholder="e.g. juan@email.com"
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Mobile No
                        </label>
                        <input
                          required
                          name="mobile"
                          type="tel"
                          placeholder="e.g. 0917 123 4567"
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Date of Birth
                        </label>
                        <input
                          required
                          name="dob"
                          type="date"
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Intake
                        </label>
                        <select
                          required
                          name="intake"
                          defaultValue=""
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                        >
                          <option value="" disabled>
                            Please Select
                          </option>
                          <option value="ay2728-t1">
                            AY 2027–2028 Term 1
                          </option>
                          <option value="ay2728-t2">
                            AY 2027–2028 Term 2
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#132337] mb-1">
                          * Course / Program Interested In
                        </label>
                        <select
                          required
                          name="program"
                          defaultValue=""
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                        >
                          <option value="" disabled>
                            Please Select
                          </option>
                          {COLLEGE_COURSES.map((course) => (
                            <option key={course} value={course}>
                              {course}
                            </option>
                          ))}
                        </select>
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
                      className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white font-semibold text-sm px-6 py-2.5 transition-colors cursor-pointer"
                    >
                      Sign Up ›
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
              {ACTIVE_APPLICATIONS.map((app) => (
                <div
                  key={app.title}
                  className="rounded-xl bg-[#f4f6f9] border border-[#132337]/10 p-5 flex flex-col justify-between"
                >
                  <div>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#132337] text-[#d4a037] text-xs font-bold">
                      ★
                    </span>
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
