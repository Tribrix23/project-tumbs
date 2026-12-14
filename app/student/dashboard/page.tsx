"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useNavigationLoader } from "@/app/components/NavigationProvider";
import { StudentDigitalIdCard } from "./StudentDigitalIdCard";
import { signOutStudent } from "@/lib/student-browser-session";

type StudentSession = {
  id: string;
  studentNumber: string;
  email: string;
  fullName: string;
  courseId: string | null;
  courseName?: string | null;
  collegeName?: string | null;
  photoUrl?: string | null;
  studentContact?: string | null;
  studentAddress?: string | null;
  guardianName?: string | null;
  guardianContact?: string | null;
};

type StudentTab =
  | "overview"
  | "sy-2026-2027"
  | "sy-2025-2026"
  | "sy-2024-2025"
  | "digital-id"
  | "physical-id"
  | "self-enroll"
  | "prospectus"
  | "account-settings";

type NavItem = {
  id: StudentTab;
  label: string;
  icon: "home" | "folder" | "id" | "doc" | "book" | "settings";
};

const NAV_SECTIONS: { heading?: string; items: NavItem[] }[] = [
  {
    items: [{ id: "overview", label: "Dashboard Overview", icon: "home" }],
  },
  {
    heading: "My Academic Records",
    items: [
      { id: "sy-2026-2027", label: "S.Y. 2026-2027", icon: "folder" },
      { id: "sy-2025-2026", label: "S.Y. 2025-2026", icon: "folder" },
      { id: "sy-2024-2025", label: "S.Y. 2024-2025", icon: "folder" },
    ],
  },
  {
    heading: "My Identification",
    items: [
      { id: "digital-id", label: "Digital ID", icon: "id" },
      { id: "physical-id", label: "Physical ID Status", icon: "id" },
    ],
  },
  {
    heading: "My Account",
    items: [
      { id: "self-enroll", label: "Self-Enroll", icon: "doc" },
      { id: "prospectus", label: "Program Prospectus", icon: "book" },
      { id: "account-settings", label: "Account Settings", icon: "settings" },
    ],
  },
];

function SidebarIcon({ icon }: { icon: NavItem["icon"] }) {
  const cls = "h-4 w-4 shrink-0";
  switch (icon) {
    case "home":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z" />
        </svg>
      );
    case "folder":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
        </svg>
      );
    case "id":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="9" cy="11" r="2" />
          <path strokeLinecap="round" d="M14 10h4m-4 4h4M6.5 16a3 3 0 0 1 5 0" />
        </svg>
      );
    case "doc":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm7 1v4h4M9 13h6m-6 4h4" />
        </svg>
      );
    case "book":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.5c-1.8-1.3-4.5-1.7-7-1v13c2.5-.7 5.2-.3 7 1m0-13c1.8-1.3 4.5-1.7 7-1v13c-2.5-.7-5.2-.3-7 1m0-13v13" />
        </svg>
      );
    case "settings":
      return (
        <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <circle cx="12" cy="12" r="3" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
        </svg>
      );
  }
}

const emptySubscribe = () => () => {};

function getStoredStudentRaw(): string | null {
  try {
    return sessionStorage.getItem("jdjs_student");
  } catch {
    return null;
  }
}

function parseStudent(raw: string | null): StudentSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StudentSession;
    return parsed?.id ? parsed : null;
  } catch {
    return null;
  }
}

const menuIcon = (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
  </svg>
);

