"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HARDCODED_APPLICANTS, type HardcodedUser } from "@/lib/db";

interface ExamMonth {
  year: number;
  monthIndex: number;
  label: string;
  daysInMonth: number;
  startDayOfWeek: number;
  availableDays: number[];
}

const EXAM_MONTHS: ExamMonth[] = [
  {
    year: 2027,
    monthIndex: 3,
    label: "April 2027",
    daysInMonth: 30,
    startDayOfWeek: 4,
    availableDays: [10, 17, 24],
  },
  {
    year: 2027,
    monthIndex: 4,
    label: "May 2027",
    daysInMonth: 31,
    startDayOfWeek: 6,
    availableDays: [8, 15, 22],
  },
  {
    year: 2027,
    monthIndex: 5,
    label: "June 2027",
    daysInMonth: 30,
    startDayOfWeek: 2,
    availableDays: [5, 12, 19],
  },
];

const EXAM_TIME_SLOTS = [
  "8:00 AM – 11:00 AM (Morning Session)",
  "1:00 PM – 4:00 PM (Afternoon Session)",
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<HardcodedUser>(HARDCODED_APPLICANTS[0]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [monthIdx, setMonthIdx] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number>(17);
  const [selectedTime, setSelectedTime] = useState<string>(EXAM_TIME_SLOTS[0]);
  const [confirmedSchedule, setConfirmedSchedule] = useState<{
    dateLabel: string;
    time: string;
  } | null>(null);
  const [showDatePanel, setShowDatePanel] = useState(true);
  const [activeTab, setActiveTab] = useState<"overview" | "calendar">("overview");

  useEffect(() => {
    const rawUser = sessionStorage.getItem("jdjs_applicant");
    if (rawUser) {
      try {
        setUser(JSON.parse(rawUser) as HardcodedUser);
      } catch {
        // fallback
      }
    }
    const rawExam = sessionStorage.getItem("jdjs_exam_schedule");
    if (rawExam) {
      try {
        setConfirmedSchedule(
          JSON.parse(rawExam) as { dateLabel: string; time: string }
        );
      } catch {
        // ignore
      }
    }
  }, []);

  const currentMonth = EXAM_MONTHS[monthIdx];

  const handleMonthChange = (nextIdx: number) => {
    setMonthIdx(nextIdx);
    setSelectedDay(EXAM_MONTHS[nextIdx].availableDays[0]);
  };

  const handleSetDate = () => {
    const dateLabel = `Saturday, ${currentMonth.label.split(" ")[0]} ${selectedDay}, ${currentMonth.year}`;
    const schedule = { dateLabel, time: selectedTime };
    setConfirmedSchedule(schedule);
    setShowDatePanel(true);
    sessionStorage.setItem("jdjs_exam_schedule", JSON.stringify(schedule));
  };

  const handleLogout = () => {
    sessionStorage.removeItem("jdjs_applicant");
    router.push("/login");
  };

  const leadingBlanks = Array.from({ length: currentMonth.startDayOfWeek });
  const monthDays = Array.from(
    { length: currentMonth.daysInMonth },
    (_, i) => i + 1
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f4f6f9] text-[#132337]">
      {/* Collapsible Fixed-Height Sidebar (Open by default) */}
      <aside
        className={`bg-[#132337] text-white flex flex-col justify-between lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto transition-all duration-300 ease-in-out shrink-0 ${
          sidebarOpen
            ? "w-full lg:w-72 opacity-100"
            : "hidden lg:flex lg:w-0 lg:overflow-hidden lg:opacity-0"
        }`}
      >
        <div className="w-full lg:w-72">
          <div className="p-6 border-b border-white/10 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-[#162638] p-1 flex items-center justify-center ring-1 ring-white/15">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest"
                width={36}
                height={36}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="font-serif text-lg font-semibold leading-none">
                JDJS University
              </p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#d4a037] mt-1">
                Student Portal
              </p>
            </div>
          </div>

          {/* Student Name Card in Sidebar */}
          <div className="p-6 border-b border-white/10 bg-[#0c1826]/60">
            <p className="text-[10px] uppercase tracking-[0.18em] text-white/50">
              Applicant
            </p>
            <p className="mt-1 font-serif text-lg font-semibold text-white">
              {user.firstName} {user.middleName} {user.lastName}
            </p>
            <p className="mt-1 text-xs text-[#d4a037]">{user.program}</p>
          </div>

          {/* Sidebar Nav */}
          <nav className="p-4 space-y-1.5 text-sm">
            <button
              type="button"
              onClick={() => setActiveTab("overview")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "overview"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Student Homepage
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("calendar");
                setShowDatePanel(true);
              }}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "calendar"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Exam Calendar
            </button>
            <button
              type="button"
              onClick={() => router.push("/portal")}
              className="w-full text-left rounded-lg px-4 py-2.5 text-white/80 hover:bg-white/10 transition-colors cursor-pointer"
            >
              Edit Credentials &amp; Docs
            </button>
            <Link
              href="/"
              className="block rounded-lg px-4 py-2.5 text-white/80 hover:bg-white/10 transition-colors"
            >
              University Home
            </Link>
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 w-full lg:w-72">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full rounded-lg border border-white/20 py-2 text-xs font-semibold text-white hover:bg-white hover:text-[#132337] transition-colors cursor-pointer"
          >
            Log Out
          </button>
        </div>
      </aside>

      {/* Main Student Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header: Sidebar Toggle on Left + Welcome [Name] & Initial Circle on Right */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#132337]/10 px-6 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSidebarOpen((prev) => !prev)}
            aria-label="Toggle sidebar"
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[#132337]/15 text-[#132337] hover:bg-[#132337] hover:text-white transition-colors cursor-pointer"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>

          <div className="flex items-center gap-3">
            <span className="text-xs sm:text-sm font-medium text-[#132337]">
              Welcome,{" "}
              <span className="font-semibold">
                {user.firstName} {user.lastName}
              </span>
            </span>
            <div className="h-9 w-9 rounded-full bg-[#132337] text-[#d4a037] font-serif text-base font-bold flex items-center justify-center ring-2 ring-[#d4a037]/50">
              {user.firstName.charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Centered Workspace Grid */}
        <main className="flex-1 p-6 sm:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Email Notification Banner */}
          <div className="rounded-2xl bg-[#132337] text-white p-5 sm:p-6 shadow-md border-l-4 border-[#d4a037] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                Submission Complete
              </p>
              <h1 className="mt-1 font-serif text-xl sm:text-2xl font-semibold">
                Thank you, {user.firstName}! Your application is under review.
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-white/80">
                When your submission is verified by the Office of Admissions, you
                will be notified via email at{" "}
                <span className="font-semibold text-white underline">
                  {user.email}
                </span>
                .
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 px-4 py-1.5 text-xs font-semibold">
              Credentials Submitted
            </span>
          </div>

          {/* 2-Column Balanced Layout: Left (Exam Calendar Moved Up) + Right (Applicant Info, Tool Guide & College Ads) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Main Column: Custom Visual Exam Calendar */}
            <section className="xl:col-span-8 rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#132337]/10">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                    Entrance Examination Scheduler
                  </p>
                  <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                    Select Your Exam Date
                  </h2>
                  <p className="mt-1 text-xs text-[#132337]/65">
                    Highlighted dates are official JDJS University examination
                    dates. Pick a date &amp; time, then click{" "}
                    <strong>Set Date</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowDatePanel((prev) => !prev)}
                    className="rounded-md border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] transition-colors cursor-pointer"
                  >
                    {showDatePanel ? "Hide Date Details" : "Show the Date"}
                  </button>
                  <button
                    type="button"
                    onClick={handleSetDate}
                    className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Set Date
                  </button>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Custom Visual Calendar Grid */}
                <div className="lg:col-span-7 rounded-xl border border-[#132337]/15 p-5 bg-[#f9fafb]">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-serif text-xl font-semibold text-[#132337]">
                      {currentMonth.label}
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {EXAM_MONTHS.map((m, idx) => (
                        <button
                          key={m.label}
                          type="button"
                          onClick={() => handleMonthChange(idx)}
                          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            monthIdx === idx
                              ? "bg-[#132337] text-white"
                              : "bg-white text-[#132337] border border-[#132337]/15 hover:bg-[#132337]/5"
                          }`}
                        >
                          {m.label.split(" ")[0]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-7 text-center text-[11px] font-bold uppercase tracking-wider text-[#132337]/55 mb-2">
                    {WEEKDAYS.map((day) => (
                      <div key={day} className="py-1.5">
                        {day}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {leadingBlanks.map((_, i) => (
                      <div key={`blank-${i}`} className="h-11 rounded-lg" />
                    ))}
                    {monthDays.map((day) => {
                      const isAvailable =
                        currentMonth.availableDays.includes(day);
                      const isSelected = selectedDay === day && isAvailable;
                      return (
                        <button
                          key={day}
                          type="button"
                          disabled={!isAvailable}
                          onClick={() => setSelectedDay(day)}
                          className={`h-11 rounded-lg text-xs font-semibold flex flex-col items-center justify-center transition-all ${
                            isSelected
                              ? "bg-[#132337] text-white ring-2 ring-[#d4a037] shadow-sm cursor-pointer"
                              : isAvailable
                              ? "bg-[#d4a037]/20 text-[#132337] border border-[#d4a037] hover:bg-[#d4a037] hover:text-[#0c1826] cursor-pointer"
                              : "bg-white text-[#132337]/35 border border-transparent cursor-not-allowed"
                          }`}
                        >
                          <span>{day}</span>
                          {isAvailable && (
                            <span
                              className={`h-1 w-1 rounded-full mt-0.5 ${
                                isSelected ? "bg-[#d4a037]" : "bg-[#132337]"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#132337]/10 flex flex-wrap items-center gap-4 text-[11px] text-[#132337]/70">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-[#d4a037]/30 border border-[#d4a037]" />
                      Available Exam Date
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded bg-[#132337] ring-1 ring-[#d4a037]" />
                      Selected Date
                    </span>
                  </div>
                </div>

                {/* Time Slot + Show the Date Panel */}
                <div className="lg:col-span-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#132337] mb-2">
                      Choose Exam Time Slot
                    </label>
                    <div className="space-y-2">
                      {EXAM_TIME_SLOTS.map((slot) => (
                        <label
                          key={slot}
                          className={`flex items-center gap-3 rounded-lg border p-3 text-xs font-medium cursor-pointer transition-colors ${
                            selectedTime === slot
                              ? "border-[#132337] bg-[#132337]/5 text-[#132337]"
                              : "border-[#132337]/15 bg-white text-[#132337]/75"
                          }`}
                        >
                          <input
                            type="radio"
                            name="examTime"
                            checked={selectedTime === slot}
                            onChange={() => setSelectedTime(slot)}
                          />
                          <span>{slot}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {showDatePanel && (
                    <div className="rounded-xl bg-[#132337] text-white p-5 space-y-2.5 border-l-4 border-[#d4a037]">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-semibold">
                        {confirmedSchedule
                          ? "Confirmed Exam Schedule"
                          : "Selected Exam Preview"}
                      </p>
                      <p className="font-serif text-lg font-semibold">
                        {confirmedSchedule
                          ? confirmedSchedule.dateLabel
                          : `Saturday, ${currentMonth.label.split(" ")[0]} ${selectedDay}, ${currentMonth.year}`}
                      </p>
                      <p className="text-xs text-white/85">
                        Time:{" "}
                        <span className="font-semibold">
                          {confirmedSchedule
                            ? confirmedSchedule.time
                            : selectedTime}
                        </span>
                      </p>
                      <p className="text-xs text-white/75">
                        Venue: JDJS University Main Campus – Testing Hall A
                      </p>

                      <div className="pt-2.5 border-t border-white/15">
                        <p className="text-[11px] text-white/65 mb-1.5">
                          Available Dates in {currentMonth.label}:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {currentMonth.availableDays.map((d) => (
                            <span
                              key={d}
                              className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-medium text-[#d4a037]"
                            >
                              {currentMonth.label.split(" ")[0]} {d},{" "}
                              {currentMonth.year}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Right Sidebar Info Column: Application Info, Tool Guide & College Highlights/Ads */}
            <aside className="xl:col-span-4 space-y-5">
              {/* Applicant Information Card */}
              <div className="rounded-2xl bg-white p-5 border border-[#132337]/10 shadow-xs space-y-3">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-bold">
                  Application Summary
                </p>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-2 pb-2 border-b border-[#132337]/10">
                    <span className="text-[#132337]/60">Degree Program</span>
                    <span className="font-semibold text-right">
                      {user.program}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pb-2 border-b border-[#132337]/10">
                    <span className="text-[#132337]/60">Intake Term</span>
                    <span className="font-semibold text-right">
                      {user.intake}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pb-2 border-b border-[#132337]/10">
                    <span className="text-[#132337]/60">Status</span>
                    <span className="font-semibold text-emerald-700 text-right">
                      For Registrar Verification
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#132337]/60">Exam Date</span>
                    <span className="font-semibold text-right">
                      {confirmedSchedule
                        ? confirmedSchedule.dateLabel
                        : "Pending Selection"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Exam Day Tool Guide */}
              <div className="rounded-2xl bg-white p-5 border border-[#132337]/10 shadow-xs">
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-bold">
                  Applicant Tool Guide
                </p>
                <h3 className="mt-1 font-serif text-lg font-semibold text-[#132337]">
                  What to Bring on Exam Day
                </h3>
                <ul className="mt-3 space-y-2 text-xs text-[#132337]/80">
                  <li>• Printed JDJS Exam Permit &amp; Valid School ID</li>
                  <li>• Two (2) #2 Lead Pencils &amp; Eraser</li>
                  <li>• Arrive 30 minutes before your selected time slot</li>
                  <li>• Smart casual or Senior High School uniform</li>
                </ul>
              </div>

              {/* College Spotlight / Campus Ad 1 */}
              <div className="rounded-2xl overflow-hidden bg-[#132337] text-white shadow-sm border border-[#132337]/10">
                <div className="relative h-36 w-full">
                  <Image
                    src="/Collaborative University Robotics Lab.png"
                    alt="JDJS University Robotics & Computing Labs"
                    fill
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#132337] via-[#132337]/30 to-transparent" />
                  <span className="absolute top-3 left-3 rounded-full bg-[#d4a037] text-[#0c1826] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                    College Spotlight
                  </span>
                </div>
                <div className="p-4">
                  <h3 className="font-serif text-base font-semibold">
                    College of Computing &amp; Robotics
                  </h3>
                  <p className="mt-1 text-xs text-white/75 leading-relaxed">
                    Hands-on hardware labs, AI research mentorship, and industry
                    capstone projects starting Year 1.
                  </p>
                </div>
              </div>

              {/* College Spotlight / Scholarship Ad 2 */}
              <div className="rounded-2xl overflow-hidden bg-white shadow-xs border border-[#132337]/10">
                <div className="relative h-32 w-full">
                  <Image
                    src="/ChatGPT Image Nov 27, 2026, 05_24_50 PM.png"
                    alt="JDJS University Merit Scholarships"
                    fill
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                  <span className="absolute bottom-2.5 left-3 text-xs font-semibold text-white">
                    AY 2027–2028 Merit Scholarships
                  </span>
                </div>
                <div className="p-4">
                  <p className="text-xs text-[#132337]/75 leading-relaxed">
                    Top entrance examinees qualify for up to{" "}
                    <strong className="text-[#132337]">
                      100% Tuition &amp; Miscellaneous Grants
                    </strong>{" "}
                    at JDJS University.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </main>
      </div>
    </div>
  );
}
