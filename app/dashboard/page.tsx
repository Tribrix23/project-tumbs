"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  DEFAULT_EXAM_MONTHS,
  DEFAULT_EXAM_SESSIONS,
  HARDCODED_APPLICANTS,
  type ExamMonth,
  type ExamSessionConfig,
  type HardcodedUser,
} from "@/lib/db";
import {
  NotificationBell,
  type NotificationItem,
} from "@/app/components/NotificationBell";
import {
  ADMISSION_RESPONSES_STORAGE_KEY,
  ADMISSION_TESTS_STORAGE_KEY,
  DEFAULT_ADMISSION_TESTS,
  type AdmissionTest,
  type AdmissionTestResponse,
} from "@/lib/admission-test";
import { TestPreviewRunner } from "@/app/faculty/dashboard/components/TestPreviewRunner";

const STUDENT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "s1",
    title: "Application Credentials Submitted",
    message:
      "Your family background, SHS details, and admission documents have been received.",
    timeAgo: "2m ago",
    unread: true,
  },
  {
    id: "s2",
    title: "Select Your Entrance Exam Date",
    message:
      "Official AY 2027–2028 exam dates are now open on your Exam Calendar.",
    timeAgo: "10m ago",
    unread: true,
  },
  {
    id: "s3",
    title: "Email Notification Enabled",
    message:
      "You will receive an email update once the Registrar verifies your records.",
    timeAgo: "1h ago",
    unread: false,
  },
  {
    id: "s4",
    title: "Merit Scholarship Screening",
    message:
      "Top entrance examinees qualify for up to 100% tuition grants.",
    timeAgo: "1d ago",
    unread: false,
  },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const REQUIRED_DOCUMENTS = [
  {
    key: "form138",
    title: "Form 138 (SHS Report Card)",
    description: "Certified copy of Grade 11 & Grade 12 Senior High School grades.",
  },
  {
    key: "form137",
    title: "Form 137 / SF10 (Permanent Record)",
    description: "Official Senior High School Learner's Permanent Academic Record.",
  },
  {
    key: "psa",
    title: "PSA Birth Certificate",
    description: "Clear scanned copy of Philippine Statistics Authority Birth Certificate.",
  },
  {
    key: "goodMoral",
    title: "Certificate of Good Moral Character",
    description: "Issued by your Senior High School Principal or Guidance Office.",
  },
  {
    key: "idPhoto",
    title: "2x2 ID Picture (White Background)",
    description: "Recent formal studio photo in PNG or JPG format.",
  },
  {
    key: "shsDiploma",
    title: "SHS Diploma / Certificate of Graduation",
    description: "Or Certificate of Candidacy for Graduation if currently Grade 12.",
  },
];