export default function StudentDashboardPage() {
  const { navigateTo } = useNavigationLoader();
  const rawStudent = useSyncExternalStore(emptySubscribe, getStoredStudentRaw, () => null);
  const student = useMemo(() => parseStudent(rawStudent), [rawStudent]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<StudentTab>("overview");
  const [photoFailed, setPhotoFailed] = useState(false);
  const [liveStudent, setLiveStudent] = useState<StudentSession | null>(null);
  const mobileNavigationRef = useRef<HTMLDialogElement>(null);
  const currentStudent = liveStudent ?? student;
  const signingOut = useRef(false);
  const profileRequest = useRef<AbortController | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    if (signingOut.current) return;
    if (!student) {
      navigateTo("/student/login");
      return;
    }
    const controller = new AbortController();
    profileRequest.current = controller;
    fetch("/api/student/me", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (controller.signal.aborted || signingOut.current) return;
        if (res.status === 401 || res.status === 403) {
          sessionStorage.removeItem("jdjs_student");
          window.location.replace("/student/login");
          return;
        }
        if (!res.ok) return;
        const json = (await res.json()) as { student?: StudentSession };
        if (json.student && !controller.signal.aborted && !signingOut.current) {
          sessionStorage.setItem("jdjs_student", JSON.stringify(json.student));
          setLiveStudent(json.student);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [student, navigateTo]);

  async function handleLogout() {
    if (signingOut.current) return;
    signingOut.current = true;
    profileRequest.current?.abort();
    setIsLoggingOut(true); setLogoutError("");
    try {
      await signOutStudent({ request: fetch, clearProfile: () => sessionStorage.removeItem("jdjs_student"), replace: (path) => window.location.replace(path) });
    } catch {
      signingOut.current = false; setIsLoggingOut(false);
      setLogoutError("Could not sign out. Check your connection and try Log Out again.");
    }
  }

  if (!currentStudent) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f4f6f9] text-sm text-[#132337]/70">
        Loading Student Portal...
      </div>
    );
  }

  const initial = currentStudent.fullName.trim().charAt(0).toUpperCase() || "S";
  const activeItem = NAV_SECTIONS.flatMap((s) => s.items).find((item) => item.id === activeTab)!;
  const showAvatarImage = Boolean(currentStudent.photoUrl && !photoFailed);

  const sidebarContent = (
    <>
      <div className="w-full lg:w-72">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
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

        <div className="px-5 py-4 border-b border-white/10 bg-[#0c1826]/60">
          <p className="text-[10px] uppercase tracking-[0.18em] text-white/50">
            Enrolled Student
          </p>
          <p className="mt-1 font-serif text-base font-semibold text-white">
            {currentStudent.fullName}
          </p>
          <p className="mt-0.5 text-xs text-[#d4a037]">{currentStudent.studentNumber}</p>
        </div>

        <nav aria-label="Student portal navigation" className="p-4 space-y-4 text-sm">
          {NAV_SECTIONS.map((section, idx) => (
            <div key={section.heading ?? `section-${idx}`} className="space-y-1">
              {section.heading && (
                <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
                  {section.heading}
                </p>
              )}
              {section.items.map(({ id, label, icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      mobileNavigationRef.current?.close();
                    }}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3.5 py-2 text-left font-medium transition-colors cursor-pointer ${
                      isActive
                        ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                        : "text-white/80 hover:bg-white/10"
                    }`}
                  >
                    <SidebarIcon icon={icon} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 w-full lg:w-72">
        <button
          type="button"
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="w-full rounded-lg border border-white/20 py-2 text-xs font-semibold text-white hover:bg-white hover:text-[#132337] transition-colors cursor-pointer"
        >
          {isLoggingOut ? "Signing out…" : "Log Out"}
        </button>
        {logoutError && <p role="alert" className="mt-2 text-xs text-rose-200">{logoutError}</p>}
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#132337] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        id="student-desktop-sidebar"
        inert={!sidebarOpen}
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col justify-between overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-[#132337] text-white transition-[width,opacity] duration-300 motion-reduce:transition-none lg:flex ${
          sidebarOpen ? "w-72 opacity-100" : "w-0 overflow-hidden opacity-0"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      <dialog
        id="student-mobile-navigation"
        ref={mobileNavigationRef}
        aria-label="Student navigation"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(20rem,calc(100vw-2.75rem))] max-w-none overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-[#132337] text-white shadow-xl backdrop:bg-[#0c1826]/65 lg:hidden"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="relative flex min-h-full flex-col justify-between">
          <button
            type="button"
            aria-label="Close navigation"
            className="absolute right-2 top-2 grid size-11 cursor-pointer place-items-center rounded-lg text-white hover:bg-white/10"
            onClick={() => mobileNavigationRef.current?.close()}
          >
            <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
          {sidebarContent}
        </div>
      </dialog>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-[#132337]/10 bg-white px-4 sm:px-8">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => mobileNavigationRef.current?.showModal()}
              aria-label="Open student navigation"
              aria-haspopup="dialog"
              aria-controls="student-mobile-navigation"
              className="inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-[#132337]/15 text-[#132337] active:bg-[#132337]/10 lg:hidden"
            >
              {menuIcon}
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle sidebar"
              aria-controls="student-desktop-sidebar"
              aria-expanded={sidebarOpen}
              className="hidden size-9 cursor-pointer place-items-center rounded-lg border border-[#132337]/15 text-[#132337] transition-colors hover:bg-[#132337] hover:text-white lg:inline-grid"
            >
              {menuIcon}
            </button>

            <span className="hidden sm:inline text-xs uppercase tracking-[0.2em] font-semibold text-[#132337]/75">
              Learn • Grow • Achieve
            </span>
          </div>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <span className="truncate text-xs font-medium text-[#132337] sm:text-sm">
              Welcome, <span className="font-semibold">{currentStudent.fullName}</span>
            </span>
            {showAvatarImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={currentStudent.photoUrl!}
                alt={currentStudent.fullName}
                onError={() => setPhotoFailed(true)}
                className="size-9 shrink-0 rounded-full object-cover ring-2 ring-[#d4a037]/50"
              />
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#132337] font-serif text-base font-bold text-[#d4a037] ring-2 ring-[#d4a037]/50">
                {initial}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8">
          <div className="mx-auto max-w-5xl space-y-6">
            {activeTab === "overview" ? (
              <section className="rounded-2xl border border-[#132337]/10 bg-white p-6 shadow-sm sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d4a037]">
                  Student Dashboard
                </p>
                <h1 className="mt-1 font-serif text-2xl font-semibold text-[#132337] sm:text-3xl">
                  Welcome, {currentStudent.fullName}
                </h1>
                <p className="mt-2 text-sm text-[#132337]/75">
                  Access your academic records, student ID, and account tools from the sidebar.
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 text-sm">
                    <span className="block text-xs text-[#132337]/60">Student Number</span>
                    <strong className="mt-1 block font-semibold">{currentStudent.studentNumber}</strong>
                  </div>
                  <div className="rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 text-sm">
                    <span className="block text-xs text-[#132337]/60">University Email</span>
                    <strong className="mt-1 block break-all font-semibold">{currentStudent.email}</strong>
                  </div>
                </div>
              </section>
            ) : activeTab === "digital-id" ? (
              <section className="space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d4a037]">
                    My Identification
                  </p>
                  <h1 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                    Digital ID
                  </h1>
                </div>
                <StudentDigitalIdCard
                  fullName={currentStudent.fullName}
                  studentNumber={currentStudent.studentNumber}
                  email={currentStudent.email}
                  collegeName={currentStudent.collegeName}
                  courseName={currentStudent.courseName}
                  photoUrl={currentStudent.photoUrl}
                  studentContact={currentStudent.studentContact}
                  studentAddress={currentStudent.studentAddress}
                  guardianName={currentStudent.guardianName}
                  guardianContact={currentStudent.guardianContact}
                  photoFailed={photoFailed}
                  onPhotoError={() => setPhotoFailed(true)}
                />
              </section>
            ) : (
              <section className="rounded-2xl border border-[#132337]/10 bg-white p-6 shadow-sm sm:p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#d4a037]">
                  Student Portal
                </p>
                <h1 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                  {activeItem.label}
                </h1>
                <p className="mt-2 text-sm text-[#132337]/75">
                  Details and services for <strong>{activeItem.label}</strong> will appear here.
                </p>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
