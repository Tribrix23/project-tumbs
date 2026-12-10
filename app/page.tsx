"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useNavigationLoader } from "@/app/components/NavigationProvider";
import { HangingBanner } from "@/app/components/HangingBanner";
import {
  DEFAULT_EXAM_MONTHS,
  DEFAULT_EXAM_SESSIONS,
  type ExamMonth,
  type ExamSessionConfig,
} from "@/lib/db";
import { COURSE_GPA_REQUIREMENTS } from "@/lib/admission-test";




const HERO_SLIDES = [
  {
    badge: "JDJS University Admissions",
    title: "Ongoing Applications for AY 2027–2028",
    subtitle:
      "JDJS University is welcoming driven students ready to learn, innovate, and lead together across our undergraduate college programs.",
    image: "/Students Collaborate at JDJS University.png",
    alt: "Students collaborating on the lawn at JDJS University",
  },
  {
    badge: "Main Campus & Facilities",
    title: "Purpose-Built for Academic Excellence",
    subtitle:
      "Experience modern lecture halls, collaborative open courtyards, and a supportive campus community.",
    image: "/905568183_29844322288492740_1524157543482741916_n.jpg",
    alt: "JDJS University main campus entrance",
  },
  {
    badge: "Robotics & Engineering",
    title: "Hands-On Innovation & Research Labs",
    subtitle:
      "Work alongside faculty mentors in state-of-the-art robotics, computing, and engineering laboratories.",
    image: "/Collaborative University Robotics Lab.png",
    alt: "Students and professor in the JDJS University robotics lab",
  },
  {
    badge: "Scholarships & Student Life",
    title: "Learn. Grow. Achieve. Together.",
    subtitle:
      "Merit scholarships, active student organizations, and lifelong friendships await at JDJS University.",
    image: "/Campus Friends Sharing a Laugh.png",
    alt: "JDJS University students smiling together on campus",
  },
];

const HIGHLIGHTS = [
  {
    title: "Scholarships & Honors",
    description:
      "Merit-based financial aid and faculty mentorship empowering driven scholars.",
    image: "/ChatGPT Image Nov 27, 2026, 05_24_50 PM.png",
    alt: "JDJS University students collaborating outdoors with books and laptops",
  },
  {
    title: "JDJS Main Campus",
    description:
      "Modern academic halls, tree-lined walkways, and welcoming open courtyards.",
    image: "/905568183_29844322288492740_1524157543482741916_n.jpg",
    alt: "JDJS University main campus entrance gate and building facade",
  },
  {
    title: "Campus Life",
    description:
      "Build lifelong friendships inside a vibrant, supportive student community.",
    image: "/Campus Friends Sharing a Laugh.png",
    alt: "Four JDJS University students smiling and laughing together on the lawn",
  },
];

const RESEARCH_CARDS = [
  {
    title: "Robotics & Engineering Labs",
    description:
      "Hands-on prototyping, autonomous systems, and faculty-guided hardware research.",
    image: "/Collaborative University Robotics Lab.png",
    alt: "Professor mentoring JDJS University students in the robotics laboratory",
  },
  {
    title: "Innovation & Venture Studio",
    description:
      "From market validation and analysis to working prototypes and final pitches.",
    image: "/ChatGPT Image Nov 27, 2026, 05_25_00 PM.png",
    alt: "JDJS University students planning a project together in front of a whiteboard",
  },
  {
    title: "Collaborative Study Commons",
    description:
      "Spaces built for interdisciplinary inquiry, peer dialogue, and shared discovery.",
    image: "/Students Collaborate at JDJS University.png",
    alt: "JDJS University students collaborating on campus lawn in front of the main building",
  },
];