export default function DashboardPage() {
  const router = useRouter();
  const credentialsFormRef = useRef<HTMLFormElement>(null);

  const [user, setUser] = useState<HardcodedUser>(HARDCODED_APPLICANTS[0]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "overview" | "calendar" | "online-test" | "credentials"
  >("overview");
  const [toolGuideSlide, setToolGuideSlide] = useState(0);
  const [publishedTests, setPublishedTests] = useState<AdmissionTest[]>([]);
  const [selectedOnlineTest, setSelectedOnlineTest] =
    useState<AdmissionTest | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Calendar state
  const [examMonths, setExamMonths] =
    useState<ExamMonth[]>(DEFAULT_EXAM_MONTHS);
  const [sessions, setSessions] = useState<ExamSessionConfig>(
    DEFAULT_EXAM_SESSIONS
  );
  const [monthIdx, setMonthIdx] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number>(17);
  const [selectedTime, setSelectedTime] = useState<string>(
    `${DEFAULT_EXAM_SESSIONS.morningTime} (Morning Session)`
  );
  const [isVerified, setIsVerified] = useState(false);
  const [confirmedSchedule, setConfirmedSchedule] = useState<{
    dateLabel: string;
    time: string;
  } | null>(null);
  const [showDatePanel, setShowDatePanel] = useState(true);

  // Credentials tab state
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, string>>({});
  const [credentialsSaved, setCredentialsSaved] = useState(false);

  // Load published online tests & track browser network status
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
      try {
        const raw = localStorage.getItem(ADMISSION_TESTS_STORAGE_KEY);
        const list = raw
          ? (JSON.parse(raw) as AdmissionTest[])
          : DEFAULT_ADMISSION_TESTS;
        setPublishedTests(list.filter((t) => t.status === "published"));
      } catch {
        setPublishedTests(
          DEFAULT_ADMISSION_TESTS.filter((t) => t.status === "published")
        );
      }
    });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const stopCameraPreview = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const startCameraPreview = async () => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera preview is not supported in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch {
      setCameraError(
        "Unable to access camera. Please allow camera permission and ensure no other app is using it."
      );
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Logout confirmation modal state
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useEffect(() => {
    const rawUser =
      localStorage.getItem("jdjs_applicant") ||
      sessionStorage.getItem("jdjs_applicant");
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser) as HardcodedUser;
        requestAnimationFrame(() => setUser(parsed));
        const params = new URLSearchParams();
        if (parsed.id) params.set("id", parsed.id);
        if (parsed.email) params.set("email", parsed.email);
        fetch(`/api/portal/me?${params.toString()}`, { cache: "no-store" })
          .then(async (res) => {
            if (res.status === 401 || res.status === 403) {
              localStorage.removeItem("jdjs_applicant");
              sessionStorage.removeItem("jdjs_applicant");
              router.push("/login");
              return;
            }
            if (!res.ok) return;
            const json = (await res.json()) as { user?: HardcodedUser };
            if (json.user) {
              setUser(json.user);
              localStorage.setItem("jdjs_applicant", JSON.stringify(json.user));
              sessionStorage.setItem(
                "jdjs_applicant",
                JSON.stringify(json.user)
              );
            }
          })
          .catch(() => {
            // keep current session on transient network error
          });
      } catch {
        // fallback
      }
    }
    const rafId = requestAnimationFrame(() => {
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
      const rawMonths = localStorage.getItem("jdjs_exam_months");
      if (rawMonths) {
        try {
          const parsed = JSON.parse(rawMonths) as ExamMonth[];
          setExamMonths(parsed);
          if (parsed[0]?.availableDays[0]) {
            setSelectedDay(parsed[0].availableDays[0]);
          }
        } catch {
          // fallback
        }
      }
      const rawSessions = localStorage.getItem("jdjs_exam_sessions");
      if (rawSessions) {
        try {
          const parsed = JSON.parse(rawSessions) as ExamSessionConfig;
          setSessions(parsed);
          if (parsed.morningEnabled) {
            setSelectedTime(`${parsed.morningTime} (Morning Session)`);
          } else if (parsed.afternoonEnabled) {
            setSelectedTime(`${parsed.afternoonTime} (Afternoon Session)`);
          }
        } catch {
          // fallback
        }
      }
      const rawUserForVerify =
        localStorage.getItem("jdjs_applicant") ||
        sessionStorage.getItem("jdjs_applicant");
      const activeEmail = rawUserForVerify
        ? (JSON.parse(rawUserForVerify) as HardcodedUser).email
        : HARDCODED_APPLICANTS[0].email;
      if (localStorage.getItem(`jdjs_verified_${activeEmail}`) === "true") {
        setIsVerified(true);
      }
      const rawSub = localStorage.getItem("jdjs_submission");
      if (rawSub) {
        try {
          const parsed = JSON.parse(rawSub) as {
            uploadedFiles?: Record<string, string>;
          };
          if (parsed.uploadedFiles) {
            setUploadedFiles(parsed.uploadedFiles);
          }
        } catch {
          // ignore
        }
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  const activeTimeSlots: string[] = [];
  if (sessions.morningEnabled) {
    activeTimeSlots.push(`${sessions.morningTime} (Morning Session)`);
  }
  if (sessions.afternoonEnabled) {
    activeTimeSlots.push(`${sessions.afternoonTime} (Afternoon Session)`);
  }

  const currentMonth = examMonths[monthIdx];

  const handleMonthChange = (nextIdx: number) => {
    setMonthIdx(nextIdx);
    setSelectedDay(examMonths[nextIdx].availableDays[0] ?? 1);
  };

  const handleSetDate = () => {
    const dateLabel = `Saturday, ${currentMonth.label.split(" ")[0]} ${selectedDay}, ${currentMonth.year}`;
    const schedule = { dateLabel, time: selectedTime };
    setConfirmedSchedule(schedule);
    setShowDatePanel(true);
    sessionStorage.setItem("jdjs_exam_schedule", JSON.stringify(schedule));
  };

  const confirmLogout = () => {
    localStorage.removeItem("jdjs_applicant");
    sessionStorage.removeItem("jdjs_applicant");
    router.push("/");
  };

  const fillTestCredentials = () => {
    const form = credentialsFormRef.current;
    if (!form) return;
    const sampleTextValues = [
      "Roberto",
      "Reyes",
      "Perez",
      "Civil Engineer",
      "0917 234 5678",
      "123 Mabini St., Brgy. San Isidro, Makati City",
      "Maria",
      "Bautista",
      "Lopez",
      "Public School Teacher",
      "0918 345 6789",
      "123 Mabini St., Brgy. San Isidro, Makati City",
      "2",
      "Maria L. Perez",
      "Mother",
      "0918 555 0192",
      "123 Mabini St., Brgy. San Isidro, Makati City",
      "Manila Science High School",
      "Taft Ave., Ermita, Manila",
      "136542180094",
      "94.25",
      "2027",
      "With High Honors",
    ];
    const inputs = form.querySelectorAll<HTMLInputElement>(
      'input[type="text"], input[type="tel"], input[type="number"]'
    );
    inputs.forEach((input, idx) => {
      if (sampleTextValues[idx] !== undefined) {
        input.value = sampleTextValues[idx];
      }
    });
    const selectDefaults = ["1st", "50k-100k", "science", "STEM"];
    const selects = form.querySelectorAll<HTMLSelectElement>("select");
    selects.forEach((select, idx) => {
      if (selectDefaults[idx]) {
        select.value = selectDefaults[idx];
      }
    });
    setUploadedFiles({
      form138: "Form138_Perez_JohnDavid.pdf",
      form137: "Form137_SF10_Perez.pdf",
      psa: "PSA_BirthCert_Perez.pdf",
      goodMoral: "GoodMoral_ManilaSci.pdf",
      idPhoto: "2x2_ID_Perez.jpg",
      shsDiploma: "SHS_Certification_2027.pdf",
    });
    setCredentialsSaved(false);
  };

  const handleSaveCredentials = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    localStorage.setItem(`jdjs_form_completed_${user.email}`, "true");
    localStorage.setItem(
      "jdjs_submission",
      JSON.stringify({
        submittedAt: new Date().toISOString(),
        documentsCount: Object.keys(uploadedFiles).length,
        uploadedFiles,
      })
    );
    setCredentialsSaved(true);
  };

  const leadingBlanks = Array.from({ length: currentMonth.startDayOfWeek });
  const monthDays = Array.from(
    { length: currentMonth.daysInMonth },
    (_, i) => i + 1
  );

  const renderCalendarSection = () => (
    <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#132337]/10">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
            Entrance Examination Scheduler
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
            Select Your Exam Date
          </h2>
          <p className="mt-1 text-xs text-[#132337]/65">
            Highlighted dates are official JDJS University examination dates.
            Pick a date &amp; time, then click <strong>Set Date</strong>.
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
        <div className="lg:col-span-7 rounded-xl border border-[#132337]/15 p-5 bg-[#f9fafb]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-serif text-xl font-semibold text-[#132337]">
              {currentMonth.label}
            </h3>
            <div className="flex items-center gap-1.5">
              {examMonths.map((m, idx) => (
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
              const isAvailable = currentMonth.availableDays.includes(day);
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

        <div className="lg:col-span-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#132337] mb-2">
              Choose Exam Time Slot
            </label>
            <div className="space-y-2">
              {activeTimeSlots.map((slot) => (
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
                  {confirmedSchedule ? confirmedSchedule.time : selectedTime}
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
                      {currentMonth.label.split(" ")[0]} {d}, {currentMonth.year}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f4f6f9] text-[#132337]">
      {/* Confirm Logout Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/70 backdrop-blur-xs px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-[#132337]/15">
            <h2 className="font-serif text-xl font-semibold text-[#132337]">
              Confirm Logout
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#132337]/75 leading-relaxed">
              Are you sure you want to log out of your JDJS University applicant
              session?
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="rounded-md border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmLogout}
                className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
              >
                Confirm Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Fixed-Height Sidebar */}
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

          <div className="p-6 border-b border-white/10 bg-[#0c1826]/60">
            <p className="text-[10px] uppercase tracking-[0.18em] text-white/50">
              Applicant
            </p>
            <p className="mt-1 font-serif text-lg font-semibold text-white">
              {user.firstName} {user.middleName} {user.lastName}
            </p>
            <p className="mt-1 text-xs text-[#d4a037]">{user.program}</p>
          </div>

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
              onClick={() => setActiveTab("online-test")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "online-test"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Online Examination
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("credentials")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "credentials"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Edit Credentials &amp; Docs
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 w-full lg:w-72">
          <button
            type="button"
            onClick={() => setShowLogoutConfirm(true)}
            className="w-full rounded-lg border border-white/20 py-2 text-xs font-semibold text-white hover:bg-white hover:text-[#132337] transition-colors cursor-pointer"
          >
            Log Out
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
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
            <NotificationBell items={STUDENT_NOTIFICATIONS} />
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

        {/* Tab-Specific Content */}
        <main className="flex-1 p-6 sm:p-8 max-w-7xl mx-auto w-full space-y-6">
          {activeTab === "overview" && (
            <>
              <div className="rounded-2xl bg-[#132337] text-white p-5 sm:p-6 shadow-md border-l-4 border-[#d4a037] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                    Submission Complete
                  </p>
                  <h1 className="mt-1 font-serif text-xl sm:text-2xl font-semibold">
                    Thank you, {user.firstName}! Your application is under
                    review.
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-white/80">
                    When your submission is verified by the Office of
                    Admissions, you will be notified via email at{" "}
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

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-8">{renderCalendarSection()}</div>

                <aside className="xl:col-span-4 space-y-5">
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
                          {isVerified
                            ? "Verified & Approved"
                            : "For Registrar Verification"}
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

                  <div className="rounded-2xl bg-white p-5 border border-[#132337]/10 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-bold">
                        Applicant Tool Guide
                      </p>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setToolGuideSlide((prev) => (prev === 0 ? 1 : 0))
                          }
                          aria-label="Previous tool guide slide"
                          className="h-6 w-6 rounded-md border border-[#132337]/15 text-xs text-[#132337] hover:bg-[#f4f6f9] flex items-center justify-center cursor-pointer"
                        >
                          &lsaquo;
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setToolGuideSlide((prev) => (prev === 1 ? 0 : 1))
                          }
                          aria-label="Next tool guide slide"
                          className="h-6 w-6 rounded-md border border-[#132337]/15 text-xs text-[#132337] hover:bg-[#f4f6f9] flex items-center justify-center cursor-pointer"
                        >
                          &rsaquo;
                        </button>
                      </div>
                    </div>

                    <div className="mt-1 overflow-hidden">
                      <div
                        className="flex transition-transform duration-300 ease-out"
                        style={{
                          transform: `translateX(-${toolGuideSlide * 100}%)`,
                        }}
                      >
                        <div className="w-full shrink-0">
                          <h3 className="font-serif text-lg font-semibold text-[#132337]">
                            What to Bring on Exam Day
                          </h3>
                          <ul className="mt-3 space-y-2 text-xs text-[#132337]/80">
                            <li>
                              • Printed JDJS Exam Permit &amp; Valid School ID
                            </li>
                            <li>• Two (2) #2 Lead Pencils &amp; Eraser</li>
                            <li>
                              • Arrive 30 minutes before your selected time slot
                            </li>
                            <li>• Smart casual or Senior High School uniform</li>
                          </ul>
                        </div>

                        <div className="w-full shrink-0">
                          <h3 className="font-serif text-lg font-semibold text-[#132337]">
                            Online Exam Requirements
                          </h3>
                          <ul className="mt-3 space-y-2 text-xs text-[#132337]/80">
                            <li>
                              •{" "}
                              <strong>
                                Clear Camera &amp; Proper Lighting:
                              </strong>{" "}
                              Keep your face clearly visible — not too
                              bright/backlit and not too dark
                            </li>
                            <li>
                              • <strong>Good Network Connection:</strong> Stable
                              Wi-Fi or wired internet so your timer and answers
                              stay synced
                            </li>
                            <li>
                              •{" "}
                              <strong>Working Webcam &amp; Microphone:</strong>{" "}
                              Enable browser camera &amp; mic access before
                              starting
                            </li>
                            <li>
                              • <strong>Quiet, Private Space:</strong> Take the
                              test alone with your Valid ID ready and keep your
                              device charged
                            </li>
                            <li>
                              • <strong>Stay on Exam Tab:</strong> Do not switch
                              tabs or open other apps while taking the test
                            </li>
                          </ul>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-center gap-1.5">
                      {[0, 1].map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setToolGuideSlide(idx)}
                          aria-label={`Tool guide slide ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            toolGuideSlide === idx
                              ? "w-5 bg-[#132337]"
                              : "w-1.5 bg-[#132337]/25 hover:bg-[#132337]/45"
                          }`}
                        />
                      ))}
                    </div>
                  </div>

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
                        Hands-on hardware labs, AI research mentorship, and
                        industry capstone projects starting Year 1.
                      </p>
                    </div>
                  </div>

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
            </>
          )}

          {activeTab === "calendar" && (
            <div className="max-w-5xl mx-auto">{renderCalendarSection()}</div>
          )}

          {activeTab === "online-test" && (
            <div className="max-w-5xl mx-auto space-y-6">
              {selectedOnlineTest ? (
                <TestPreviewRunner
                  test={selectedOnlineTest}
                  onSubmitResponse={(resp: AdmissionTestResponse) => {
                    try {
                      const raw = localStorage.getItem(
                        ADMISSION_RESPONSES_STORAGE_KEY
                      );
                      const existing = raw
                        ? (JSON.parse(raw) as AdmissionTestResponse[])
                        : [];
                      const applicantFullName = [
                        user.firstName,
                        user.middleName,
                        user.lastName,
                      ]
                        .filter(Boolean)
                        .join(" ");
                      const enriched: AdmissionTestResponse = {
                        ...resp,
                        applicantName:
                          applicantFullName || resp.applicantName,
                        applicantEmail: user.email || resp.applicantEmail,
                      };
                      localStorage.setItem(
                        ADMISSION_RESPONSES_STORAGE_KEY,
                        JSON.stringify([enriched, ...existing])
                      );
                    } catch {
                      // ignore storage error
                    }
                  }}
                  onExitPreview={() => setSelectedOnlineTest(null)}
                />
              ) : (
                <>
                  {/* Online Exam Tool Guide & Readiness Check */}
                  <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-xs border border-[#132337]/10">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-bold">
                          Applicant Tool Guide &bull; Online Examination
                        </p>
                        <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                          Before You Take the Online Test
                        </h2>
                        <p className="mt-1 text-xs text-[#132337]/65">
                          Make sure your camera, lighting, and internet
                          connection meet the requirements below before starting.
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
                          isOnline
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-red-50 text-red-700 border-red-200"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isOnline ? "bg-emerald-500" : "bg-red-500"
                          }`}
                        />
                        {isOnline
                          ? "Network Connected"
                          : "Offline — Check Connection"}
                      </span>
                    </div>

                    <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-xl bg-[#f4f6f9] p-4 border border-[#132337]/10 space-y-2.5 text-xs text-[#132337]/85">
                        <p className="font-bold text-sm text-[#132337]">
                          Online Exam Checklist
                        </p>
                        <p>
                          • <strong>Clear Camera &amp; Lighting:</strong> Sit in
                          a well-lit area. Avoid sitting with a bright window
                          behind you (too bright/backlit) or in a dim room (too
                          dark) so your face stays clearly visible.
                        </p>
                        <p>
                          • <strong>Good Network Connection:</strong> Use a
                          reliable Wi-Fi or wired connection and avoid
                          downloads/streaming during the exam.
                        </p>
                        <p>
                          • <strong>Quiet, Distraction-Free Room:</strong> Make
                          sure no one else is in the room and keep your Valid ID
                          ready.
                        </p>
                        <p>
                          • <strong>Device &amp; Browser Readiness:</strong> Keep
                          your laptop/device plugged in and stay on the exam tab
                          until you submit.
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#f4f6f9] p-4 border border-[#132337]/10 flex flex-col justify-between gap-3">
                        <div>
                          <p className="font-bold text-sm text-[#132337]">
                            Camera &amp; Lighting Check
                          </p>
                          <p className="mt-0.5 text-xs text-[#132337]/65">
                            Preview your camera to confirm your face is clear
                            (not too light or too dark).
                          </p>
                        </div>
                        {cameraActive ? (
                          <div className="space-y-2">
                            <video
                              ref={videoRef}
                              autoPlay
                              playsInline
                              muted
                              className="w-full h-40 object-cover rounded-lg bg-black border border-[#132337]/15"
                            />
                            <button
                              type="button"
                              onClick={stopCameraPreview}
                              className="w-full rounded-md border border-[#132337]/20 bg-white hover:bg-[#132337]/5 py-1.5 text-xs font-semibold text-[#132337] cursor-pointer"
                            >
                              Stop Camera Preview
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {cameraError && (
                              <p className="text-xs text-red-600">
                                {cameraError}
                              </p>
                            )}
                            <button
                              type="button"
                              onClick={startCameraPreview}
                              className="w-full rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white py-2 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Test Camera &amp; Lighting
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Available Online Entrance Tests */}
                  <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-xs border border-[#132337]/10">
                    <h3 className="font-serif text-xl font-semibold text-[#132337]">
                      Available Online Entrance Tests
                    </h3>
                    <p className="mt-1 text-xs text-[#132337]/65">
                      Select an active examination below to begin.
                    </p>

                    <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                      {publishedTests.length > 0 ? (
                        publishedTests.map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl border border-[#132337]/15 p-5 flex flex-col justify-between gap-4 hover:border-[#132337]/35 transition-colors"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded-full bg-[#d4a037]/20 text-[#8a6510] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                  Published
                                </span>
                                <span className="text-xs text-[#132337]/60">
                                  {t.timeLimitMinutes > 0
                                    ? `${t.timeLimitMinutes} mins`
                                    : "Untimed"}{" "}
                                  &bull; {t.questions.length} items
                                </span>
                              </div>
                              <h4 className="mt-2 font-serif text-lg font-semibold text-[#132337]">
                                {t.title}
                              </h4>
                              <p className="mt-1 text-xs text-[#132337]/70 line-clamp-2">
                                {t.description}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                stopCameraPreview();
                                setSelectedOnlineTest(t);
                              }}
                              className="w-full rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white text-xs font-semibold py-2.5 transition-colors cursor-pointer"
                            >
                              Take Online Test &rsaquo;
                            </button>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-[#132337]/60">
                          No online entrance tests are currently published.
                        </p>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {activeTab === "credentials" && (
            <form
              ref={credentialsFormRef}
              onSubmit={handleSaveCredentials}
              className="max-w-5xl mx-auto space-y-6"
            >
              <div className="flex items-center justify-between rounded-xl bg-white px-5 py-3.5 border border-[#d4a037]/50 shadow-xs">
                <p className="text-xs text-[#132337]/75">
                  Update your family, Senior High School, and Philippine college
                  admission documents.
                </p>
                <button
                  type="button"
                  onClick={fillTestCredentials}
                  className="shrink-0 rounded-md bg-[#d4a037] hover:bg-[#132337] text-[#0c1826] hover:text-white px-4 py-2 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Auto-fill Test Form
                </button>
              </div>

              <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-6">
                <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                  Family &amp; Guardian Information
                </h2>

                <div className="pt-2 border-t border-[#132337]/10 space-y-4">
                  <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                    Father&apos;s Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <input
                      required
                      type="text"
                      placeholder="* Father's First Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Father's Middle Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="text"
                      placeholder="* Father's Last Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <input
                      required
                      type="text"
                      placeholder="* Father's Occupation"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="tel"
                      placeholder="* Father's Contact No."
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="text"
                      placeholder="* Father's Current Address"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#132337]/10 space-y-4">
                  <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                    Mother&apos;s Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <input
                      required
                      type="text"
                      placeholder="* Mother's Maiden First Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="Mother's Middle Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="text"
                      placeholder="* Mother's Maiden Last Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <input
                      required
                      type="text"
                      placeholder="* Mother's Occupation"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="tel"
                      placeholder="* Mother's Contact No."
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="text"
                      placeholder="* Mother's Current Address"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-[#132337]/10 space-y-4">
                  <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                    Siblings &amp; Legal Guardian
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <input
                      required
                      type="number"
                      min={0}
                      max={20}
                      placeholder="* Number of Siblings"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <select
                      required
                      defaultValue=""
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                    >
                      <option value="" disabled>
                        * Birth Order
                      </option>
                      <option value="1st">1st (Eldest / Only Child)</option>
                      <option value="2nd">2nd</option>
                      <option value="3rd">3rd</option>
                      <option value="4th+">4th or Younger</option>
                    </select>
                    <select
                      required
                      defaultValue=""
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                    >
                      <option value="" disabled>
                        * Monthly Household Income
                      </option>
                      <option value="below-25k">Below ₱25,000</option>
                      <option value="25k-50k">₱25,000 – ₱50,000</option>
                      <option value="50k-100k">₱50,001 – ₱100,000</option>
                      <option value="above-100k">Above ₱100,000</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <input
                      required
                      type="text"
                      placeholder="* Legal Guardian Full Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="text"
                      placeholder="* Guardian Relationship"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="tel"
                      placeholder="* Guardian Contact No."
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                    <input
                      required
                      type="text"
                      placeholder="* Guardian Current Address"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                </div>
              </section>

              <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-4">
                <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                  Senior High School Academic Background
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    required
                    type="text"
                    placeholder="* Senior High School Name"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                  <input
                    required
                    type="text"
                    placeholder="* Senior High School Address"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <select
                    required
                    defaultValue=""
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                  >
                    <option value="" disabled>
                      * School Type
                    </option>
                    <option value="public">Public High School</option>
                    <option value="private">Private High School</option>
                    <option value="science">Science High School</option>
                  </select>
                  <input
                    required
                    type="text"
                    placeholder="* Learner Reference Number (LRN)"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                  <select
                    required
                    defaultValue=""
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                  >
                    <option value="" disabled>
                      * SHS Track / Strand
                    </option>
                    <option value="STEM">STEM</option>
                    <option value="ABM">ABM</option>
                    <option value="HUMSS">HUMSS</option>
                    <option value="GAS">GAS</option>
                    <option value="TVL">TVL</option>
                    <option value="Arts">Arts &amp; Design</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    required
                    type="text"
                    placeholder="* General Weighted Average (GWA)"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                  <input
                    required
                    type="text"
                    placeholder="* Year Graduated / Expected"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Honors / Academic Awards"
                    className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                  />
                </div>
              </section>

              <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
                <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                  Required Philippine College Admission Documents
                </h2>
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {REQUIRED_DOCUMENTS.map((doc) => {
                    const fileName = uploadedFiles[doc.key];
                    return (
                      <div
                        key={doc.key}
                        className="rounded-xl border border-[#132337]/15 p-4 flex flex-col justify-between gap-3 bg-[#f9fafb]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-[#132337]">
                              {doc.title}
                            </h3>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                fileName
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {fileName ? "Attached" : "Required"}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#132337]/70">
                            {doc.description}
                          </p>
                        </div>
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setUploadedFiles((prev) => ({
                                ...prev,
                                [doc.key]: file.name,
                              }));
                              setCredentialsSaved(false);
                            }
                          }}
                          className="text-xs text-[#132337]/80 file:mr-3 file:rounded-md file:border-0 file:bg-[#132337] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0c1826] cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>

                {credentialsSaved && (
                  <div className="mt-5 rounded-xl bg-[#132337] text-white p-4 border-l-4 border-[#d4a037] text-sm">
                    Credentials &amp; {Object.keys(uploadedFiles).length} of{" "}
                    {REQUIRED_DOCUMENTS.length} documents saved. You will be
                    notified via email ({user.email}) once verified.
                  </div>
                )}

                <div className="mt-6 flex justify-end">
                  <button
                    type="submit"
                    className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white font-semibold text-sm px-6 py-2.5 transition-colors cursor-pointer"
                  >
                    Save Updated Credentials ›
                  </button>
                </div>
              </section>
            </form>
          )}
        </main>
      </div>
    </div>
  );
}
