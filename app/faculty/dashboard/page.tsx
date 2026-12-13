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
} from "@/lib/db";
import {
  NotificationBell,
  type NotificationItem,
} from "@/app/components/NotificationBell";
import { AdmissionTestBuilder } from "./components/AdmissionTestBuilder";
import { StudentSections } from "./components/StudentSections";
import { AssignSubjects } from "./components/AssignSubjects";
import { AcceptStudents } from "./components/AcceptStudents";
import { MISSED_COURSE_DEADLINE, useDeadlinePassed } from "./components/useDeadlinePassed";
import { SuperAdministratorDashboard } from "./components/SuperAdministratorDashboard";
import { clearWorkspaceSettings } from "./components/workspace-settings";
import { clearSchoolCatalogCache } from "@/lib/school-catalog-cache";
import { TestPreviewRunner } from "./components/TestPreviewRunner";
import {
  computeAutoReleaseDateFromMonths,
  COURSE_GPA_REQUIREMENTS,
  type AdmissionTest,
  type ExamDisqualification,
} from "@/lib/admission-test";
import { evaluatePassword } from "@/lib/password-rules";
import { PasswordInput } from "@/app/components/PasswordInput";

interface FacultySession {
  id?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  title?: string;
  department?: string;
  role?: string;
  mustChangePassword?: boolean;
  courseFaculty?: boolean;
  courseId?: string | null;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function buildExamMonth(year: number, monthIndex: number): ExamMonth {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const startDayOfWeek = new Date(year, monthIndex, 1).getDay();
  return {
    year,
    monthIndex,
    label: `${MONTH_NAMES[monthIndex]} ${year}`,
    daysInMonth,
    startDayOfWeek,
    availableDays: [],
  };
}

const DOC_LABELS: Record<string, string> = {
  form138: "Form 138 (SHS Report Card)",
  form137: "Form 137 / SF10 (Permanent Record)",
  psa: "PSA Birth Certificate",
  goodMoral: "Certificate of Good Moral Character",
  idPhoto: "2x2 ID Picture (White Background)",
  shsDiploma: "SHS Diploma / Certificate of Graduation",
};

interface SharedApplicantDoc {
  fileName?: string;
  url?: string;
  contentType?: string;
}

interface SharedApplicant {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  mobile: string;
  dob?: string;
  sex?: string;
  intake: string;
  program: string;
  status: string;
  credentialsSubmitted?: boolean;
  hasCourseSignature?: boolean;
  addressInfo?: {
    currentAddress?: Record<string, string>;
    permanentAddress?: Record<string, string>;
    birthAddress?: Record<string, string>;
  } | null;
  familyInfo?: Record<string, string | boolean> | null;
  elementaryBackground?: Record<string, string> | null;
  shsBackground?: Record<string, string> | null;
  documents?: Record<string, SharedApplicantDoc>;
}

function formatFacAddress(addr?: Record<string, string> | null): string {
  if (!addr || typeof addr !== "object") return "—";
  const parts = [
    addr.street?.trim(),
    addr.barangay?.trim() ? `Brgy. ${addr.barangay.trim()}` : "",
    addr.city?.trim(),
    addr.province?.trim(),
    addr.zipCode?.trim(),
    addr.country?.trim(),
  ].filter(Boolean);
  return parts.join(", ") || "—";
}

export default function FacultyDashboardPage() {
  const router = useRouter();
  const [faculty, setFaculty] = useState<FacultySession | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [pwChangeError, setPwChangeError] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const raw = sessionStorage.getItem("jdjs_faculty");
        const session = raw ? (JSON.parse(raw) as FacultySession | null) : null;
        if (typeof session?.email === "string" && session.email.trim()) {
          setFaculty(session);
          return;
        }
        sessionStorage.removeItem("jdjs_faculty");
      } catch {
        // An invalid session requires signing in again.
      }
      router.replace("/faculty/login");
    });
    return () => cancelAnimationFrame(frame);
  }, [router]);

  if (!faculty) return null;

  const role = typeof faculty.role === "string" ? faculty.role.trim().toLowerCase() : "";
  const isSuperAdministrator =
    role === "super administrator" || role === "super admin" || role === "superadmin";
  const portalName = isSuperAdministrator
    ? "Super Administrator Portal"
    : "Admission Faculty Portal";
  const displayName =
    faculty.fullName ||
    [faculty.firstName, faculty.lastName].filter(Boolean).join(" ") ||
    faculty.email;
  const requestLogout = () => setShowLogoutConfirm(true);

  const confirmLogout = async () => {
    setShowLogoutConfirm(false);
    if (isSuperAdministrator) clearWorkspaceSettings(faculty.id || faculty.email);
    sessionStorage.removeItem("jdjs_faculty");
    clearSchoolCatalogCache();
    setFaculty(null);
    try {
      await fetch("/api/faculty/logout", { method: "POST", keepalive: true });
    } catch {
      // Clear the local session even if the server cannot be reached.
    } finally {
      router.replace("/");
    }
  };

  const handleMandatoryPasswordChange = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isChangingPassword) return;
    setPwChangeError("");
    const checks = evaluatePassword(newPassword);
    if (!checks.isValid) {
      setPwChangeError(
        "Password must be at least 8 characters and include uppercase, lowercase, number, and special character."
      );
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwChangeError("Passwords do not match.");
      return;
    }
    setIsChangingPassword(true);
    try {
      const res = await fetch("/api/faculty/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (res.status === 401) {
        sessionStorage.removeItem("jdjs_faculty");
        clearSchoolCatalogCache();
        setFaculty(null);
        router.replace("/faculty/login");
        return;
      }
      if (!res.ok) {
        setPwChangeError(json.error || "Unable to change password.");
        setIsChangingPassword(false);
        return;
      }
      const updated = { ...faculty, mustChangePassword: false };
      setFaculty(updated);
      sessionStorage.setItem("jdjs_faculty", JSON.stringify(updated));
      setNewPassword("");
      setConfirmNewPassword("");
    } catch {
      setPwChangeError("Network error while updating password.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <>
      {/* Mandatory First-Login Password Change Modal (no X / dismiss button) */}
      {faculty.mustChangePassword && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/80 backdrop-blur-xs px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-7 shadow-2xl border border-[#d4a037]/40">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#d4a037]">
              Security Requirement
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
              Change Your Password
            </h2>
            <p className="mt-1.5 text-xs text-[#132337]/75 leading-relaxed">
              For security, please set a new personal password before accessing
              the {portalName}.
            </p>

            {pwChangeError && (
              <div className="mt-4 rounded-md bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {pwChangeError}
              </div>
            )}

            <form
              onSubmit={handleMandatoryPasswordChange}
              className="mt-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[#132337] mb-1">
                  * New Password
                </label>
                <PasswordInput
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="8+ chars, A-z, 0-9, symbol"
                  className={`w-full rounded-md border px-3 py-2 text-sm focus:outline-none ${
                    newPassword.length > 0
                      ? evaluatePassword(newPassword).isValid
                        ? "border-emerald-500 focus:border-emerald-600"
                        : "border-amber-400 focus:border-amber-500"
                      : "border-[#132337]/20 focus:border-[#132337]"
                  }`}
                />

                {newPassword.length > 0 &&
                  (() => {
                    const pwChecks = evaluatePassword(newPassword);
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
                            className={
                              pwChecks.hasSpecial
                                ? "text-emerald-700 font-medium"
                                : "text-[#132337]/55"
                            }
                          >
                            {pwChecks.hasSpecial ? "✓" : "•"} Special character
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
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className={`w-full rounded-md border px-3 py-2 text-sm focus:outline-none ${
                    confirmNewPassword.length > 0
                      ? confirmNewPassword === newPassword
                        ? "border-emerald-500 focus:border-emerald-600"
                        : "border-red-400 focus:border-red-500"
                      : "border-[#132337]/20 focus:border-[#132337]"
                  }`}
                />
                {confirmNewPassword.length > 0 &&
                  confirmNewPassword !== newPassword && (
                    <p className="mt-1 text-[11px] text-red-600">
                      Passwords do not match.
                    </p>
                  )}
              </div>

              <button
                type="submit"
                disabled={
                  isChangingPassword ||
                  !evaluatePassword(newPassword).isValid ||
                  newPassword !== confirmNewPassword
                }
                className="w-full rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 text-white font-semibold text-sm py-2.5 transition-colors cursor-pointer"
              >
                {isChangingPassword
                  ? "Updating Password..."
                  : "Save New Password & Continue"}
              </button>
            </form>
          </div>
        </div>
      )}
      {!faculty.mustChangePassword &&
        (isSuperAdministrator ? (
          <SuperAdministratorDashboard name={displayName} account={faculty.id || faculty.email}
            onLogout={(confirm) => confirm ? requestLogout() : void confirmLogout()} />
        ) : (
          <AdmissionsDashboard faculty={faculty} onLogout={requestLogout} />
        ))}
      {/* Confirm Logout Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/70 backdrop-blur-xs px-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-[#132337]/15">
            <h2 className="font-serif text-xl font-semibold text-[#132337]">
              Confirm Logout
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-[#132337]/75 leading-relaxed">
              Are you sure you want to log out of the {portalName}?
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
    </>
  );
}

function AdmissionsDashboard({ faculty, onLogout }: {
  faculty: FacultySession;
  onLogout: () => void;
}) {
  const isCourseFaculty =
    faculty.courseFaculty === true || faculty.role === "Course Faculty";
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "exam-dates" | "applicants" | "admission-test" | "course-exams" | "accept-students" | "student-sections" | "assign-subjects"
  >("exam-dates");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchingApplicants, setIsSearchingApplicants] = useState(false);
  const [isLoadingApplicants, setIsLoadingApplicants] = useState(true);

  // Exam schedule & sessions state
  const [examMonths, setExamMonths] =
    useState<ExamMonth[]>(DEFAULT_EXAM_MONTHS);
  const [monthIdx, setMonthIdx] = useState(0);
  const [focusedDay, setFocusedDay] = useState<number | null>(null);
  const [sessions, setSessions] = useState<ExamSessionConfig>(
    DEFAULT_EXAM_SESSIONS
  );
  const [datesSaved, setDatesSaved] = useState(false);
  const [isPublishingDates, setIsPublishingDates] = useState(false);
  const [isLoadingExamSettings, setIsLoadingExamSettings] = useState(true);
  const [isSwitchingMonth, setIsSwitchingMonth] = useState(false);
  const monthSwitchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [appDateError, setAppDateError] = useState("");

  // Add Month Picker Modal state
  const [showAddMonthModal, setShowAddMonthModal] = useState(false);
  const [pickerYear, setPickerYear] = useState(2027);

  // Application Dates state (under Exam Calendar)
  const [appStart, setAppStart] = useState("2026-10-01");
  const [appEnd, setAppEnd] = useState("2027-07-31");
  const [scholarshipDeadline, setScholarshipDeadline] = useState("2027-04-30");
  const [docsCutoff, setDocsCutoff] = useState("2027-06-15");
  const [requirementDeadline, setRequirementDeadline] = useState("");
  const [appSaved, setAppSaved] = useState(false);
  const [isSavingAppDates, setIsSavingAppDates] = useState(false);

  // Shared applicants & centered file inspector modal state
  const [applicants, setApplicants] = useState<SharedApplicant[]>(
    HARDCODED_APPLICANTS.map((u) => ({
      ...u,
      status: "For Verification",
    }))
  );
  const [selectedApplicant, setSelectedApplicant] =
    useState<SharedApplicant | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, string>>(
    {}
  );
  const [uploadedPreviews, setUploadedPreviews] = useState<
    Record<string, string>
  >({});
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});
  const [inspectedDocKey, setInspectedDocKey] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<"documents" | "info">(
    "documents"
  );
  const [problemMode, setProblemMode] = useState(false);
  const [selectedProblemDocs, setSelectedProblemDocs] = useState<string[]>([]);
  const [problemMessage, setProblemMessage] = useState("");
  const [isSendingProblem, setIsSendingProblem] = useState(false);
  const [problemFeedback, setProblemFeedback] = useState("");
  const [problemSuccess, setProblemSuccess] = useState(false);
  const [statusFilter, setStatusFilter] = useState<
    | "All"
    | "For Verification"
    | "Waiting to be Updated"
    | "Verified & Approved"
    | "Disqualified"
  >("All");
  const [disqualificationsByEmail, setDisqualificationsByEmail] = useState<
    Record<string, ExamDisqualification>
  >({});
  const [admissionTestsList, setAdmissionTestsList] = useState<AdmissionTest[]>(
    []
  );
  const [previewCourseTest, setPreviewCourseTest] =
    useState<AdmissionTest | null>(null);
  const [courseSubmissionDeadline, setCourseSubmissionDeadline] = useState("");
  const [courseSubmissionState, setCourseSubmissionState] = useState<"loading" | "ready" | "error">("loading");
  const courseSubmissionLoaded = courseSubmissionState === "ready";
  const deadlinePassed = useDeadlinePassed(courseSubmissionDeadline);
  const hasSubmittedCourseTest = isCourseFaculty && admissionTestsList.some((test) =>
    test.status === "published" && test.forCourseFaculty === true &&
    test.createdBy?.trim().toLowerCase() === faculty.email.trim().toLowerCase() &&
    (!test.courseId || test.courseId.toLowerCase() === faculty.courseId?.toLowerCase())
  );
  const courseSubmissionLabel = hasSubmittedCourseTest ? "Test submitted"
    : courseSubmissionState === "error" ? "Submission status unavailable"
    : !courseSubmissionLoaded ? "Checking test submission"
    : deadlinePassed ? "Test submission overdue" : "Test Submission Deadline";
  const [defaultCourseDeadline, setDefaultCourseDeadline] = useState("");
  const [isSavingCourseDeadline, setIsSavingCourseDeadline] = useState(false);
  const [courseDeadlineSaved, setCourseDeadlineSaved] = useState(false);
  const [facultyNotifications, setFacultyNotifications] = useState<
    NotificationItem[]
  >([]);
  const [isLoadingFacultyNotifs, setIsLoadingFacultyNotifs] = useState(true);
  const [zoomedDocPreview, setZoomedDocPreview] = useState<{
    title: string;
    fileName: string;
    url: string;
  } | null>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      const facIsCourse = isCourseFaculty;
      const facEmail = faculty.email.trim().toLowerCase();
      const facCourseId = (faculty.courseId ?? "").trim();
      const courseStorageSuffix = facEmail ? `_${facEmail}` : "";
      const monthsStorageKey = facIsCourse
        ? `jdjs_course_faculty_exam_months${courseStorageSuffix}`
        : "jdjs_exam_months";
      const sessionsStorageKey = facIsCourse
        ? `jdjs_course_faculty_exam_sessions${courseStorageSuffix}`
        : "jdjs_exam_sessions";
      const appDatesStorageKey = facIsCourse
        ? `jdjs_course_faculty_app_dates${courseStorageSuffix}`
        : "jdjs_app_dates";

      const rawMonths = localStorage.getItem(monthsStorageKey);
      if (rawMonths) {
        try {
          setExamMonths(JSON.parse(rawMonths) as ExamMonth[]);
        } catch {
          // fallback
        }
      }
      const rawSessions = localStorage.getItem(sessionsStorageKey);
      if (rawSessions) {
        try {
          setSessions(JSON.parse(rawSessions) as ExamSessionConfig);
        } catch {
          // fallback
        }
      }
      const rawAppDates = localStorage.getItem(appDatesStorageKey);
      if (rawAppDates) {
        try {
          const parsed = JSON.parse(rawAppDates) as Record<string, string>;
          if (parsed.start) setAppStart(parsed.start);
          if (parsed.end) setAppEnd(parsed.end);
          if (parsed.scholarshipDeadline)
            setScholarshipDeadline(parsed.scholarshipDeadline);
          if (parsed.docsCutoff) setDocsCutoff(parsed.docsCutoff);
          if (parsed.requirementSubmissionDeadline) {
            setRequirementDeadline(parsed.requirementSubmissionDeadline);
          }
        } catch {
          // ignore
        }
      }

      const rawReg = localStorage.getItem("jdjs_registered_applicants");
      const defaultList: SharedApplicant[] = HARDCODED_APPLICANTS.map((u) => ({
        ...u,
        status:
          localStorage.getItem(`jdjs_verified_${u.email}`) === "true"
            ? "Verified & Approved"
            : "For Verification",
      }));
      if (rawReg) {
        try {
          const regList = JSON.parse(rawReg) as SharedApplicant[];
          const merged = [...regList, ...defaultList].filter(
            (item, index, self) =>
              index === self.findIndex((t) => t.email === item.email)
          );
          setApplicants(
            merged.map((a) => ({
              ...a,
              status:
                localStorage.getItem(`jdjs_verified_${a.email}`) === "true"
                  ? "Verified & Approved"
                  : a.status || "For Verification",
            }))
          );
        } catch {
          setApplicants(defaultList);
        }
      } else {
        setApplicants(defaultList);
      }

      const rawSub = localStorage.getItem("jdjs_submission");
      if (rawSub) {
        try {
          const parsed = JSON.parse(rawSub) as {
            uploadedFiles?: Record<string, string>;
            uploadedPreviews?: Record<string, string>;
          };
          if (parsed.uploadedFiles) setUploadedFiles(parsed.uploadedFiles);
          if (parsed.uploadedPreviews)
            setUploadedPreviews(parsed.uploadedPreviews);
        } catch {
          // ignore
        }
      }

      // Hydrate notifications from Supabase
      fetch("/api/notifications", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            notifications?: NotificationItem[];
          };
          if (Array.isArray(json.notifications)) {
            setFacultyNotifications(json.notifications);
          }
        })
        .catch(() => {})
        .finally(() => setIsLoadingFacultyNotifs(false));

      // Hydrate real applicants + uploaded documents + exam disqualifications from Supabase
      const appParams = new URLSearchParams();
      if (facIsCourse) {
        appParams.set("forCourseFaculty", "true");
        if (facCourseId) appParams.set("courseId", facCourseId);
        if (facEmail) appParams.set("facultyEmail", facEmail);
      }
      const appQuery = appParams.toString();
      fetch(`/api/faculty/applicants${appQuery ? `?${appQuery}` : ""}`, {
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            applicants?: SharedApplicant[];
          };
          if (Array.isArray(json.applicants)) {
            setApplicants(json.applicants);
          }
        })
        .catch(() => {
          // keep fallback if offline
        })
        .finally(() => {
          setIsLoadingApplicants(false);
        });

      fetch("/api/exam-disqualifications", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            disqualifications?: ExamDisqualification[];
          };
          const map: Record<string, ExamDisqualification> = {};
          for (const d of json.disqualifications ?? []) {
            const key = d.applicantEmail.toLowerCase();
            if (!map[key]) map[key] = d;
          }
          setDisqualificationsByEmail(map);
        })
        .catch(() => {});

      const testsUrl = facIsCourse
        ? `/api/admission-tests?forCourseFaculty=true${facEmail ? `&createdBy=${encodeURIComponent(facEmail)}` : ""}`
        : "/api/admission-tests";
      fetch(testsUrl, {
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) throw new Error("Could not load submission status.");
          const json = (await res.json()) as { tests?: AdmissionTest[] };
          if (!Array.isArray(json.tests)) throw new Error("Missing submission status.");
          setAdmissionTestsList(json.tests);
          setCourseSubmissionState("ready");
        })
        .catch(() => setCourseSubmissionState("error"));

      // Hydrate from Supabase exam_settings
      const settingsParams = new URLSearchParams();
      if (facIsCourse) {
        settingsParams.set("forCourseFaculty", "true");
        if (facEmail) settingsParams.set("facultyEmail", facEmail);
      }
      const settingsQuery = settingsParams.toString();
      fetch(`/api/exam-settings${settingsQuery ? `?${settingsQuery}` : ""}`, {
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            examMonths?: ExamMonth[] | null;
            sessions?: ExamSessionConfig | null;
            appDates?: Record<string, string> | null;
          };
          if (
            Array.isArray(json.examMonths) &&
            json.examMonths.some(
              (m) => Array.isArray(m.availableDays) && m.availableDays.length > 0
            )
          ) {
            setDatesSaved(true);
          }
          const loadedMonths =
            Array.isArray(json.examMonths) && json.examMonths.length > 0
              ? json.examMonths
              : facIsCourse
              ? DEFAULT_EXAM_MONTHS.map((m) => ({
                  ...m,
                  availableDays: [],
                  dateSessions: {},
                }))
              : DEFAULT_EXAM_MONTHS;
          const computedDefault =
            computeAutoReleaseDateFromMonths(loadedMonths) ?? "";
          setDefaultCourseDeadline(computedDefault);
          const resolvedDeadline =
            json.appDates?.courseFacultyDeadline || (facIsCourse ? "" : computedDefault);

          if (facIsCourse) {
            const dl = resolvedDeadline ? new Date(resolvedDeadline) : null;
            const validDl = dl && !Number.isNaN(dl.getTime()) ? dl : null;
            let normalized = loadedMonths;
            if (validDl) {
              const dlYm = validDl.getFullYear() * 12 + validDl.getMonth();
              const dlDay = validDl.getDate();
              normalized = normalized
                .filter((m) => m.year * 12 + m.monthIndex >= dlYm)
                .map((m) =>
                  m.year * 12 + m.monthIndex === dlYm
                    ? {
                        ...m,
                        availableDays: m.availableDays.filter((d) => d > dlDay),
                      }
                    : m
                );
              const hasDlMonth = normalized.some(
                (m) => m.year * 12 + m.monthIndex === dlYm
              );
              if (!hasDlMonth) {
                normalized = [
                  ...normalized,
                  buildExamMonth(validDl.getFullYear(), validDl.getMonth()),
                ].sort(
                  (a, b) =>
                    a.year * 12 + a.monthIndex - (b.year * 12 + b.monthIndex)
                );
              }
            }
            setExamMonths(normalized);
            if (Array.isArray(json.examMonths) && json.examMonths.length > 0) {
              localStorage.setItem(
                monthsStorageKey,
                JSON.stringify(normalized)
              );
            }
          } else if (
            Array.isArray(json.examMonths) &&
            json.examMonths.length > 0
          ) {
            setExamMonths(json.examMonths);
            localStorage.setItem(
              monthsStorageKey,
              JSON.stringify(json.examMonths)
            );
          }
          if (json.sessions) {
            setSessions(json.sessions);
            localStorage.setItem(
              sessionsStorageKey,
              JSON.stringify(json.sessions)
            );
          }
          if (json.appDates) {
            const minCourseDateStr = (() => {
              if (!facIsCourse || !resolvedDeadline) return "";
              const dl = new Date(resolvedDeadline);
              if (Number.isNaN(dl.getTime())) return "";
              const nextDay = new Date(
                dl.getFullYear(),
                dl.getMonth(),
                dl.getDate() + 1
              );
              const pad = (n: number) => String(n).padStart(2, "0");
              return `${nextDay.getFullYear()}-${pad(nextDay.getMonth() + 1)}-${pad(nextDay.getDate())}`;
            })();
            const clampForCourse = (val: string) =>
              minCourseDateStr && val < minCourseDateStr
                ? minCourseDateStr
                : val;

            if (json.appDates.start) {
              setAppStart(clampForCourse(json.appDates.start));
            } else if (minCourseDateStr) {
              setAppStart((prev) => clampForCourse(prev));
            }
            if (json.appDates.end) {
              setAppEnd(clampForCourse(json.appDates.end));
            } else if (minCourseDateStr) {
              setAppEnd((prev) => clampForCourse(prev));
            }
            if (json.appDates.scholarshipDeadline) {
              setScholarshipDeadline(
                clampForCourse(json.appDates.scholarshipDeadline)
              );
            } else if (minCourseDateStr) {
              setScholarshipDeadline((prev) => clampForCourse(prev));
            }
            if (json.appDates.docsCutoff) {
              setDocsCutoff(clampForCourse(json.appDates.docsCutoff));
            } else if (minCourseDateStr) {
              setDocsCutoff((prev) => clampForCourse(prev));
            }
            if (json.appDates.requirementSubmissionDeadline) {
              setRequirementDeadline(
                json.appDates.requirementSubmissionDeadline
              );
            }
            setCourseSubmissionDeadline(resolvedDeadline);
            localStorage.setItem(
              appDatesStorageKey,
              JSON.stringify(json.appDates)
            );
          } else if (resolvedDeadline) {
            setCourseSubmissionDeadline(resolvedDeadline);
            if (facIsCourse) {
              const dl = new Date(resolvedDeadline);
              if (!Number.isNaN(dl.getTime())) {
                const nextDay = new Date(
                  dl.getFullYear(),
                  dl.getMonth(),
                  dl.getDate() + 1
                );
                const pad = (n: number) => String(n).padStart(2, "0");
                const minStr = `${nextDay.getFullYear()}-${pad(nextDay.getMonth() + 1)}-${pad(nextDay.getDate())}`;
                setAppStart((prev) => (prev < minStr ? minStr : prev));
                setAppEnd((prev) => (prev < minStr ? minStr : prev));
                setScholarshipDeadline((prev) =>
                  prev < minStr ? minStr : prev
                );
                setDocsCutoff((prev) => (prev < minStr ? minStr : prev));
              }
            }
          }
        })
        .catch(() => {
          // keep localStorage fallback if offline
        })
        .finally(() => {
          setIsLoadingExamSettings(false);
        });
    });
    return () => cancelAnimationFrame(rafId);
  }, [faculty.courseId, faculty.email, isCourseFaculty]);

  const autoShiftedExamRef = useRef(false);
  useEffect(() => {
    if (!isCourseFaculty || isLoadingExamSettings || autoShiftedExamRef.current)
      return;
    const hasUnverified = applicants.some(
      (a) => a.status !== "Verified & Approved"
    );

    const now = new Date();
    const todayStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    let minAllowedDate: Date | null = null;

    if (hasUnverified) {
      const tomorrow = new Date(todayStart);
      tomorrow.setDate(tomorrow.getDate() + 1);
      minAllowedDate = tomorrow;
    }

    if (requirementDeadline) {
      const reqMin = new Date(`${requirementDeadline}T00:00:00`);
      if (!Number.isNaN(reqMin.getTime())) {
        reqMin.setDate(reqMin.getDate() + 2);
        if (!minAllowedDate || reqMin > minAllowedDate) {
          minAllowedDate = reqMin;
        }
      }
    }

    if (!minAllowedDate) return;

    let shifted = false;
    const nextMonths = examMonths.map((m) => ({
      ...m,
      availableDays: [...m.availableDays],
      dateSessions: { ...(m.dateSessions ?? {}) },
    }));

    for (let i = 0; i < nextMonths.length; i++) {
      const m = nextMonths[i];
      const keepDays: number[] = [];
      for (const d of m.availableDays) {
        const dt = new Date(m.year, m.monthIndex, d);
        if (dt < minAllowedDate) {
          shifted = true;
          const targetIdx = nextMonths.findIndex(
            (nm) =>
              nm.year === minAllowedDate!.getFullYear() &&
              nm.monthIndex === minAllowedDate!.getMonth()
          );
          if (targetIdx !== -1) {
            const tDay = minAllowedDate.getDate();
            if (!nextMonths[targetIdx].availableDays.includes(tDay)) {
              nextMonths[targetIdx].availableDays.push(tDay);
              nextMonths[targetIdx].availableDays.sort((a, b) => a - b);
            }
            if (
              m.dateSessions?.[d] &&
              !nextMonths[targetIdx].dateSessions?.[tDay]
            ) {
              nextMonths[targetIdx].dateSessions![tDay] = m.dateSessions[d];
            }
          }
          if (m.dateSessions) delete m.dateSessions[d];
        } else {
          keepDays.push(d);
        }
      }
      m.availableDays = keepDays;
    }

    if (shifted) {
      autoShiftedExamRef.current = true;
      setExamMonths(nextMonths);
      void fetch("/api/exam-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examMonths: nextMonths,
          forCourseFaculty: true,
          facultyEmail: (faculty.email ?? "").trim().toLowerCase(),
        }),
      });
    }
  }, [
    isCourseFaculty,
    isLoadingExamSettings,
    applicants,
    examMonths,
    requirementDeadline,
    faculty.email,
  ]);

  // Debounced server-side indexed search when typing in Applicant Review Queue
  useEffect(() => {
    if (activeTab !== "applicants") return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsSearchingApplicants(true);
      const q = searchQuery.trim();
      const searchParams = new URLSearchParams();
      if (q) searchParams.set("q", q);
      if (isCourseFaculty) {
        searchParams.set("forCourseFaculty", "true");
        if (faculty.courseId) searchParams.set("courseId", faculty.courseId);
        if (faculty.email) searchParams.set("facultyEmail", faculty.email);
      }
      const qs = searchParams.toString();
      const url = `/api/faculty/applicants${qs ? `?${qs}` : ""}`;
      fetch(url, { cache: "no-store", signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            applicants?: SharedApplicant[];
          };
          if (Array.isArray(json.applicants)) {
            setApplicants(json.applicants);
          }
        })
        .catch(() => {
          // ignore abort or transient network error
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsSearchingApplicants(false);
          }
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, activeTab]);

  const safeMonthIdx = Math.min(monthIdx, Math.max(0, examMonths.length - 1));
  const currentMonth = examMonths[safeMonthIdx] ?? examMonths[0];

  const validCourseDeadline = (() => {
    if (!isCourseFaculty || !courseSubmissionDeadline) return null;
    const d = new Date(courseSubmissionDeadline);
    return Number.isNaN(d.getTime()) ? null : d;
  })();

  const minCourseAppDate = (() => {
    if (!validCourseDeadline) return "";
    const nextDay = new Date(
      validCourseDeadline.getFullYear(),
      validCourseDeadline.getMonth(),
      validCourseDeadline.getDate() + 1
    );
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${nextDay.getFullYear()}-${pad(nextDay.getMonth() + 1)}-${pad(nextDay.getDate())}`;
  })();

  const handleSwitchMonth = (idx: number) => {
    if (monthSwitchTimerRef.current) {
      clearTimeout(monthSwitchTimerRef.current);
    }
    setIsSwitchingMonth(true);
    setMonthIdx(idx);
    setFocusedDay(null);
    monthSwitchTimerRef.current = setTimeout(() => {
      setIsSwitchingMonth(false);
    }, 180);
  };

  const isOnOrBeforeCourseDeadline = (
    year: number,
    monthIndex: number,
    day: number
  ) => {
    if (isCourseFaculty && requirementDeadline) {
      const reqMin = new Date(`${requirementDeadline}T00:00:00`);
      if (!Number.isNaN(reqMin.getTime())) {
        reqMin.setDate(reqMin.getDate() + 2);
        const target = new Date(year, monthIndex, day);
        if (target < reqMin) return true;
      }
    }
    if (!validCourseDeadline) return false;
    const dlYear = validCourseDeadline.getFullYear();
    const dlMonth = validCourseDeadline.getMonth();
    const dlDay = validCourseDeadline.getDate();
    if (year < dlYear) return true;
    if (year === dlYear && monthIndex < dlMonth) return true;
    if (year === dlYear && monthIndex === dlMonth && day <= dlDay) return true;
    return false;
  };

  const isDayWithinAppWindow = (year: number, monthIndex: number, day: number) => {
    const d = new Date(year, monthIndex, day);
    const start = new Date(`${appStart}T00:00:00`);
    const end = new Date(`${appEnd}T23:59:59`);
    return d >= start && d <= end;
  };

  const isMonthWithinAppWindow = (year: number, monthIndex: number) => {
    if (validCourseDeadline) {
      const dlYm =
        validCourseDeadline.getFullYear() * 12 +
        validCourseDeadline.getMonth();
      if (year * 12 + monthIndex < dlYm) return false;
    }
    const monthStart = new Date(year, monthIndex, 1);
    const monthEnd = new Date(year, monthIndex + 1, 0);
    const start = new Date(`${appStart}T00:00:00`);
    const end = new Date(`${appEnd}T23:59:59`);
    return monthEnd >= start && monthStart <= end;
  };

  const toggleExamDay = (day: number) => {
    if (!isDayWithinAppWindow(currentMonth.year, currentMonth.monthIndex, day)) {
      return;
    }
    if (
      isOnOrBeforeCourseDeadline(
        currentMonth.year,
        currentMonth.monthIndex,
        day
      )
    ) {
      return;
    }
    const alreadyExists = currentMonth.availableDays.includes(day);
    setDatesSaved(false);
    setExamMonths((prev) =>
      prev.map((m, idx) => {
        if (idx !== monthIdx) return m;
        const exists = m.availableDays.includes(day);
        const updated = exists
          ? m.availableDays.filter((d) => d !== day)
          : [...m.availableDays, day].sort((a, b) => a - b);
        const nextDateSessions = { ...(m.dateSessions ?? {}) };
        if (exists) {
          delete nextDateSessions[day];
        }
        return { ...m, availableDays: updated, dateSessions: nextDateSessions };
      })
    );
    if (alreadyExists && focusedDay === day) {
      setFocusedDay(null);
    } else if (!alreadyExists) {
      setFocusedDay(day);
    }
  };

  const canRemoveMonth = (m: ExamMonth) => {
    if (examMonths.length <= 1) return false;
    if (Array.isArray(m.availableDays) && m.availableDays.length > 0) {
      return false;
    }
    if (
      validCourseDeadline &&
      m.year === validCourseDeadline.getFullYear() &&
      m.monthIndex === validCourseDeadline.getMonth()
    ) {
      return false;
    }
    return true;
  };

  const handleRemoveMonth = (removeIdx: number) => {
    const target = examMonths[removeIdx];
    if (!target || !canRemoveMonth(target)) return;
    setDatesSaved(false);
    setFocusedDay(null);
    setExamMonths((prev) => prev.filter((_, idx) => idx !== removeIdx));
    if (monthIdx >= removeIdx) {
      setMonthIdx((prev) => Math.max(0, prev - 1));
    }
  };

  const activeSessionConfig: ExamSessionConfig =
    focusedDay !== null && currentMonth.availableDays.includes(focusedDay)
      ? currentMonth.dateSessions?.[focusedDay] ?? sessions
      : sessions;

  const updateActiveSessionConfig = (
    updater: (prev: ExamSessionConfig) => ExamSessionConfig
  ) => {
    setDatesSaved(false);
    if (focusedDay !== null && currentMonth.availableDays.includes(focusedDay)) {
      setExamMonths((prev) =>
        prev.map((m, idx) => {
          if (idx !== monthIdx) return m;
          const prevCfg = m.dateSessions?.[focusedDay] ?? sessions;
          return {
            ...m,
            dateSessions: {
              ...(m.dateSessions ?? {}),
              [focusedDay]: updater(prevCfg),
            },
          };
        })
      );
    } else {
      setSessions(updater);
    }
  };

  const handleSelectMonthFromPicker = (year: number, mIdx: number) => {
    const existingIdx = examMonths.findIndex(
      (m) => m.year === year && m.monthIndex === mIdx
    );
    if (existingIdx !== -1) {
      setMonthIdx(existingIdx);
      setShowAddMonthModal(false);
      return;
    }
    const created = buildExamMonth(year, mIdx);
    const nextList = [...examMonths, created].sort(
      (a, b) => a.year * 12 + a.monthIndex - (b.year * 12 + b.monthIndex)
    );
    const newIdx = nextList.findIndex(
      (m) => m.year === year && m.monthIndex === mIdx
    );
    setExamMonths(nextList);
    setMonthIdx(newIdx);
    setDatesSaved(false);
    setShowAddMonthModal(false);
  };

  const handlePublishExamDates = async () => {
    setIsPublishingDates(true);
    const facEmail = (faculty.email ?? "").trim().toLowerCase();
    const courseStorageSuffix = facEmail ? `_${facEmail}` : "";
    localStorage.setItem(
      isCourseFaculty
        ? `jdjs_course_faculty_exam_months${courseStorageSuffix}`
        : "jdjs_exam_months",
      JSON.stringify(examMonths)
    );
    localStorage.setItem(
      isCourseFaculty
        ? `jdjs_course_faculty_exam_sessions${courseStorageSuffix}`
        : "jdjs_exam_sessions",
      JSON.stringify(sessions)
    );
    try {
      const res = await fetch("/api/exam-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examMonths,
          sessions,
          forCourseFaculty: isCourseFaculty,
          facultyEmail: facEmail || undefined,
        }),
      });
      if (res.ok) setDatesSaved(true);
    } catch {
      setDatesSaved(true);
    } finally {
      setIsPublishingDates(false);
    }
  };

  const handleSaveAppDates = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAppDateError("");
    if (
      isCourseFaculty &&
      minCourseAppDate &&
      (appStart < minCourseAppDate ||
        appEnd < minCourseAppDate ||
        scholarshipDeadline < minCourseAppDate ||
        docsCutoff < minCourseAppDate)
    ) {
      setAppDateError(
        `Course Faculty application dates must start after the Test Submission Deadline (earliest allowed: ${minCourseAppDate}).`
      );
      return;
    }
    setIsSavingAppDates(true);
    const facEmail = (faculty.email ?? "").trim().toLowerCase();
    const courseStorageSuffix = facEmail ? `_${facEmail}` : "";
    const appDates = {
      start: appStart,
      end: appEnd,
      scholarshipDeadline,
      docsCutoff,
      requirementSubmissionDeadline: requirementDeadline || undefined,
    };
    localStorage.setItem(
      isCourseFaculty
        ? `jdjs_course_faculty_app_dates${courseStorageSuffix}`
        : "jdjs_app_dates",
      JSON.stringify(appDates)
    );
    try {
      const res = await fetch("/api/exam-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appDates,
          forCourseFaculty: isCourseFaculty,
          facultyEmail: facEmail || undefined,
        }),
      });
      if (res.ok) setAppSaved(true);
    } catch {
      setAppSaved(true);
    } finally {
      setIsSavingAppDates(false);
    }
  };

  const openApplicantInspector = (app: SharedApplicant) => {
    setSelectedApplicant(app);
    setInspectorTab("documents");
    setProblemMode(false);
    setProblemSuccess(false);
    setSelectedProblemDocs([]);
    setProblemMessage("");
    setProblemFeedback("");
    const docs = app.documents ?? {};
    const names: Record<string, string> = {};
    const previews: Record<string, string> = {};
    for (const [k, v] of Object.entries(docs)) {
      if (v?.fileName) names[k] = v.fileName;
      if (v?.url) previews[k] = v.url;
    }
    setUploadedFiles(names);
    setUploadedPreviews(previews);
    const firstKey = Object.keys(DOC_LABELS).find((k) => names[k] || previews[k]);
    setInspectedDocKey(firstKey ?? "form138");
  };

  const handleSendProblem = async () => {
    if (!selectedApplicant) return;
    if (selectedProblemDocs.length === 0 || !problemMessage.trim()) {
      setProblemFeedback(
        "Please select at least one submitted paper and write a message."
      );
      return;
    }
    setIsSendingProblem(true);
    setProblemFeedback("");
    try {
      const res = await fetch("/api/faculty/applicants/problem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantId: selectedApplicant.id,
          email: selectedApplicant.email,
          firstName: selectedApplicant.firstName,
          lastName: selectedApplicant.lastName,
          program: selectedApplicant.program,
          documents: selectedProblemDocs,
          message: problemMessage.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        emailSent?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setProblemFeedback(data.error || "Failed to send problem notice.");
      } else {
        const targetEmail = selectedApplicant.email;
        setApplicants((prev) =>
          prev.map((app) =>
            app.email === targetEmail
              ? { ...app, status: "Waiting to be Updated" }
              : app
          )
        );
        setSelectedApplicant((prev) =>
          prev ? { ...prev, status: "Waiting to be Updated" } : prev
        );
        setSelectedProblemDocs([]);
        setProblemMessage("");
        setProblemSuccess(true);
        setTimeout(() => {
          setSelectedApplicant(null);
          setProblemMode(false);
          setProblemSuccess(false);
        }, 1800);
      }
    } catch {
      setProblemFeedback("Network error while sending problem notice.");
    } finally {
      setIsSendingProblem(false);
    }
  };

  const toggleVerifyApplicant = async (email: string) => {
    const targetApp = applicants.find((a) => a.email === email);
    if (!targetApp) return;
    const nextStatus =
      targetApp.status === "Verified & Approved"
        ? "For Verification"
        : "Verified & Approved";

    localStorage.setItem(
      `jdjs_verified_${email}`,
      nextStatus === "Verified & Approved" ? "true" : "false"
    );
    setApplicants((prev) =>
      prev.map((app) =>
        app.email === email ? { ...app, status: nextStatus } : app
      )
    );
    if (selectedApplicant?.email === email) {
      setSelectedApplicant({ ...targetApp, status: nextStatus });
    }

    try {
      await fetch("/api/faculty/applicants", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: targetApp.id,
          email,
          status: nextStatus,
          forCourseFaculty: isCourseFaculty,
        }),
      });
    } catch {
      // ignore network error
    }
  };

  const saveCourseFacultyDeadline = async (nextIso: string) => {
    setIsSavingCourseDeadline(true);
    setCourseDeadlineSaved(false);
    try {
      await fetch("/api/exam-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appDates: {
            start: appStart,
            end: appEnd,
            scholarshipDeadline,
            docsCutoff,
            courseFacultyDeadline: nextIso,
          },
        }),
      });
      setCourseDeadlineSaved(true);
      setTimeout(() => setCourseDeadlineSaved(false), 2500);
    } finally {
      setIsSavingCourseDeadline(false);
    }
  };

  const isApplicantDisqualified = (app: SharedApplicant) =>
    app.status === "Disqualified" ||
    Boolean(disqualificationsByEmail[app.email.toLowerCase()]);

  const filteredApplicants = applicants.filter((app) => {
    const dq = isApplicantDisqualified(app);
    if (statusFilter === "Disqualified") {
      if (!dq) return false;
    } else if (statusFilter !== "All" && app.status !== statusFilter) {
      return false;
    }
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      `${app.firstName} ${app.middleName} ${app.lastName}`
        .toLowerCase()
        .includes(q) ||
      app.program.toLowerCase().includes(q) ||
      app.email.toLowerCase().includes(q)
    );
  });

  const leadingBlanks = Array.from({ length: currentMonth.startDayOfWeek });
  const monthDays = Array.from(
    { length: currentMonth.daysInMonth },
    (_, i) => i + 1
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f4f6f9] text-[#132337]">
      {/* Enlarged Document Image / PDF Pop-up Modal */}
      {zoomedDocPreview && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          onClick={() => setZoomedDocPreview(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-[#132337]/20 overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#132337] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {zoomedDocPreview.title}
                </p>
                <p className="text-xs text-white/70 truncate">
                  {zoomedDocPreview.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedDocPreview(null)}
                aria-label="Close document popup"
                className="h-8 w-8 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 sm:p-6 bg-[#f4f6f9] flex-1 overflow-auto flex items-center justify-center">
              {zoomedDocPreview.url.toLowerCase().includes(".pdf") ? (
                <iframe
                  src={zoomedDocPreview.url}
                  title={zoomedDocPreview.title}
                  className="w-full h-[72vh] rounded-lg border border-[#132337]/15 bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={zoomedDocPreview.url}
                  alt={zoomedDocPreview.title}
                  className="max-h-[72vh] w-auto max-w-full object-contain rounded-lg shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Month Calendar Pop-Up Modal */}
      {showAddMonthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/70 backdrop-blur-xs px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#132337]/15">
            <div className="flex items-center justify-between pb-3 border-b border-[#132337]/10">
              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-bold">
                  Synced to Application Window
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#132337]">
                  Select Month to Add
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddMonthModal(false)}
                className="rounded-md border border-[#132337]/20 px-2.5 py-1 text-xs font-semibold hover:bg-[#f4f6f9] cursor-pointer"
              >
                Close
              </button>
            </div>

            <p className="mt-3 text-xs text-[#132337]/70">
              Application Period: <strong>{appStart}</strong> to{" "}
              <strong>{appEnd}</strong>. Only months within this window can be
              added.
            </p>

            <div className="mt-4 flex items-center justify-center gap-2">
              {[2026, 2027].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setPickerYear(yr)}
                  className={`rounded-md px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                    pickerYear === yr
                      ? "bg-[#132337] text-white"
                      : "border border-[#132337]/20 text-[#132337] hover:bg-[#f4f6f9]"
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {MONTH_NAMES.map((name, idx) => {
                const inWindow = isMonthWithinAppWindow(pickerYear, idx);
                const alreadyAdded = examMonths.some(
                  (m) => m.year === pickerYear && m.monthIndex === idx
                );
                return (
                  <button
                    key={name}
                    type="button"
                    disabled={!inWindow}
                    onClick={() => handleSelectMonthFromPicker(pickerYear, idx)}
                    className={`rounded-lg py-2.5 px-2 text-xs font-semibold border transition-colors ${
                      alreadyAdded
                        ? "bg-[#132337] text-white border-[#132337] cursor-pointer"
                        : inWindow
                        ? "bg-[#d4a037]/20 text-[#132337] border-[#d4a037] hover:bg-[#d4a037] cursor-pointer"
                        : "bg-gray-100 text-gray-400 border-transparent cursor-not-allowed"
                    }`}
                  >
                    {name.slice(0, 3)} {pickerYear}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Enlarged Document Image / PDF Pop-up Modal */}
      {zoomedDocPreview && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          onClick={() => setZoomedDocPreview(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-[#132337]/20 overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#132337] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {zoomedDocPreview.title}
                </p>
                <p className="text-xs text-white/70 truncate">
                  {zoomedDocPreview.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedDocPreview(null)}
                aria-label="Close document popup"
                className="h-8 w-8 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 sm:p-6 bg-[#f4f6f9] flex-1 overflow-auto flex items-center justify-center">
              {zoomedDocPreview.url.toLowerCase().includes(".pdf") ? (
                <iframe
                  src={zoomedDocPreview.url}
                  title={zoomedDocPreview.title}
                  className="w-full h-[72vh] rounded-lg border border-[#132337]/15 bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={zoomedDocPreview.url}
                  alt={zoomedDocPreview.title}
                  className="max-h-[72vh] w-auto max-w-full object-contain rounded-lg shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Centered Applicant File Inspector Pop-Up Modal */}
      {selectedApplicant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-[#132337]/15">
            {problemSuccess ? (
              <div className="py-16 flex flex-col items-center justify-center text-center bg-white rounded-2xl">
                <style>{`
                  @keyframes drawCircle {
                    to { stroke-dashoffset: 0; }
                  }
                  @keyframes drawCheck {
                    to { stroke-dashoffset: 0; }
                  }
                  .anim-circle {
                    stroke-dasharray: 166;
                    stroke-dashoffset: 166;
                    animation: drawCircle 0.55s cubic-bezier(0.65, 0, 0.45, 1) forwards;
                  }
                  .anim-check {
                    stroke-dasharray: 48;
                    stroke-dashoffset: 48;
                    animation: drawCheck 0.35s cubic-bezier(0.65, 0, 0.45, 1) 0.48s forwards;
                  }
                `}</style>
                <svg
                  className="h-20 w-20"
                  viewBox="0 0 52 52"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <circle
                    className="anim-circle"
                    cx="26"
                    cy="26"
                    r="24"
                    stroke="#16a34a"
                    strokeWidth="3"
                  />
                  <path
                    className="anim-check"
                    d="M15 27L22.5 34.5L37 19"
                    stroke="#16a34a"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <p className="mt-4 font-serif text-2xl font-semibold text-emerald-700">
                  Sent Successfully
                </p>
                <p className="mt-1 text-xs text-[#132337]/65">
                  Email and portal notification delivered. Closing...
                </p>
              </div>
            ) : (
              <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#132337]/10">
              <div className="flex items-center gap-4">
                {selectedApplicant.documents?.idPhoto?.url ? (
                  <img
                    src={selectedApplicant.documents.idPhoto.url}
                    alt={`${selectedApplicant.firstName} ${selectedApplicant.lastName}`}
                    className="h-16 w-16 rounded-xl object-cover border border-[#132337]/15 shrink-0"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-xl bg-[#132337] text-[#d4a037] font-serif text-2xl font-bold flex items-center justify-center shrink-0">
                    {selectedApplicant.firstName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-bold">
                    Applicant File Inspector
                  </p>
                  <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                    {selectedApplicant.firstName} {selectedApplicant.middleName}{" "}
                    {selectedApplicant.lastName}
                  </h2>
                  <p className="text-xs text-[#132337]/70">
                    {selectedApplicant.program} • {selectedApplicant.mobile} •{" "}
                    {selectedApplicant.email}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start">
                {!isCourseFaculty && (
                  <button
                    type="button"
                    onClick={() => {
                      setProblemMode((v) => !v);
                      setProblemFeedback("");
                    }}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      problemMode
                        ? "bg-amber-600 text-white"
                        : "bg-amber-400 hover:bg-amber-500 text-[#0c1826]"
                    }`}
                  >
                    {problemMode ? "Back to Files" : "Send Problem"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => toggleVerifyApplicant(selectedApplicant.email)}
                  className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  {selectedApplicant.status === "Verified & Approved"
                    ? "Unverify"
                    : "Verify Applicant"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedApplicant(null);
                    setProblemMode(false);
                  }}
                  className="rounded-md border border-[#132337]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#f4f6f9] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            {problemMode ? (
              <div className="mt-6 space-y-5">
                <div className="rounded-xl bg-[#f9fafb] border border-[#132337]/10 p-5 space-y-4">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                      Flag Submitted Paper(s)
                    </p>
                    <p className="mt-1 text-xs text-[#132337]/70">
                      Select the document(s) with an issue, then write a note
                      below. Clicking Send will email{" "}
                      <strong>{selectedApplicant.email}</strong> and
                      post to their portal notifications.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {Object.entries(DOC_LABELS).map(([key, label]) => {
                      const hasFile = Boolean(
                        uploadedFiles[key] || uploadedPreviews[key]
                      );
                      const isSelected = selectedProblemDocs.includes(label);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setSelectedProblemDocs((prev) =>
                              prev.includes(label)
                                ? prev.filter((item) => item !== label)
                                : [...prev, label]
                            )
                          }
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[#132337] text-white border-[#132337]"
                              : hasFile
                                ? "bg-white text-[#132337] border-[#132337]/20 hover:border-[#d4a037]"
                                : "bg-white/60 text-[#132337]/50 border-[#132337]/10 hover:border-[#132337]/30"
                          }`}
                        >
                          {isSelected ? "✓ " : ""}
                          {label}
                          {!hasFile ? " (Missing)" : ""}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#132337] mb-1.5">
                      Problem Details / Instructions for Applicant
                    </label>
                    <textarea
                      rows={4}
                      value={problemMessage}
                      onChange={(e) => setProblemMessage(e.target.value)}
                      placeholder="e.g., Your Form 138 image is blurry and unreadable. Please re-upload a clear scan."
                      className="w-full rounded-xl border border-[#132337]/20 bg-white p-3 text-xs sm:text-sm text-[#132337] focus:border-[#d4a037] focus:outline-none"
                    />
                  </div>

                  {problemFeedback && (
                    <div className="rounded-lg bg-amber-50 border border-amber-300 px-3.5 py-2 text-xs font-semibold text-amber-900">
                      {problemFeedback}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setProblemMode(false)}
                      className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSendingProblem}
                      onClick={handleSendProblem}
                      className="rounded-lg bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 text-white px-5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      {isSendingProblem ? "Sending..." : "Send"}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>

            <div className="mt-4 flex items-center gap-2 border-b border-[#132337]/10 pb-3">
              <button
                type="button"
                onClick={() => setInspectorTab("documents")}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  inspectorTab === "documents"
                    ? "bg-[#132337] text-white"
                    : "bg-[#f4f6f9] text-[#132337] hover:bg-[#132337]/10"
                }`}
              >
                Documents &amp; Files
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab("info")}
                className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  inspectorTab === "info"
                    ? "bg-[#132337] text-white"
                    : "bg-[#f4f6f9] text-[#132337] hover:bg-[#132337]/10"
                }`}
              >
                Student Information
              </button>
            </div>

            {inspectorTab === "info" ? (
              <div className="mt-5 space-y-5 text-xs">
                <div className="rounded-xl bg-[#f9fafb] border border-[#132337]/10 p-4 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                    Personal &amp; Address Details
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[#132337]/60">Date of Birth / Sex:</span>
                      <p className="font-semibold text-[#132337]">
                        {selectedApplicant.dob || "—"} •{" "}
                        {selectedApplicant.sex || "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#132337]/60">Place of Birth:</span>
                      <p className="font-semibold text-[#132337]">
                        {formatFacAddress(
                          selectedApplicant.addressInfo?.birthAddress
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#132337]/60">Current Address:</span>
                      <p className="font-semibold text-[#132337]">
                        {formatFacAddress(
                          selectedApplicant.addressInfo?.currentAddress
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#132337]/60">Permanent Address:</span>
                      <p className="font-semibold text-[#132337]">
                        {formatFacAddress(
                          selectedApplicant.addressInfo?.permanentAddress
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[#f9fafb] border border-[#132337]/10 p-4 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                    Family &amp; Guardian Information
                  </p>
                  {selectedApplicant.familyInfo ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="text-[#132337]/60">Father:</span>
                        <p className="font-semibold text-[#132337]">
                          {[
                            selectedApplicant.familyInfo.fatherFirstName,
                            selectedApplicant.familyInfo.fatherMiddleName,
                            selectedApplicant.familyInfo.fatherLastName,
                          ]
                            .filter(Boolean)
                            .join(" ") || "—"}{" "}
                          ({String(selectedApplicant.familyInfo.fatherOccupation || "—")})
                        </p>
                        <p className="text-[#132337]/75">
                          {String(selectedApplicant.familyInfo.fatherContact || "—")} •{" "}
                          {String(selectedApplicant.familyInfo.fatherAddress || "—")}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#132337]/60">Mother (Maiden Name):</span>
                        <p className="font-semibold text-[#132337]">
                          {[
                            selectedApplicant.familyInfo.motherFirstName,
                            selectedApplicant.familyInfo.motherMiddleName,
                            selectedApplicant.familyInfo.motherLastName,
                          ]
                            .filter(Boolean)
                            .join(" ") || "—"}{" "}
                          ({String(selectedApplicant.familyInfo.motherOccupation || "—")})
                        </p>
                        <p className="text-[#132337]/75">
                          {String(selectedApplicant.familyInfo.motherContact || "—")} •{" "}
                          {String(selectedApplicant.familyInfo.motherAddress || "—")}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#132337]/60">Legal Guardian:</span>
                        <p className="font-semibold text-[#132337]">
                          {String(selectedApplicant.familyInfo.guardianFullName || "—")}{" "}
                          ({String(selectedApplicant.familyInfo.guardianRelationship || "—")})
                        </p>
                        <p className="text-[#132337]/75">
                          {String(selectedApplicant.familyInfo.guardianContact || "—")} •{" "}
                          {String(selectedApplicant.familyInfo.guardianAddress || "—")}
                        </p>
                      </div>
                      <div>
                        <span className="text-[#132337]/60">Household Info:</span>
                        <p className="font-semibold text-[#132337]">
                          Siblings: {String(selectedApplicant.familyInfo.numberOfSiblings ?? "—")} •
                          Birth Order: {String(selectedApplicant.familyInfo.birthOrder || "—")}
                        </p>
                        <p className="text-[#132337]/75">
                          Income: {String(selectedApplicant.familyInfo.monthlyHouseholdIncome || "—")}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[#132337]/60">
                      No family information submitted yet.
                    </p>
                  )}
                </div>

                <div className="rounded-xl bg-[#f9fafb] border border-[#132337]/10 p-4 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                    Academic Background
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[#132337]/60">Elementary School:</span>
                      <p className="font-semibold text-[#132337]">
                        {selectedApplicant.elementaryBackground?.schoolName || "—"}{" "}
                        {selectedApplicant.elementaryBackground?.yearGraduated
                          ? `(${selectedApplicant.elementaryBackground.yearGraduated})`
                          : ""}
                      </p>
                      <p className="text-[#132337]/75">
                        {[
                          selectedApplicant.elementaryBackground?.location,
                          selectedApplicant.elementaryBackground?.barangay,
                          selectedApplicant.elementaryBackground?.city,
                          selectedApplicant.elementaryBackground?.province,
                          selectedApplicant.elementaryBackground?.country,
                        ]
                          .filter(Boolean)
                          .join(", ") || "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#132337]/60">Senior High School:</span>
                      <p className="font-semibold text-[#132337]">
                        {selectedApplicant.shsBackground?.shsName || "—"}{" "}
                        {selectedApplicant.shsBackground?.strand
                          ? `• ${selectedApplicant.shsBackground.strand}`
                          : ""}
                      </p>
                      <p className="text-[#132337]/75">
                        LRN: {selectedApplicant.shsBackground?.lrn || "—"} • GWA:{" "}
                        {selectedApplicant.shsBackground?.gwa || "—"} •{" "}
                        {selectedApplicant.shsBackground?.yearGraduated || "—"}
                      </p>
                      <p className="text-[#132337]/75">
                        {selectedApplicant.shsBackground?.shsAddress || "—"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#132337]/65">
                  Click a Document to Inspect &amp; Check
                </p>
                {Object.entries(DOC_LABELS).map(([key, label]) => {
                  const fileName = uploadedFiles[key];
                  const isChecked = !!checkedDocs[key];
                  return (
                    <div
                      key={key}
                      onClick={() => setInspectedDocKey(key)}
                      className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        inspectedDocKey === key
                          ? "border-[#132337] bg-[#f4f6f9]"
                          : "border-[#132337]/15 hover:border-[#d4a037]"
                      }`}
                    >
                      <div>
                        <p className="text-xs sm:text-sm font-semibold text-[#132337]">
                          {label}
                        </p>
                        <p className="text-[11px] text-[#132337]/65 font-mono">
                          {fileName || "No file attached yet"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setCheckedDocs((prev) => ({
                            ...prev,
                            [key]: !prev[key],
                          }));
                        }}
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                          isChecked
                            ? "bg-emerald-600 text-white"
                            : "bg-[#132337]/10 text-[#132337]"
                        }`}
                      >
                        {isChecked ? "✓ Checked" : "Mark Checked"}
                      </button>
                    </div>
                  );
                })}
                {selectedApplicant.hasCourseSignature && (
                  <div
                    aria-disabled="true"
                    className="rounded-xl border border-[#132337]/15 bg-slate-50 p-3.5 flex items-center justify-between gap-3 cursor-not-allowed select-none opacity-85"
                  >
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-[#132337]">
                        Applicant E-Signature
                      </p>
                      <p className="text-[11px] text-[#132337]/65">
                        Student signature submitted — confidential (cannot be
                        opened or viewed)
                      </p>
                    </div>
                    <span className="rounded-full bg-[#132337]/10 text-[#132337]/75 px-3 py-1 text-[11px] font-semibold shrink-0">
                      Confidential
                    </span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-xl bg-[#f9fafb] border border-[#132337]/15 p-5 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#d4a037]">
                  Document Preview
                </p>
                {inspectedDocKey ? (
                  <>
                    <p className="font-serif text-lg font-semibold text-[#132337]">
                      {DOC_LABELS[inspectedDocKey]}
                    </p>
                    <p className="text-xs font-mono text-[#132337]/70">
                      File:{" "}
                      {uploadedFiles[inspectedDocKey] || "Not uploaded yet"}
                    </p>
                    {uploadedPreviews[inspectedDocKey] ? (
                      uploadedPreviews[inspectedDocKey]
                        .toLowerCase()
                        .includes(".pdf") ? (
                        <div className="space-y-2">
                          <iframe
                            src={uploadedPreviews[inspectedDocKey]}
                            title={DOC_LABELS[inspectedDocKey]}
                            className="mt-2 w-full h-64 rounded-lg border border-[#132337]/15 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedDocPreview({
                                title: DOC_LABELS[inspectedDocKey],
                                fileName: uploadedFiles[inspectedDocKey] || "",
                                url: uploadedPreviews[inspectedDocKey],
                              })
                            }
                            className="w-full rounded-lg border border-[#132337]/20 bg-white hover:bg-[#f4f6f9] py-1.5 text-xs font-semibold text-[#132337] cursor-pointer"
                          >
                            Enlarge Document Preview &rsaquo;
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedDocPreview({
                              title: DOC_LABELS[inspectedDocKey],
                              fileName: uploadedFiles[inspectedDocKey] || "",
                              url: uploadedPreviews[inspectedDocKey],
                            })
                          }
                          className="mt-2 block w-full group relative cursor-zoom-in text-left"
                        >
                          <img
                            src={uploadedPreviews[inspectedDocKey]}
                            alt={DOC_LABELS[inspectedDocKey]}
                            className="w-full max-h-64 object-contain rounded-lg border border-[#132337]/15 bg-white group-hover:opacity-90 transition-opacity"
                          />
                          <span className="mt-1.5 block text-center text-[11px] font-semibold text-[#132337]/65 group-hover:text-[#132337]">
                            Click image to enlarge
                          </span>
                        </button>
                      )
                    ) : (
                      <div className="mt-2 rounded-lg border border-dashed border-[#132337]/25 bg-white p-8 text-center text-xs text-[#132337]/60">
                        {uploadedFiles[inspectedDocKey]
                          ? `Ready for Registrar review: ${uploadedFiles[inspectedDocKey]}`
                          : "Applicant has not attached this document yet."}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#132337]/65">
                    Select any document on the left to inspect its filename,
                    preview image, and mark it as checked.
                  </p>
                )}
              </div>
            </div>
            )}
            </>
            )}
            </>
            )}
          </div>
        </div>
      )}

      {/* Enlarged Document Image / PDF Pop-up Modal */}
      {zoomedDocPreview && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          onClick={() => setZoomedDocPreview(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-[#132337]/20 overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#132337] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {zoomedDocPreview.title}
                </p>
                <p className="text-xs text-white/70 truncate">
                  {zoomedDocPreview.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomedDocPreview(null)}
                aria-label="Close document popup"
                className="h-8 w-8 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 sm:p-6 bg-[#f4f6f9] flex-1 overflow-auto flex items-center justify-center">
              {zoomedDocPreview.url.toLowerCase().includes(".pdf") ? (
                <iframe
                  src={zoomedDocPreview.url}
                  title={zoomedDocPreview.title}
                  className="w-full h-[72vh] rounded-lg border border-[#132337]/15 bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={zoomedDocPreview.url}
                  alt={zoomedDocPreview.title}
                  className="max-h-[72vh] w-auto max-w-full object-contain rounded-lg shadow-sm"
                />
              )}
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
                Admission Faculty
              </p>
            </div>
          </div>

          <div className="p-6 border-b border-white/10 bg-[#0c1826]/60">
            <p className="text-[10px] uppercase tracking-[0.18em] text-white/50">
              Administrator
            </p>
            <p className="mt-1 font-serif text-lg font-semibold text-white">
              {faculty.title}
            </p>
            <p className="mt-1 text-xs text-[#d4a037]">{faculty.department}</p>
          </div>

          <nav className="p-4 space-y-1.5 text-sm">
            <button
              type="button"
              onClick={() => setActiveTab("exam-dates")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "exam-dates"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Exam Date Manager
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("applicants")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "applicants"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Applicant Reviews
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("admission-test")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "admission-test"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Admission Forms
            </button>
            {!isCourseFaculty && (
              <button
                type="button"
                onClick={() => setActiveTab("course-exams")}
                className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                  activeTab === "course-exams"
                    ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                    : "text-white/80 hover:bg-white/10"
                }`}
              >
                Course Faculty Exams
              </button>
            )}
            {isCourseFaculty && ([
              { id: "accept-students", label: "Accept Students" },
              { id: "student-sections", label: "Student Sections" },
              { id: "assign-subjects", label: "Assign Subjects" },
            ] as const).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
                className={`w-full cursor-pointer rounded-lg px-4 py-2.5 text-left font-medium transition-colors ${
                  activeTab === id ? "bg-[#d4a037] font-semibold text-[#0c1826]" : "text-white/80 hover:bg-white/10"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 w-full lg:w-72">
          <button
            type="button"
            onClick={onLogout}
            className="w-full rounded-lg border border-white/20 py-2 text-xs font-semibold text-white hover:bg-white hover:text-[#132337] transition-colors cursor-pointer"
          >
            Log Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header (No Search Bar here) */}
        <header className="sticky top-0 z-30 bg-white border-b border-[#132337]/10 px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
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

            <span className="text-xs uppercase tracking-[0.2em] font-semibold text-[#132337]/75">
              Learn • Grow • Achieve
            </span>
          </div>

          <div className="flex items-center gap-3">
            <NotificationBell
              items={facultyNotifications}
              loading={isLoadingFacultyNotifs}
              onMarkRead={(id) => {
                setFacultyNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
                );
                fetch("/api/notifications", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id }),
                }).catch(() => {});
              }}
              onMarkAllRead={() => {
                setFacultyNotifications((prev) =>
                  prev.map((n) => ({ ...n, unread: false }))
                );
                fetch("/api/notifications", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ markAll: true }),
                }).catch(() => {});
              }}
            />
            <span className="hidden sm:inline text-xs sm:text-sm font-medium text-[#132337]">
              Welcome,{" "}
              <span className="font-semibold">
                {faculty.firstName
                  ? `${faculty.firstName} ${faculty.lastName ?? ""}`.trim()
                  : faculty.fullName || faculty.email}
              </span>
            </span>
            <div className="h-9 w-9 rounded-full bg-[#132337] text-[#d4a037] font-serif text-base font-bold flex items-center justify-center ring-2 ring-[#d4a037]/50">
              {(faculty.firstName || faculty.fullName || faculty.email || "A")
                .charAt(0)
                .toUpperCase()}
            </div>
          </div>
        </header>

        <main className="flex-1 p-6 sm:p-8 max-w-6xl mx-auto w-full space-y-6">
          {activeTab === "exam-dates" && (
            <>
              <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#132337]/10">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                      {isCourseFaculty
                        ? "Course Schedule Control"
                        : "Faculty Schedule Control"}
                    </p>
                    <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#132337]">
                      {isCourseFaculty
                        ? "Configure Course Exam Dates & Sessions"
                        : "Configure Official Exam Dates & Sessions"}
                    </h1>
                    <p className="mt-1 text-xs text-[#132337]/65">
                      {isCourseFaculty
                        ? `Course exam dates are synced to your Course Application Period (${appStart} to ${appEnd}). Publishing updates your Course Exam Schedule.`
                        : `Exam dates are synced to your Application Period (${appStart} to ${appEnd}). Publishing updates the Student Exam Calendar.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={datesSaved || isPublishingDates}
                    onClick={handlePublishExamDates}
                    className="shrink-0 rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {isPublishingDates
                      ? "Publishing..."
                      : datesSaved
                      ? isCourseFaculty
                        ? "Course Exam Dates Published"
                        : "Exam Dates Published"
                      : isCourseFaculty
                      ? "Publish Course Exam Dates"
                      : "Publish Exam Dates"}
                  </button>
                </div>

                {datesSaved && (
                  <div className="mt-5 rounded-xl bg-[#132337] text-white px-5 py-3 text-xs font-medium border-l-4 border-[#d4a037]">
                    {isCourseFaculty
                      ? "Course exam dates and session times published for your program!"
                      : "Exam dates and session times published! Students can now select them on their Exam Calendar."}
                  </div>
                )}

                <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {isLoadingExamSettings ? (
                    <>
                      <div className="lg:col-span-8 rounded-xl border border-[#132337]/15 p-5 bg-[#f9fafb] animate-pulse">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                          <div className="h-7 w-40 rounded-md bg-[#132337]/10" />
                          <div className="flex flex-wrap items-center gap-1.5">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <div
                                key={idx}
                                className="h-7 w-16 rounded-md bg-[#132337]/10"
                              />
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-7 gap-1.5 mb-2">
                          {WEEKDAYS.map((day) => (
                            <div
                              key={day}
                              className="h-6 rounded bg-[#132337]/5"
                            />
                          ))}
                        </div>
                        <div className="grid grid-cols-7 gap-1.5">
                          {Array.from({ length: 35 }).map((_, idx) => (
                            <div
                              key={idx}
                              className="h-11 rounded-lg bg-[#132337]/10"
                            />
                          ))}
                        </div>
                      </div>
                      <div className="lg:col-span-4 space-y-4 animate-pulse">
                        <div className="rounded-xl bg-[#132337]/15 p-5 h-32" />
                        <div className="rounded-xl border border-[#132337]/15 p-5 bg-[#f9fafb] h-48" />
                      </div>
                    </>
                  ) : (
                    <>
                  <div className="lg:col-span-8 rounded-xl border border-[#132337]/15 p-5 bg-[#f9fafb]">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <h2 className="font-serif text-xl font-semibold text-[#132337]">
                        {currentMonth.label}
                      </h2>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {examMonths.map((m, idx) => (
                          <div
                            key={m.label}
                            className={`inline-flex items-center rounded-md text-xs font-semibold transition-colors ${
                              monthIdx === idx
                                ? "bg-[#132337] text-white"
                                : "bg-white text-[#132337] border border-[#132337]/15 hover:bg-[#132337]/5"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSwitchMonth(idx)}
                              className="px-3 py-1.5 cursor-pointer"
                            >
                              {m.label.split(" ")[0]}
                            </button>
                            {canRemoveMonth(m) && (
                              <button
                                type="button"
                                onClick={() => handleRemoveMonth(idx)}
                                aria-label={`Remove ${m.label}`}
                                title={`Remove ${m.label}`}
                                className="pr-2 pl-0.5 py-1.5 text-[11px] opacity-65 hover:opacity-100 cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => setShowAddMonthModal(true)}
                          className="rounded-md bg-[#d4a037]/20 hover:bg-[#d4a037] text-[#132337] border border-[#d4a037] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          + Add Month
                        </button>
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
                      {isSwitchingMonth
                        ? monthDays.map((day) => (
                            <div
                              key={`skel-${day}`}
                              className="h-11 rounded-lg bg-[#132337]/10 animate-pulse"
                            />
                          ))
                        : monthDays.map((day) => {
                        const inWindow = isDayWithinAppWindow(
                          currentMonth.year,
                          currentMonth.monthIndex,
                          day
                        );
                        const isEnabled =
                          currentMonth.availableDays.includes(day);
                        const isCourseDeadlineDay = Boolean(
                          validCourseDeadline &&
                            validCourseDeadline.getFullYear() ===
                              currentMonth.year &&
                            validCourseDeadline.getMonth() ===
                              currentMonth.monthIndex &&
                            validCourseDeadline.getDate() === day
                        );
                        const isBlockedByDeadline = isOnOrBeforeCourseDeadline(
                          currentMonth.year,
                          currentMonth.monthIndex,
                          day
                        );
                        const isDisabled = !inWindow || isBlockedByDeadline;
                        return (
                          <button
                            key={day}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => toggleExamDay(day)}
                            title={
                              isCourseDeadlineDay
                                ? courseSubmissionLabel
                                : isBlockedByDeadline
                                ? "Cannot schedule before Test Submission Deadline"
                                : undefined
                            }
                            className={`h-11 rounded-lg text-xs font-semibold flex flex-col items-center justify-center transition-all ${
                              isCourseDeadlineDay
                                ? hasSubmittedCourseTest
                                  ? "bg-emerald-700 text-white ring-2 ring-emerald-300 cursor-not-allowed"
                                  : courseSubmissionLoaded
                                    ? "bg-red-600 text-white ring-2 ring-red-300 cursor-not-allowed"
                                    : "bg-slate-100 text-slate-600 cursor-not-allowed"
                                : isDisabled
                                ? "bg-gray-100 text-gray-300 border border-transparent cursor-not-allowed"
                                : isEnabled
                                ? "bg-[#132337] text-white ring-2 ring-[#d4a037] cursor-pointer"
                                : "bg-white text-[#132337]/75 border border-[#132337]/10 hover:border-[#d4a037] cursor-pointer"
                            }`}
                          >
                            <span>{day}</span>
                            {isCourseDeadlineDay ? (
                              <>
                                <span className="sr-only">, {courseSubmissionLabel}</span>
                                {hasSubmittedCourseTest ? <span aria-hidden="true" className="leading-none">✓</span>
                                  : courseSubmissionLoaded && <span aria-hidden="true" className="mt-0.5 h-1 w-1 rounded-full bg-white" />}
                              </>
                            ) : (
                              isEnabled &&
                              !isDisabled && (
                                <span className="h-1 w-1 rounded-full bg-[#d4a037] mt-0.5" />
                              )
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {courseSubmissionLoaded && validCourseDeadline && !hasSubmittedCourseTest && (
                      <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                        {deadlinePassed ? MISSED_COURSE_DEADLINE : <>
                          <strong>Test Submission Deadline:</strong>{" "}
                          {validCourseDeadline.toLocaleString(undefined, {
                            month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
                          })}
                        </>}
                      </p>
                    )}
                    {courseSubmissionState === "error" && validCourseDeadline && !hasSubmittedCourseTest && (
                      <p role="status" className="mt-3 text-xs text-slate-600">Could not check test submission status. Reload the page to try again.</p>
                    )}
                  </div>

                  {/* Right Side: Active Dates + Morning / Afternoon Sessions */}
                  <div className="lg:col-span-4 space-y-4">
                    <div className="rounded-xl bg-[#132337] text-white p-5 space-y-3 border-l-4 border-[#d4a037]">
                      <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-semibold">
                        Active Dates in {currentMonth.label}
                      </p>
                      {currentMonth.availableDays.length === 0 ? (
                        <p className="text-xs text-white/70">
                          No exam dates selected for this month yet.
                        </p>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-2">
                            {currentMonth.availableDays.map((d) => {
                              const isFocused = focusedDay === d;
                              return (
                                <button
                                  key={d}
                                  type="button"
                                  onClick={() =>
                                    setFocusedDay((prev) =>
                                      prev === d ? null : d
                                    )
                                  }
                                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                    isFocused
                                      ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                                      : "bg-white/10 text-[#d4a037] hover:bg-white/20"
                                  }`}
                                >
                                  {currentMonth.label.split(" ")[0]} {d},{" "}
                                  {currentMonth.year}
                                </button>
                              );
                            })}
                          </div>
                          <p className="text-[11px] text-white/60">
                            Click a date pill above to customize its specific
                            exam time slots.
                          </p>
                        </>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#132337]/15 p-5 bg-[#f9fafb] space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                          {focusedDay !== null &&
                          currentMonth.availableDays.includes(focusedDay)
                            ? `Sessions for ${currentMonth.label.split(" ")[0]} ${focusedDay}`
                            : "Default Exam Sessions"}
                        </p>
                        {focusedDay !== null &&
                          currentMonth.availableDays.includes(focusedDay) && (
                            <button
                              type="button"
                              onClick={() => setFocusedDay(null)}
                              className="text-[11px] font-semibold text-[#132337]/65 hover:text-[#132337] underline cursor-pointer"
                            >
                              Edit Default
                            </button>
                          )}
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeSessionConfig.morningEnabled}
                            onChange={(e) =>
                              updateActiveSessionConfig((prev) => ({
                                ...prev,
                                morningEnabled: e.target.checked,
                              }))
                            }
                          />
                          <span>Enable Morning Session</span>
                        </label>
                        <input
                          type="text"
                          disabled={!activeSessionConfig.morningEnabled}
                          value={activeSessionConfig.morningTime}
                          onChange={(e) =>
                            updateActiveSessionConfig((prev) => ({
                              ...prev,
                              morningTime: e.target.value,
                            }))
                          }
                          className="w-full rounded-md border border-[#132337]/20 bg-white px-3 py-1.5 text-xs disabled:opacity-50"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeSessionConfig.afternoonEnabled}
                            onChange={(e) =>
                              updateActiveSessionConfig((prev) => ({
                                ...prev,
                                afternoonEnabled: e.target.checked,
                              }))
                            }
                          />
                          <span>Enable Afternoon Session</span>
                        </label>
                        <input
                          type="text"
                          disabled={!activeSessionConfig.afternoonEnabled}
                          value={activeSessionConfig.afternoonTime}
                          onChange={(e) =>
                            updateActiveSessionConfig((prev) => ({
                              ...prev,
                              afternoonTime: e.target.value,
                            }))
                          }
                          className="w-full rounded-md border border-[#132337]/20 bg-white px-3 py-1.5 text-xs disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>
                    </>
                  )}
                </div>
              </section>

              {/* Application Dates Section Under Exam Calendar */}
              <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
                <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                  {isCourseFaculty
                    ? "Course Window & Deadlines"
                    : "Admissions Window & Deadlines"}
                </p>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                  {isCourseFaculty
                    ? "Course Exam Application Dates"
                    : "AY 2027–2028 Application Dates"}
                </h2>
                <p className="mt-1 text-xs text-[#132337]/65">
                  {isCourseFaculty
                    ? "Configure your course exam application period, scholarship deadline, and document submission cutoff. Course exam calendar months and dates sync automatically with this window."
                    : "Configure the application period, merit scholarship deadline, and document submission cutoff. Exam calendar months and dates sync automatically with this window."}
                </p>

                <form onSubmit={handleSaveAppDates} className="mt-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Applications Open Date
                      </label>
                      <input
                        required
                        type="date"
                        min={minCourseAppDate || undefined}
                        value={appStart}
                        onChange={(e) => {
                          setAppStart(e.target.value);
                          setAppSaved(false);
                          setAppDateError("");
                        }}
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Applications Close Date
                      </label>
                      <input
                        required
                        type="date"
                        min={minCourseAppDate || undefined}
                        value={appEnd}
                        onChange={(e) => {
                          setAppEnd(e.target.value);
                          setAppSaved(false);
                          setAppDateError("");
                        }}
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Merit Scholarship Filing Deadline
                      </label>
                      <input
                        required
                        type="date"
                        min={minCourseAppDate || undefined}
                        value={scholarshipDeadline}
                        onChange={(e) => {
                          setScholarshipDeadline(e.target.value);
                          setAppSaved(false);
                          setAppDateError("");
                        }}
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Document Submission Cutoff
                      </label>
                      <input
                        required
                        type="date"
                        min={minCourseAppDate || undefined}
                        value={docsCutoff}
                        onChange={(e) => {
                          setDocsCutoff(e.target.value);
                          setAppSaved(false);
                          setAppDateError("");
                        }}
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm"
                      />
                    </div>
                    {isCourseFaculty && (
                      <div>
                        <label className="block text-xs font-semibold mb-1">
                          Signature Submission Deadline
                        </label>
                        <input
                          type="date"
                          min={minCourseAppDate || undefined}
                          value={requirementDeadline}
                          onChange={(e) => {
                            setRequirementDeadline(e.target.value);
                            setAppSaved(false);
                            setAppDateError("");
                          }}
                          className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm"
                        />
                        <p className="mt-1 text-[11px] text-[#132337]/60">
                          Exam dates cannot be set on this day or the next day
                          (minimum 2 days after).
                        </p>
                      </div>
                    )}
                  </div>

                  {appDateError && (
                    <div className="rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-xs font-medium">
                      {appDateError}
                    </div>
                  )}

                  {appSaved && (
                    <div className="rounded-xl bg-[#132337] text-white px-4 py-3 text-xs font-medium border-l-4 border-[#d4a037]">
                      Application dates saved and synced with the Exam Calendar!
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={appSaved || isSavingAppDates}
                    className="rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    {isSavingAppDates
                      ? "Saving..."
                      : appSaved
                      ? "Application Dates Saved"
                      : "Save Application Dates"}
                  </button>
                </form>
              </section>
            </>
          )}

          {activeTab === "applicants" && (
            <section className="flex flex-col rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 h-[calc(100vh-8.5rem)] min-h-[460px]">
              <div className="shrink-0">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-[#132337]/10">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                      Shared Applicant Submissions
                    </p>
                    <h1 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                      College Applicant Review Queue
                    </h1>
                  </div>

                  {/* Search & Status Filter Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full md:w-auto">
                    <div className="w-full sm:w-72 relative">
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search applicant name, program, or email..."
                        className="w-full rounded-full border border-[#132337]/20 bg-[#f4f6f9] px-4 py-2 text-xs sm:text-sm focus:bg-white focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {(
                    [
                      "All",
                      "For Verification",
                      "Waiting to be Updated",
                      "Verified & Approved",
                      "Disqualified",
                    ] as const
                  ).map((statusOpt) => {
                    const active = statusFilter === statusOpt;
                    const count =
                      statusOpt === "All"
                        ? applicants.length
                        : statusOpt === "Disqualified"
                          ? applicants.filter((a) => isApplicantDisqualified(a))
                              .length
                          : applicants.filter((a) => a.status === statusOpt).length;
                    return (
                      <button
                        key={statusOpt}
                        type="button"
                        onClick={() => setStatusFilter(statusOpt)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? statusOpt === "Disqualified"
                              ? "bg-red-700 text-white border-red-700"
                              : "bg-[#132337] text-white border-[#132337]"
                            : statusOpt === "Disqualified"
                              ? "bg-red-50 text-red-700 border-red-200 hover:border-red-400"
                              : "bg-[#f4f6f9] text-[#132337]/80 border-[#132337]/15 hover:border-[#d4a037]"
                        }`}
                      >
                        {statusOpt} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex-1 min-h-0 overflow-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_rgba(19,35,55,0.15)]">
                    <tr className="text-[11px] uppercase tracking-wider text-[#132337]/60">
                      <th className="py-3 pr-4">Applicant Name</th>
                      <th className="py-3 pr-4">Program</th>
                      <th className="py-3 pr-4">Intake</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 pr-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(isLoadingApplicants || isSearchingApplicants) ? (
                      Array.from({ length: 8 }).map((_, idx) => (
                        <tr key={`skeleton-${idx}`} className="border-b border-[#132337]/10 animate-pulse">
                          <td className="py-4 pr-4">
                            <div className="h-4 w-44 rounded bg-slate-200" />
                            <div className="mt-1.5 h-3 w-52 rounded bg-slate-100" />
                          </td>
                          <td className="py-4 pr-4">
                            <div className="h-4 w-32 rounded bg-slate-200" />
                          </td>
                          <td className="py-4 pr-4">
                            <div className="h-4 w-28 rounded bg-slate-200" />
                          </td>
                          <td className="py-4 pr-4">
                            <div className="h-6 w-28 rounded-full bg-slate-200" />
                          </td>
                          <td className="py-4 pr-3 text-right">
                            <div className="inline-flex gap-2">
                              <div className="h-7 w-20 rounded-md bg-slate-200" />
                              <div className="h-7 w-16 rounded-md bg-slate-200" />
                            </div>
                          </td>
                        </tr>
                      ))
                    ) : (
                    filteredApplicants.map((app) => (
                      <tr
                        key={app.email}
                        className="border-b border-[#132337]/10"
                      >
                        <td className="py-4 pr-4">
                          <p className="font-semibold">
                            {app.firstName} {app.middleName} {app.lastName}
                          </p>
                          <p className="text-[11px] text-[#132337]/60">
                            {app.email}
                          </p>
                        </td>
                        <td className="py-4 pr-4">{app.program}</td>
                        <td className="py-4 pr-4">{app.intake}</td>
                        <td className="py-4 pr-4">
                          {(() => {
                            const dqRecord =
                              disqualificationsByEmail[app.email.toLowerCase()];
                            const dq =
                              app.status === "Disqualified" || Boolean(dqRecord);
                            const pendingCreds =
                              app.credentialsSubmitted === false;
                            return (
                              <div>
                                <span
                                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                    dq
                                      ? "bg-red-100 text-red-800"
                                      : pendingCreds
                                        ? "bg-slate-100 text-slate-700"
                                        : app.status === "Verified & Approved"
                                          ? "bg-emerald-100 text-emerald-800"
                                          : app.status === "Waiting to be Updated"
                                            ? "bg-orange-100 text-orange-800"
                                            : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {dq
                                    ? "Disqualified"
                                    : pendingCreds
                                      ? "Pending Credentials"
                                      : app.status}
                                </span>
                                {dqRecord?.reason && (
                                  <p className="mt-1 text-[11px] text-red-700 max-w-xs">
                                    {dqRecord.reason}
                                  </p>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-4 pr-3 text-right space-x-2 whitespace-nowrap">
                          {app.credentialsSubmitted === false ? (
                            <span className="text-xs italic font-medium text-[#132337]/55 pr-1">
                              Credentials not submitted
                            </span>
                          ) : app.status === "Waiting to be Updated" ? (
                            <span className="text-xs italic font-medium text-[#132337]/55 pr-1">
                              Waiting to be updated
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openApplicantInspector(app)}
                                className="rounded-md border border-[#132337]/25 px-3 py-1.5 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
                              >
                                Inspect Files
                              </button>
                              {app.status === "Verified & Approved" ? (
                                <span className="inline-block rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 px-3.5 py-1.5 text-xs font-semibold">
                                  Verified
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => toggleVerifyApplicant(app.email)}
                                  className="rounded-md bg-[#132337] hover:bg-[#0c1826] text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
                                >
                                  Verify
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {isCourseFaculty && activeTab === "accept-students" && <AcceptStudents />}
          {isCourseFaculty && activeTab === "student-sections" && <StudentSections />}
          {isCourseFaculty && activeTab === "assign-subjects" && <AssignSubjects />}
          {activeTab === "admission-test" && <AdmissionTestBuilder onTestSaved={(test, id) => {
            setAdmissionTestsList((current) => {
              const remaining = current.filter((entry) => entry.id !== id);
              return test ? [test, ...remaining] : remaining;
            });
          }} />}

          {activeTab === "course-exams" && !isCourseFaculty && (
            <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[#132337]/10">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
                    Departmental Programs &amp; Cut-offs
                  </p>
                  <h1 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                    Course Faculty Exams
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-[#132337]/70">
                    Set the test submission deadline for Course Faculty and
                    monitor whether each program has published its test.
                  </p>
                </div>

                <div className="rounded-xl border border-[#132337]/15 bg-[#f9fafb] p-3.5 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#132337]/70">
                    Test Submission Deadline (Default = Auto-Submit Result Date)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="datetime-local"
                      value={(() => {
                        if (!courseSubmissionDeadline) return "";
                        const d = new Date(courseSubmissionDeadline);
                        if (Number.isNaN(d.getTime())) return "";
                        const pad = (n: number) => String(n).padStart(2, "0");
                        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                      })()}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCourseSubmissionDeadline(
                          val ? new Date(val).toISOString() : ""
                        );
                      }}
                      className="rounded-lg border border-[#132337]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSavingCourseDeadline}
                      onClick={() =>
                        void saveCourseFacultyDeadline(courseSubmissionDeadline)
                      }
                      className="rounded-lg bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      {isSavingCourseDeadline ? "Saving..." : "Save Deadline"}
                    </button>
                    {defaultCourseDeadline && (
                      <button
                        type="button"
                        onClick={() => {
                          setCourseSubmissionDeadline(defaultCourseDeadline);
                          void saveCourseFacultyDeadline(defaultCourseDeadline);
                        }}
                        className="rounded-lg border border-[#132337]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#132337]/80 hover:bg-[#f4f6f9] cursor-pointer"
                      >
                        Return to Default
                      </button>
                    )}
                    {courseDeadlineSaved && (
                      <span className="text-xs font-semibold text-emerald-700">
                        Saved
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {COURSE_GPA_REQUIREMENTS.map((course) => {
                  const code = course.id.replace("CRS-", "").toLowerCase();
                  const publishedTest = admissionTestsList.find(
                    (t) =>
                      t.status === "published" &&
                      (t.subject.toLowerCase() === course.name.toLowerCase() ||
                        t.courseId?.toLowerCase() === course.id.toLowerCase() ||
                        t.createdBy?.toLowerCase() ===
                          `${code}.faculty@jdjs.edu`)
                  );
                  const publishedForCourse = Boolean(publishedTest);
                  const isGreyedOut = deadlinePassed && !publishedForCourse;
                  return (
                    <div
                      key={course.id}
                      onClick={() => {
                        if (publishedTest) setPreviewCourseTest(publishedTest);
                      }}
                      className={`rounded-xl border p-4 space-y-2.5 transition-all ${
                        isGreyedOut
                          ? "border-slate-200 bg-slate-100 opacity-50 grayscale"
                          : publishedForCourse
                            ? "border-[#132337]/15 bg-[#f9fafb] cursor-pointer hover:border-[#d4a037] hover:shadow-md"
                            : "border-[#132337]/15 bg-[#f9fafb]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-base font-semibold text-[#132337]">
                          {course.name}
                        </h3>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {course.isBoardCourse && (
                            <span className="rounded-full bg-[#d4a037]/20 text-[#8a6510] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                              Board
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              publishedForCourse
                                ? "bg-emerald-100 text-emerald-800"
                                : isGreyedOut
                                  ? "bg-slate-200 text-slate-600"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {publishedForCourse
                              ? "Published"
                              : isGreyedOut
                                ? "Closed"
                                : "Pending"}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-[#132337]/75 space-y-1">
                        <p>
                          Minimum GPA:{" "}
                          <strong className="text-[#132337]">
                            {course.minGpa.toFixed(2)} / 4.00
                          </strong>
                        </p>
                        <p>
                          Course Faculty:{" "}
                          <span className="font-mono text-[11px] text-[#132337]">
                            {code}.faculty@jdjs.edu
                          </span>
                        </p>
                        {publishedForCourse && (
                          <p className="pt-1 text-[11px] font-semibold text-[#d4a037]">
                            Click card to preview test
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          {previewCourseTest && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 sm:p-6">
              <div className="relative w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#f4f6f9] p-5 sm:p-7 shadow-2xl border border-[#132337]/15">
                <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-[#132337]/10">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                      Course Faculty Exam Preview
                    </p>
                    <h2 className="font-serif text-xl font-semibold text-[#132337]">
                      {previewCourseTest.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewCourseTest(null)}
                    className="rounded-lg border border-[#132337]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <TestPreviewRunner
                  test={previewCourseTest}
                  mode="review"
                  onSubmitResponse={() => {}}
                  onExitPreview={() => setPreviewCourseTest(null)}
                />
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