export default function Home() {
  const { navigateTo, isNavigating } = useNavigationLoader();
  const [heroSlide, setHeroSlide] = useState(0);
  const [openMenu, setOpenMenu] = useState<"calendar" | "programs" | null>(
    null
  );
  const [examMonths, setExamMonths] =
    useState<ExamMonth[]>(DEFAULT_EXAM_MONTHS);
  const [calMonthIdx, setCalMonthIdx] = useState(0);
  const [courseSchedules, setCourseSchedules] = useState<
    Array<{
      facultyEmail: string | null;
      examMonths: ExamMonth[];
      sessions: ExamSessionConfig | null;
    }>
  >([]);
  const [isSwitchingCalMonth, setIsSwitchingCalMonth] = useState(false);
  const calMonthSwitchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [selectedCalDay, setSelectedCalDay] = useState<number>(
    DEFAULT_EXAM_MONTHS[0].availableDays[0] ?? 10
  );
  const [sessions, setSessions] = useState<ExamSessionConfig>(
    DEFAULT_EXAM_SESSIONS
  );
  const [appWindow, setAppWindow] = useState({
    start: "2026-10-01",
    end: "2027-07-31",
    scholarshipDeadline: "2027-04-30",
    docsCutoff: "2027-06-15",
  });
  const [degreeGroups, setDegreeGroups] = useState<
    Array<{ college: string; programs: string[] }>
  >([]);
  const [isLoadingCourses, setIsLoadingCourses] = useState(true);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const rawMonths = localStorage.getItem("jdjs_exam_months");
      if (rawMonths) {
        try {
          const parsed = JSON.parse(rawMonths) as ExamMonth[];
          if (parsed.length > 0) {
            setExamMonths(parsed);
            if (parsed[0].availableDays[0]) {
              setSelectedCalDay(parsed[0].availableDays[0]);
            }
          }
        } catch {
          // fallback
        }
      }
      const rawSessions = localStorage.getItem("jdjs_exam_sessions");
      if (rawSessions) {
        try {
          setSessions(JSON.parse(rawSessions) as ExamSessionConfig);
        } catch {
          // fallback
        }
      }
      const rawAppDates = localStorage.getItem("jdjs_app_dates");
      if (rawAppDates) {
        try {
          const parsed = JSON.parse(rawAppDates) as Record<string, string>;
          setAppWindow((prev) => ({
            start: parsed.start || prev.start,
            end: parsed.end || prev.end,
            scholarshipDeadline:
              parsed.scholarshipDeadline || prev.scholarshipDeadline,
            docsCutoff: parsed.docsCutoff || prev.docsCutoff,
          }));
        } catch {
          // fallback
        }
      }

      // Hydrate live exam settings & courses from Supabase
      fetch("/api/exam-settings", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            examMonths?: ExamMonth[] | null;
            sessions?: ExamSessionConfig | null;
            appDates?: Record<string, string> | null;
            courseSchedules?: Array<{
              facultyEmail: string | null;
              examMonths: ExamMonth[];
              sessions: ExamSessionConfig | null;
            }>;
          };
          if (Array.isArray(json.courseSchedules)) {
            setCourseSchedules(json.courseSchedules);
          }
          if (Array.isArray(json.examMonths) && json.examMonths.length > 0) {
            setExamMonths(json.examMonths);
            if (json.examMonths[0]?.availableDays[0]) {
              setSelectedCalDay(json.examMonths[0].availableDays[0]);
            }
          }
          if (json.sessions) {
            setSessions(json.sessions);
          }
          if (json.appDates) {
            setAppWindow((prev) => ({
              start: json.appDates?.start || prev.start,
              end: json.appDates?.end || prev.end,
              scholarshipDeadline:
                json.appDates?.scholarshipDeadline || prev.scholarshipDeadline,
              docsCutoff: json.appDates?.docsCutoff || prev.docsCutoff,
            }));
          }
        })
        .catch(() => {});

      fetch("/api/courses", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            courses?: Array<{ id: string; name: string; college?: string | null }>;
          };
          if (Array.isArray(json.courses)) {
            const grouped = new Map<string, string[]>();
            for (const c of json.courses) {
              const col = c.college?.trim() || "Degree Programs";
              const list = grouped.get(col) ?? [];
              list.push(c.name);
              grouped.set(col, list);
            }
            setDegreeGroups(
              Array.from(grouped.entries()).map(([college, programs]) => ({
                college,
                programs,
              }))
            );
          }
        })
        .catch(() => {})
        .finally(() => {
          setIsLoadingCourses(false);
        });
    });

    const timer = setInterval(() => {
      setHeroSlide((prev) => (prev === HERO_SLIDES.length - 1 ? 0 : prev + 1));
    }, 5000);
    return () => {
      cancelAnimationFrame(rafId);
      clearInterval(timer);
    };
  }, []);

  const currentCalMonth = examMonths[calMonthIdx] ?? examMonths[0];
  const activeDaySessions =
    currentCalMonth.dateSessions?.[selectedCalDay] ?? sessions;
  const sessionSummary = [
    activeDaySessions.morningEnabled
      ? `Morning: ${activeDaySessions.morningTime}`
      : null,
    activeDaySessions.afternoonEnabled
      ? `Afternoon: ${activeDaySessions.afternoonTime}`
      : null,
  ]
    .filter(Boolean)
    .join(" • ");

  const navigateWithLoader = (href: string, label: string) => {
    navigateTo(href, label);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#132337] overflow-x-clip">
      {/* Top Utility Bar with Smooth Wide Hover Dropdowns */}
      <div
        className="relative z-50 bg-[#132337] text-white/90 text-xs border-b border-white/10"
        onMouseLeave={() => setOpenMenu(null)}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-9 flex items-center justify-between">
          <div className="flex items-center gap-5 h-full">
            <a
              href="#campus-life"
              onMouseEnter={() => setOpenMenu(null)}
              className="hover:text-[#d4a037] transition-colors"
            >
              Campus Life
            </a>
            <button
              type="button"
              onMouseEnter={() => setOpenMenu("calendar")}
              onClick={() =>
                setOpenMenu((prev) =>
                  prev === "calendar" ? null : "calendar"
                )
              }
              className={`h-full flex items-center gap-1 transition-colors cursor-pointer ${
                openMenu === "calendar"
                  ? "text-[#d4a037] font-semibold"
                  : "hover:text-[#d4a037]"
              }`}
            >
              <span>Academic Calendar</span>
              <span className="text-[10px]">▾</span>
            </button>
            <button
              type="button"
              onMouseEnter={() => setOpenMenu("programs")}
              onClick={() =>
                setOpenMenu((prev) =>
                  prev === "programs" ? null : "programs"
                )
              }
              className={`hidden sm:flex h-full items-center gap-1 transition-colors cursor-pointer ${
                openMenu === "programs"
                  ? "text-[#d4a037] font-semibold"
                  : "hover:text-[#d4a037]"
              }`}
            >
              <span>Degree Programs</span>
              <span className="text-[10px]">▾</span>
            </button>
          </div>
          <div className="flex items-center gap-5 h-full">
            <a
              href="/login"
              onMouseEnter={() => setOpenMenu(null)}
              onClick={(e) => {
                e.preventDefault();
                navigateWithLoader("/login", "Opening Student Login...");
              }}
              className="hover:text-[#d4a037] transition-colors"
            >
              Students
            </a>
            <a
              href="/faculty/login"
              onMouseEnter={() => setOpenMenu(null)}
              onClick={(e) => {
                e.preventDefault();
                navigateWithLoader("/faculty/login", "Opening Faculty Admin...");
              }}
              className="hover:text-[#d4a037] transition-colors"
            >
              Faculty Admin
            </a>
            <a
              href="/apply"
              onMouseEnter={() => setOpenMenu(null)}
              onClick={(e) => {
                e.preventDefault();
                navigateWithLoader("/apply", "Opening JDJS Admissions...");
              }}
              className="text-[#d4a037] font-medium hover:underline"
            >
              Apply here
            </a>
          </div>
        </div>

        {/* Wide Smooth Dropdown Panel */}
        <div
          className={`absolute left-0 right-0 top-full bg-white text-[#132337] shadow-2xl border-b border-[#132337]/15 transition-all duration-300 ease-out origin-top ${
            openMenu
              ? "opacity-100 translate-y-0 pointer-events-auto"
              : "opacity-0 -translate-y-2 pointer-events-none"
          }`}
        >
          {openMenu === "programs" && (
            <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-[#132337]/10">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4a037] font-bold">
                    Academic Offerings • AY 2027–2028
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                    Undergraduate Degree Programs
                  </h2>
                </div>
                <a
                  href="/apply"
                  onClick={(e) => {
                    e.preventDefault();
                    setOpenMenu(null);
                    navigateWithLoader("/apply", "Opening JDJS Admissions...");
                  }}
                  className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white px-4 py-2 text-xs font-semibold transition-colors"
                >
                  Apply for a Program ›
                </a>
              </div>

              {isLoadingCourses ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 animate-pulse">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="space-y-3">
                      <div className="h-3 w-40 rounded bg-[#132337]/10" />
                      <div className="h-8 w-full rounded bg-[#132337]/10" />
                      <div className="h-8 w-5/6 rounded bg-[#132337]/10" />
                    </div>
                  ))}
                </div>
              ) : degreeGroups.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {degreeGroups.map((group) => (
                    <div key={group.college}>
                      <h3 className="text-xs uppercase tracking-[0.15em] font-bold text-[#132337]/65 mb-3">
                        {group.college}
                      </h3>
                      <ul className="space-y-2.5">
                        {group.programs.map((prog) => (
                          <li key={prog}>
                            <a
                              href={`/apply?program=${encodeURIComponent(prog)}`}
                              onClick={(e) => {
                                e.preventDefault();
                                setOpenMenu(null);
                                navigateWithLoader(
                                  `/apply?program=${encodeURIComponent(prog)}`,
                                  "Opening JDJS Admissions..."
                                );
                              }}
                              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-[#132337] hover:bg-[#f4f6f9] hover:text-[#0c1826] transition-colors"
                            >
                              <span>{prog}</span>
                              <span className="text-xs text-[#d4a037]">→</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#132337]/60">
                  No active degree programs found in the database yet.
                </p>
              )}
            </div>
          )}

          {openMenu === "calendar" && (
            <div className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Left Side: Live Synced Visual Calendar */}
                <div className="lg:col-span-6 rounded-xl border border-[#132337]/15 p-5 bg-[#f9fafb]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="font-serif text-xl font-semibold text-[#132337]">
                      {currentCalMonth.label} — Official Exam Dates
                    </h3>
                    <div className="flex flex-wrap items-center gap-1">
                      {examMonths.map((m, idx) => (
                        <button
                          key={m.label}
                          type="button"
                          onClick={() => {
                            if (calMonthSwitchTimerRef.current) {
                              clearTimeout(calMonthSwitchTimerRef.current);
                            }
                            setIsSwitchingCalMonth(true);
                            setCalMonthIdx(idx);
                            if (m.availableDays[0]) {
                              setSelectedCalDay(m.availableDays[0]);
                            }
                            calMonthSwitchTimerRef.current = setTimeout(() => {
                              setIsSwitchingCalMonth(false);
                            }, 180);
                          }}
                          className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            calMonthIdx === idx
                              ? "bg-[#132337] text-white"
                              : "bg-white text-[#132337] border border-[#132337]/15 hover:bg-[#132337]/5"
                          }`}
                        >
                          {m.label.split(" ")[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-7 text-center text-[11px] font-bold uppercase text-[#132337]/50 mb-2">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                      (d) => (
                        <div key={d} className="py-1">
                          {d}
                        </div>
                      )
                    )}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: currentCalMonth.startDayOfWeek }).map(
                      (_, i) => (
                        <div key={`b-${i}`} className="h-10" />
                      )
                    )}
                    {isSwitchingCalMonth
                      ? Array.from(
                          { length: currentCalMonth.daysInMonth },
                          (_, i) => i + 1
                        ).map((day) => (
                          <div
                            key={`skel-${day}`}
                            className="h-10 rounded-lg bg-[#132337]/10 animate-pulse"
                          />
                        ))
                      : Array.from(
                          { length: currentCalMonth.daysInMonth },
                          (_, i) => i + 1
                        ).map((day) => {
                      const isExamDay =
                        currentCalMonth.availableDays.includes(day);
                      const courseEntriesForDay = courseSchedules.filter((cs) =>
                        cs.examMonths.some(
                          (m) =>
                            m.year === currentCalMonth.year &&
                            m.monthIndex === currentCalMonth.monthIndex &&
                            Array.isArray(m.availableDays) &&
                            m.availableDays.includes(day)
                        )
                      );
                      const isCourseExamDay = courseEntriesForDay.length > 0;
                      const isInteractiveDay = isExamDay || isCourseExamDay;
                      const isSelected =
                        selectedCalDay === day && isInteractiveDay;
                      return (
                        <button
                          key={day}
                          type="button"
                          onMouseEnter={() => {
                            if (isInteractiveDay) setSelectedCalDay(day);
                          }}
                          onClick={() => {
                            if (isInteractiveDay) setSelectedCalDay(day);
                          }}
                          className={`h-10 rounded-lg text-xs font-semibold flex flex-col items-center justify-center transition-all ${
                            isSelected
                              ? "bg-[#132337] text-white ring-2 ring-[#d4a037] cursor-pointer"
                              : isInteractiveDay
                              ? "bg-[#d4a037]/25 text-[#132337] border border-[#d4a037] hover:bg-[#d4a037] cursor-pointer"
                              : "bg-white text-[#132337]/40 cursor-default"
                          }`}
                        >
                          <span>{day}</span>
                          {isInteractiveDay && (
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
                </div>

                {/* Right Side: Live Info Based on Selected Calendar Date & Admin Settings */}
                <div className="lg:col-span-6 space-y-4">
                  {currentCalMonth.availableDays.length > 0 &&
                  currentCalMonth.availableDays.includes(selectedCalDay) ? (
                    <div className="rounded-xl bg-[#132337] text-white p-6 border-l-4 border-[#d4a037]">
                      <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                        {currentCalMonth.label.split(" ")[0]} {selectedCalDay},{" "}
                        {currentCalMonth.year}
                      </p>
                      <h3 className="mt-1 font-serif text-2xl font-semibold">
                        JDJS University Entrance Examination
                      </h3>
                      <p className="mt-2 text-sm text-white/85 leading-relaxed">
                        Official college admission testing date published by the
                        Office of Admissions &amp; Testing.
                      </p>
                      <div className="mt-4 pt-4 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-white/80">
                        <p>
                          <span className="text-white/55 block">
                            Session Schedule
                          </span>
                          {sessionSummary || "Schedule to be announced"}
                        </p>
                        <p>
                          <span className="text-white/55 block">Location</span>
                          JDJS University Main Campus – Testing Hall A
                        </p>
                      </div>
                    </div>
                  ) : (() => {
                    const monthCourseItems = courseSchedules.flatMap((cs) => {
                      const matched = cs.examMonths.find(
                        (m) =>
                          m.year === currentCalMonth.year &&
                          m.monthIndex === currentCalMonth.monthIndex &&
                          Array.isArray(m.availableDays) &&
                          m.availableDays.length > 0
                      );
                      if (!matched) return [];
                      const prefix = (cs.facultyEmail ?? "")
                        .split(".")[0]
                        .toLowerCase();
                      const courseMatch = COURSE_GPA_REQUIREMENTS.find(
                        (c) =>
                          c.id.replace("CRS-", "").toLowerCase() === prefix
                      );
                      return [
                        {
                          label: courseMatch
                            ? `${courseMatch.name} Exam`
                            : "Departmental Course Exam",
                          days: matched.availableDays,
                          sessions: cs.sessions,
                        },
                      ];
                    });
                    if (monthCourseItems.length > 0) {
                      return (
                        <div className="rounded-xl bg-[#132337] text-white p-6 border-l-4 border-[#d4a037] space-y-3">
                          <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                            {currentCalMonth.label} • Course Exam Dates
                          </p>
                          <h3 className="font-serif text-2xl font-semibold">
                            Scheduled Departmental Course Exams
                          </h3>
                          <div className="space-y-2.5 pt-1">
                            {monthCourseItems.map((item, i) => (
                              <div
                                key={`${item.label}-${i}`}
                                className="rounded-lg bg-white/10 p-3 text-xs space-y-1"
                              >
                                <p className="font-semibold text-[#d4a037]">
                                  {item.label}
                                </p>
                                <p className="text-white/90">
                                  Dates:{" "}
                                  <strong>
                                    {item.days
                                      .map(
                                        (d) =>
                                          `${currentCalMonth.label.split(" ")[0]} ${d}, ${currentCalMonth.year}`
                                      )
                                      .join(", ")}
                                  </strong>
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-xl bg-[#132337] text-white p-6 border-l-4 border-[#d4a037]">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                          {currentCalMonth.label}
                        </p>
                        <h3 className="mt-1 font-serif text-2xl font-semibold">
                          No Exam Scheduled
                        </h3>
                        <p className="mt-2 text-sm text-white/80 leading-relaxed">
                          There are currently no official entrance examination
                          dates scheduled for {currentCalMonth.label}. Please
                          check another highlighted month or check back soon.
                        </p>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-lg border border-[#132337]/15 p-3 bg-[#f9fafb]">
                      <span className="text-[#d4a037] font-bold block">
                        Application Period
                      </span>
                      <span className="text-[#132337] font-medium">
                        {appWindow.start} to {appWindow.end}
                      </span>
                    </div>
                    <div className="rounded-lg border border-[#132337]/15 p-3 bg-[#f9fafb]">
                      <span className="text-[#d4a037] font-bold block">
                        Merit Scholarship Deadline
                      </span>
                      <span className="text-[#132337] font-medium">
                        {appWindow.scholarshipDeadline}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Main Navigation Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#132337]/10">
        {/* Interactive Hanging University Banners starting inside the header & overhanging the hero */}
        <div className="hidden lg:block absolute top-1.5 left-3 xl:left-6 origin-top-left lg:scale-70 xl:scale-100 z-50">
          <HangingBanner lines={["LEARN", "GROW", "ACHIEVE", "TOGETHER"]} />
        </div>
        <div className="hidden lg:block absolute top-1.5 right-3 xl:right-6 origin-top-right lg:scale-70 xl:scale-100 z-50">
          <HangingBanner lines={["JDJS", "EST.", "2026", "EXCELLENCE"]} />
        </div>
        {/* Reserve equal space for both banner rods and a gap on each side. */}
        <div className="max-w-7xl lg:w-[calc(100%_-_19rem)] xl:w-[calc(100%_-_28rem)] mx-auto px-4 sm:px-8 lg:px-0 lg:max-w-304 h-16 flex items-center justify-between gap-2 whitespace-nowrap">
          <a href="#" className="flex items-center gap-2 sm:gap-3 group">
            <div className="h-11 w-11 rounded-lg bg-[#162638] p-1 flex items-center justify-center shadow-sm ring-1 ring-[#132337]/15">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest Logo"
                width={40}
                height={40}
                className="h-full w-full object-contain"
                priority
              />
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#132337] leading-none">
                JDJS University
              </span>
              <span className="text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.2em] text-[#132337]/65 mt-0.5">
                Learn • Grow • Achieve
              </span>
            </div>
          </a>

          <div className="flex items-center gap-4 xl:gap-6">
            <nav className="hidden md:flex items-center gap-3 xl:gap-8 text-sm font-medium text-[#132337]/85">
              <a href="#campus-life" className="hover:text-[#132337] transition-colors">
                Academics
              </a>
              <a href="#admissions" className="hover:text-[#132337] transition-colors">
                Admissions
              </a>
              <a href="#research" className="hover:text-[#132337] transition-colors">
                Research
              </a>
              <a href="#campus" className="hover:text-[#132337] transition-colors">
                Campus
              </a>
              <a href="#about" className="hover:text-[#132337] transition-colors">
                About
              </a>
            </nav>
            <Link
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                navigateWithLoader("/login", "Opening Student Login...");
              }}
              className="text-sm font-semibold text-[#132337] border border-[#132337]/25 rounded-md px-2 sm:px-4 py-1.5 hover:bg-[#132337] hover:text-white transition-colors"
            >
              Login ›
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section with Smooth Auto-Slider & Single "Apply Now" Button */}
        <section className="relative w-full flex flex-col bg-[#070d16]">
          <div className="relative w-full min-h-[560px] lg:min-h-[630px] flex items-end overflow-hidden">
            {HERO_SLIDES.map((slide, idx) => (
              <div
                key={slide.title}
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                  heroSlide === idx ? "opacity-100 z-0" : "opacity-0 -z-10"
                }`}
              >
                <Image
                  src={slide.image}
                  alt={slide.alt}
                  fill
                  priority={idx === 0}
                  className="object-cover object-center"
                />
              </div>
            ))}
            <div className="absolute inset-0 z-[1] bg-gradient-to-t from-[#070d16] via-[#0c1826]/45 to-[#0c1826]/20" />

            <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-8 pb-10 pt-28">
              <div className="max-w-2xl">
                <p className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold mb-4">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#d4a037]" />
                  {HERO_SLIDES[heroSlide].badge}
                </p>
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-medium text-white leading-[1.08] tracking-tight transition-all duration-500">
                  {HERO_SLIDES[heroSlide].title}
                </h1>
                <p className="mt-4 text-base sm:text-lg text-white/85 leading-relaxed max-w-xl">
                  {HERO_SLIDES[heroSlide].subtitle}
                </p>

                {/* Only button on the entire landing page */}
                <div className="mt-8">
                  <button
                    type="button"
                    onClick={() =>
                      navigateWithLoader("/apply", "Opening JDJS Admissions...")
                    }
                    disabled={isNavigating}
                    className="inline-flex items-center gap-3 rounded-full bg-[#d4a037] hover:bg-white text-[#0c1826] font-semibold text-sm sm:text-base pl-6 pr-3 py-2.5 shadow-lg shadow-black/25 transition-all duration-200 cursor-pointer disabled:opacity-80"
                  >
                    <span>{isNavigating ? "Loading..." : "Apply Now"}</span>
                    <span className="h-7 w-7 rounded-full bg-[#132337] text-white flex items-center justify-center">
                      {isNavigating ? (
                        <svg
                          className="h-3.5 w-3.5 animate-spin"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2.5}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                          />
                        </svg>
                      ) : (
                        <svg
                          className="h-3.5 w-3.5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2.5}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 12h14m-6-6l6 6-6 6"
                          />
                        </svg>
                      )}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Solid dark separation band below hero with interactive slider dots */}
          <div className="w-full bg-[#070d16] py-5 flex items-center justify-center gap-2.5 border-b border-white/10">
            {HERO_SLIDES.map((_, idx) => (
              <span
                key={idx}
                role="button"
                tabIndex={0}
                aria-label={`Hero slide ${idx + 1}`}
                onClick={() => setHeroSlide(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setHeroSlide(idx);
                }}
                className={`h-2 rounded-full cursor-pointer transition-all duration-300 ${
                  heroSlide === idx
                    ? "w-6 bg-white"
                    : "w-2 border border-white/50 hover:border-white"
                }`}
              />
            ))}
          </div>
        </section>

        {/* Scrollable 3-Column Photo Grid (Directly below hero) */}
        <section id="campus-life" className="w-full bg-[#070d16]">
          <div className="grid grid-cols-1 md:grid-cols-3">
            {HIGHLIGHTS.map((item) => (
              <article
                key={item.title}
                className="group relative h-[380px] sm:h-[440px] overflow-hidden md:border-r border-white/15 last:border-r-0"
              >
                <Image
                  src={item.image}
                  alt={item.alt}
                  fill
                  className="object-cover object-center transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/60" />
                <div className="relative z-10 h-full p-7 sm:p-8 flex flex-col justify-between">
                  <div>
                    <h2 className="font-serif text-2xl sm:text-3xl font-medium text-white tracking-tight drop-shadow-sm">
                      {item.title}
                    </h2>
                    <p className="mt-2 text-sm text-white/90 max-w-xs leading-relaxed drop-shadow-sm">
                      {item.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#d4a037] font-semibold">
                    <span className="h-px w-6 bg-[#d4a037]" />
                    JDJS University
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Full-Width Campus Showcase Banner */}
        <section
          id="campus"
          className="relative w-full min-h-[420px] lg:min-h-[480px] flex items-center overflow-hidden bg-[#132337]"
        >
          <Image
            src="/905568183_29844322288492740_1524157543482741916_n.jpg"
            alt="JDJS University main campus entrance"
            fill
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c1826]/92 via-[#132337]/65 to-[#132337]/25" />

          <div className="relative z-10 max-w-7xl mx-auto w-full px-4 sm:px-8 py-16">
            <div className="max-w-xl">
              <p className="text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold mb-3">
                Learn • Grow • Achieve • Together
              </p>
              <h2 className="font-serif text-3xl sm:text-5xl font-medium text-white tracking-tight">
                Explore our campus
              </h2>
              <p className="mt-3 text-base text-white/85 leading-relaxed">
                Step inside a purpose-built academic environment designed for
                discovery, collaboration, and student well-being.
              </p>

              <div className="mt-7 flex flex-wrap gap-2.5 text-xs font-medium">
                <span className="rounded-full bg-white text-[#132337] px-4 py-1.5">
                  Main Academic Hall
                </span>
                <span className="rounded-full border border-white/40 bg-[#132337]/60 text-white px-4 py-1.5 backdrop-blur-sm">
                  Robotics &amp; Tech Wing
                </span>
                <span className="rounded-full border border-white/40 bg-[#132337]/60 text-white px-4 py-1.5 backdrop-blur-sm">
                  Green Quadrangle
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Research & Innovation Photo Grid */}
        <section id="research" className="bg-white py-20 px-4 sm:px-8">
          <div className="max-w-7xl mx-auto">
            <div className="max-w-2xl mb-12">
              <p className="text-xs uppercase tracking-[0.2em] text-[#132337]/60 font-semibold mb-2">
                Academic Discovery
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-medium text-[#132337] tracking-tight">
                Research &amp; Innovation
              </h2>
              <p className="mt-3 text-base text-[#132337]/75 leading-relaxed">
                At JDJS University, students become co-designers of a
                sustainable, technology-driven future through impactful research.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {RESEARCH_CARDS.map((card) => (
                <article
                  key={card.title}
                  className="group relative h-[360px] rounded-xl overflow-hidden bg-[#132337] shadow-sm ring-1 ring-[#132337]/10"
                >
                  <Image
                    src={card.image}
                    alt={card.alt}
                    fill
                    className="object-cover object-center transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/75" />
                  <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                    <h3 className="font-serif text-2xl font-medium text-white">
                      {card.title}
                    </h3>
                    <p className="text-sm text-white/85 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Admissions Info Section (Scrolled to when Apply Now is clicked) */}
        <section
          id="admissions"
          className="bg-[#f4f6f9] border-t border-[#132337]/10 py-16 px-4 sm:px-8"
        >
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
              <div className="max-w-xl">
                <p className="text-xs uppercase tracking-[0.2em] text-[#132337]/60 font-semibold mb-2">
                  Admissions 2027–2028
                </p>
                <h2 className="font-serif text-3xl font-medium text-[#132337]">
                  Begin Your Journey at JDJS University
                </h2>
                <p className="mt-2 text-sm sm:text-base text-[#132337]/75 leading-relaxed">
                  Applications are open for incoming freshmen, senior high
                  school scholars, and transferees.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1 max-w-2xl">
                <div className="rounded-xl bg-white p-5 border border-[#132337]/10">
                  <span className="text-xs font-bold text-[#d4a037]">01</span>
                  <h3 className="mt-1 font-serif text-lg font-medium text-[#132337]">
                    Submit Credentials
                  </h3>
                  <p className="mt-1 text-xs text-[#132337]/70 leading-relaxed">
                    Prepare academic transcripts and recommendation forms.
                  </p>
                </div>
                <div className="rounded-xl bg-white p-5 border border-[#132337]/10">
                  <span className="text-xs font-bold text-[#d4a037]">02</span>
                  <h3 className="mt-1 font-serif text-lg font-medium text-[#132337]">
                    Assessment
                  </h3>
                  <p className="mt-1 text-xs text-[#132337]/70 leading-relaxed">
                    Complete the JDJS University entrance placement exam.
                  </p>
                </div>
                <div className="rounded-xl bg-white p-5 border border-[#132337]/10">
                  <span className="text-xs font-bold text-[#d4a037]">03</span>
                  <h3 className="mt-1 font-serif text-lg font-medium text-[#132337]">
                    Enrollment
                  </h3>
                  <p className="mt-1 text-xs text-[#132337]/70 leading-relaxed">
                    Confirm your slot and join the incoming class.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer — Deepest Navy */}
      <footer id="about" className="bg-[#0c1826] text-white/80 py-12 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-lg bg-[#162638] p-1 flex items-center justify-center ring-1 ring-white/15">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest"
                width={44}
                height={44}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="font-serif text-xl font-semibold text-white">
                JDJS University
              </p>
              <p className="text-xs text-[#d4a037] tracking-wider uppercase mt-0.5">
                Learn. Grow. Achieve. Together.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs text-white/70">
            <a href="#campus-life" className="hover:text-white transition-colors">
              Campus Life
            </a>
            <a href="#campus" className="hover:text-white transition-colors">
              Main Campus
            </a>
            <a href="#research" className="hover:text-white transition-colors">
              Research Labs
            </a>
            <a href="#admissions" className="hover:text-white transition-colors">
              Admissions
            </a>
          </div>

          <p className="text-xs text-white/50">
            © 2026 JDJS University. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
}
