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
  COURSE_GPA_REQUIREMENTS,
  DEFAULT_ADMISSION_TESTS,
  formatDurationShort,
  getTestDurationSeconds,
  type AdmissionTest,
  type AdmissionTestResponse,
  type ExamDisqualification,
  type ExamResult,
  type QuestionResponseValue,
} from "@/lib/admission-test";
import { TestPreviewRunner } from "@/app/faculty/dashboard/components/TestPreviewRunner";
import { FaceEyeProctor } from "@/app/components/FaceEyeProctor";
import { ShsGraduationYearInput, ShsGwaInput, ShsHonorsSelect } from "@/app/components/ShsGraduationFields";
import { EntranceDocumentsForm } from "./EntranceDocumentsForm";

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

interface PromoPopup {
  id: string;
  badge: string;
  title: string;
  description: string;
  imageUrl: string;
}

const PROMO_POPUPS: PromoPopup[] = [
  {
    id: "promo-exam-underway",
    badge: "Exam Alert",
    title: "Entrance Examination Is Underway — Don't Miss It!",
    description:
      "Official AY 2027–2028 examination dates are now active. Check your Exam Calendar for exact session times and prepare your permit or camera setup ahead of schedule.",
    imageUrl: "/Students Collaborate at JDJS University.png",
  },
  {
    id: "promo-scholarships",
    badge: "Merit Scholarships",
    title: "Win Up to 100% Tuition & Miscellaneous Grants!",
    description:
      "Top JDJS University entrance examinees automatically qualify for Academic Excellence and Robotics Merit Scholarships for AY 2027–2028.",
    imageUrl: "/ChatGPT Image Nov 27, 2026, 05_24_50 PM.png",
  },
  {
    id: "promo-robotics-lab",
    badge: "Campus Spotlight",
    title: "Explore the College of Computing & Robotics Labs",
    description:
      "Hands-on hardware labs, AI research mentorship, and industry capstone projects starting in Year 1 at JDJS University.",
    imageUrl: "/Collaborative University Robotics Lab.png",
  },
  {
    id: "promo-online-ready",
    badge: "Online Exam Guide",
    title: "Check Your Camera, Lighting & Network Before Testing",
    description:
      "Ensure a well-lit room (not too bright or too dark) and a stable Wi-Fi or wired connection before starting your Online Examination.",
    imageUrl: "/ChatGPT Image Nov 27, 2026, 05_25_00 PM.png",
  },
  {
    id: "promo-campus-life",
    badge: "Student Life",
    title: "Welcome Future JDJS Scholars!",
    description:
      "Join vibrant student organizations, innovation clubs, and varsity communities as you begin your journey at JDJS University.",
    imageUrl: "/Campus Friends Sharing a Laugh.png",
  },
];

interface AddressPart {
  street?: string;
  barangay?: string;
  city?: string;
  province?: string;
  zipCode?: string;
  country?: string;
}

interface SavedCredentials {
  addressInfo?: {
    currentAddress?: AddressPart;
    permanentAddress?: AddressPart;
    birthAddress?: AddressPart;
    formattedCurrentAddress?: string;
    formattedPermanentAddress?: string;
    formattedBirthAddress?: string;
  };
  familyInfo?: Record<string, string | boolean>;
  elementaryBackground?: Record<string, string>;
  shsBackground?: Record<string, string>;
  documents?: Record<string, { fileName?: string; url?: string }>;
  status?: string;
  submittedAt?: string;
}

type ApplicationDates = { start?: string; end?: string };

interface DashboardDisplayCache {
  owner: string;
  avatar?: { url: string; dataUrl?: string } | null;
  appDates?: ApplicationDates | null;
}

const DASHBOARD_DISPLAY_CACHE_KEY = "jdjs_dashboard_display";
const AVATAR_THUMBNAIL_SIZE = 96;

function readDisplayCache(owner: string): DashboardDisplayCache {
  try {
    const raw = sessionStorage.getItem(DASHBOARD_DISPLAY_CACHE_KEY);
    const cache = raw ? (JSON.parse(raw) as DashboardDisplayCache | null) : null;
    if (cache?.owner === owner) return cache;
  } catch {
    // The dashboard can still load when browser storage is unavailable.
  }
  return { owner };
}

function updateDisplayCache(
  owner: string,
  changes: Partial<Omit<DashboardDisplayCache, "owner">>
) {
  try {
    sessionStorage.setItem(
      DASHBOARD_DISPLAY_CACHE_KEY,
      JSON.stringify({ ...readDisplayCache(owner), ...changes })
    );
  } catch {
    // A full or blocked browser cache should never prevent dashboard use.
  }
}

function clearDisplayCache() {
  try {
    sessionStorage.removeItem(DASHBOARD_DISPLAY_CACHE_KEY);
  } catch {
    // Browser storage is unavailable.
  }
}

function formatAddressPart(addr?: AddressPart, fallback?: string): string {
  if (fallback && fallback.trim()) return fallback;
  if (!addr || typeof addr !== "object") return "—";
  const formatted = [
    addr.street?.trim(),
    addr.barangay?.trim() ? `Brgy. ${addr.barangay.trim()}` : "",
    addr.city?.trim(),
    addr.province?.trim(),
    addr.zipCode?.trim(),
    addr.country?.trim(),
  ]
    .filter(Boolean)
    .join(", ");
  return formatted || "—";
}

export default function DashboardPage() {
  const router = useRouter();
  const credentialsFormRef = useRef<HTMLFormElement>(null);
  const mobileNavigationRef = useRef<HTMLDialogElement>(null);
  const sessionOwnerRef = useRef<string | null>(null);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [avatar, setAvatar] = useState<DashboardDisplayCache["avatar"]>(null);

  const [user, setUser] = useState<HardcodedUser>(HARDCODED_APPLICANTS[0]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<
    "overview" | "calendar" | "online-test" | "credentials" | "entrance-document"
  >("overview");

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => {
      if (desktop.matches) mobileNavigationRef.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  const [toolGuideSlide, setToolGuideSlide] = useState(0);
  const [acceptanceStatus, setAcceptanceStatus] = useState<{
    finalized: boolean;
    accepted: boolean;
    submittedAt: string | null;
  }>({ finalized: false, accepted: false, submittedAt: null });
  const isAccepted = acceptanceStatus.finalized && acceptanceStatus.accepted;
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
  const [isSwitchingMonth, setIsSwitchingMonth] = useState(false);
  const monthSwitchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(17);
  const [, setSelectedTime] = useState<string>(
    `${DEFAULT_EXAM_SESSIONS.morningTime} (Morning Session)`
  );
  const [isVerified, setIsVerified] = useState(false);
  const [hasLoadedVerification, setHasLoadedVerification] = useState(false);
  const canEditCredentials = hasLoadedVerification && !isVerified;
  const [applicantStatus, setApplicantStatus] =
    useState<string>("For Verification");
  const [confirmedSchedule, setConfirmedSchedule] = useState<{
    dateLabel: string;
    time: string;
  } | null>(null);
  const [showDatePanel, setShowDatePanel] = useState(true);
  const [appDates, setAppDates] = useState<ApplicationDates | null>(null);

  // Credentials tab state
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, string>>({});
  const [selectedCredentialFiles, setSelectedCredentialFiles] = useState<
    Record<string, File>
  >({});
  const [savedCredentials, setSavedCredentials] =
    useState<SavedCredentials | null>(null);
  const [hasCredentialsChanges, setHasCredentialsChanges] = useState(false);
  const [isSavingCredentials, setIsSavingCredentials] = useState(false);
  const [credentialsSaveError, setCredentialsSaveError] = useState("");
  const [credentialsSaved, setCredentialsSaved] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    url: string;
  } | null>(null);
  const [promoQueue, setPromoQueue] = useState<PromoPopup[]>([]);
  const [isExamInProgress, setIsExamInProgress] = useState(false);
  const [signalBars, setSignalBars] = useState<0 | 1 | 2 | 3 | 4>(4);
  const [submittedTestMap, setSubmittedTestMap] = useState<
    Record<string, AdmissionTestResponse>
  >({});
  const [disqualifiedTestMap, setDisqualifiedTestMap] = useState<
    Record<string, ExamDisqualification>
  >({});
  const [releasedResultMap, setReleasedResultMap] = useState<
    Record<string, ExamResult>
  >({});
  const [courseSchedules, setCourseSchedules] = useState<
    Array<{
      facultyEmail: string | null;
      examMonths: ExamMonth[];
      appDates?: Record<string, string> | null;
    }>
  >([]);
  const [chosenCourse, setChosenCourse] = useState<string>("");
  const [pendingCourseChoice, setPendingCourseChoice] = useState<
    (typeof COURSE_GPA_REQUIREMENTS)[number] | null
  >(null);
  const [showIdentityModal, setShowIdentityModal] = useState(false);
  const [identitySubmitted, setIdentitySubmitted] = useState(false);
  const [hasSignature, setHasSignature] = useState(false);
  const [isDrawingSig, setIsDrawingSig] = useState(false);
  const [isSubmittingIdentity, setIsSubmittingIdentity] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const signatureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sigHistoryRef = useRef<ImageData[]>([]);
  const sigMoveCountRef = useRef(0);

  // Ctrl+Z undo for signature canvas when identity modal is open
  useEffect(() => {
    if (!showIdentityModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (e.repeat) return;
        e.preventDefault();
        const canvas = signatureCanvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const prev = sigHistoryRef.current.pop();
        if (prev) {
          ctx.putImageData(prev, 0, 0);
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
        setHasSignature(sigHistoryRef.current.length > 0);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showIdentityModal]);

  const computeSignalBars = (): 0 | 1 | 2 | 3 | 4 => {
    if (typeof navigator === "undefined" || !navigator.onLine) return 0;
    const nav = navigator as Navigator & {
      connection?: {
        effectiveType?: string;
        rtt?: number;
        downlink?: number;
      };
    };
    const conn = nav.connection;
    if (!conn) return 4;
    if (conn.effectiveType === "slow-2g" || (conn.rtt ?? 0) > 700) return 1;
    if (conn.effectiveType === "2g" || (conn.rtt ?? 0) > 350) return 2;
    if (conn.effectiveType === "3g" || (conn.rtt ?? 0) > 150) return 3;
    return 4;
  };

  // Load published online tests & track browser network status
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
      setSignalBars(computeSignalBars());
      // Queue 2-3 randomized announcement popups once per login session (not on refresh)
      try {
        if (sessionStorage.getItem("jdjs_promo_shown") !== "1") {
          sessionStorage.setItem("jdjs_promo_shown", "1");
          const shuffled = [...PROMO_POPUPS].sort(() => Math.random() - 0.5);
          const count = 2 + Math.floor(Math.random() * 2); // 2 or 3 popups
          setPromoQueue(shuffled.slice(0, count));
        }
      } catch {
        // ignore sessionStorage errors
      }
      void (async () => {
        try {
          let published: AdmissionTest[] = [];
          const res = await fetch("/api/admission-tests?publishedOnly=1", {
            cache: "no-store",
          });
          if (res.ok) {
            const data = (await res.json()) as { tests?: AdmissionTest[] };
            published = Array.isArray(data.tests) ? data.tests : [];
          } else {
            const raw = localStorage.getItem(ADMISSION_TESTS_STORAGE_KEY);
            const list = raw
              ? (JSON.parse(raw) as AdmissionTest[])
              : DEFAULT_ADMISSION_TESTS;
            published = list.filter((t) => t.status === "published");
          }
          setPublishedTests(published);

          // If an online exam was already started and not yet submitted/disqualified, resume it on refresh
          try {
            const storedApplicant = localStorage.getItem("jdjs_applicant");
            const parsedUser = storedApplicant
              ? (JSON.parse(storedApplicant) as { id?: string })
              : null;
            const uid = parsedUser?.id || HARDCODED_APPLICANTS[0].id;
            for (const t of published) {
              const sessionRaw = localStorage.getItem(
                `jdjs_exam_session_${t.id}_${uid}`
              );
              if (!sessionRaw) continue;
              const parsedSession = JSON.parse(sessionRaw) as {
                startedAt?: number;
                submittedResp?: unknown;
                disqualified?: boolean;
              };
              if (
                typeof parsedSession.startedAt === "number" &&
                parsedSession.startedAt > 0 &&
                !parsedSession.submittedResp &&
                !parsedSession.disqualified
              ) {
                setSelectedOnlineTest(t);
                setActiveTab("online-test");
                setIsExamInProgress(true);
                break;
              }
            }
          } catch {
            // ignore session restore errors
          }
        } catch {
          setPublishedTests([]);
        }
      })();
    });
    const onOnline = () => {
      setIsOnline(true);
      setSignalBars(computeSignalBars());
    };
    const onOffline = () => {
      setIsOnline(false);
      setSignalBars(0);
    };
    const onConnChange = () => setSignalBars(computeSignalBars());
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const navConn = (
      navigator as Navigator & {
        connection?: EventTarget;
      }
    ).connection;
    navConn?.addEventListener?.("change", onConnChange);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      navConn?.removeEventListener?.("change", onConnChange);
    };
  }, []);

  // Hydrate applicant's submitted responses & disqualifications from database
  useEffect(() => {
    if (!user.email && !user.id) return;
    try {
      const savedCourse = localStorage.getItem(
        `jdjs_chosen_course_${user.id || user.email}`
      );
      if (savedCourse) setChosenCourse(savedCourse);
      const savedIdentity = localStorage.getItem(
        `jdjs_course_identity_${user.id || user.email}`
      );
      if (savedIdentity === "1") setIdentitySubmitted(true);
    } catch {
      // ignore
    }

    const idParams = new URLSearchParams();
    if (user.id) idParams.set("applicantId", user.id);
    if (user.email) idParams.set("applicantEmail", user.email);
    fetch(`/api/portal/course-identity?${idParams.toString()}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          chosenCourse?: string | null;
          courseIdentitySubmittedAt?: string | null;
        };
        if (data.chosenCourse) {
          setChosenCourse(data.chosenCourse);
          if (data.courseIdentitySubmittedAt) {
            setIdentitySubmitted(true);
            setShowIdentityModal(false);
          } else {
            setIdentitySubmitted(false);
            setShowIdentityModal(true);
          }
        } else {
          const localCourse = localStorage.getItem(
            `jdjs_chosen_course_${user.id || user.email}`
          );
          if (localCourse && !data.courseIdentitySubmittedAt) {
            setShowIdentityModal(true);
          }
        }
      })
      .catch(() => {});
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams();
        if (user.email) params.set("applicantEmail", user.email);
        const [respRes, dqRes, resultsRes, accRes] = await Promise.all([
          fetch(`/api/admission-test-responses?${params.toString()}`, {
            cache: "no-store",
          }),
          fetch(`/api/exam-disqualifications?${params.toString()}`, {
            cache: "no-store",
          }),
          fetch(`/api/exam-results?${params.toString()}`, {
            cache: "no-store",
          }),
          fetch(`/api/portal/acceptance-status?${params.toString()}`, {
            cache: "no-store",
          }),
        ]);
        const subMap: Record<string, AdmissionTestResponse> = {};
        if (!cancelled && respRes.ok) {
          const data = (await respRes.json()) as {
            responses?: AdmissionTestResponse[];
          };
          for (const r of data.responses ?? []) {
            if (!subMap[r.testId]) subMap[r.testId] = r;
          }
          setSubmittedTestMap(subMap);
        }
        const dqMap: Record<string, ExamDisqualification> = {};
        if (!cancelled && dqRes.ok) {
          const data = (await dqRes.json()) as {
            disqualifications?: ExamDisqualification[];
          };
          for (const d of data.disqualifications ?? []) {
            if (!dqMap[d.testId]) dqMap[d.testId] = d;
          }
          setDisqualifiedTestMap(dqMap);
        }
        if (!cancelled && resultsRes.ok) {
          const data = (await resultsRes.json()) as {
            results?: ExamResult[];
          };
          const resMap: Record<string, ExamResult> = {};
          for (const item of data.results ?? []) {
            if (!resMap[item.testId]) resMap[item.testId] = item;
          }
          setReleasedResultMap(resMap);
        }
        if (!cancelled && accRes.ok) {
          const accData = (await accRes.json()) as {
            finalized?: boolean;
            accepted?: boolean;
            submittedAt?: string | null;
          };
          setAcceptanceStatus({
            finalized: Boolean(accData.finalized),
            accepted: Boolean(accData.accepted),
            submittedAt: accData.submittedAt ?? null,
          });
        }

        // Keep localStorage exam session in sync with Supabase (clear stale local disqualified/submitted flags)
        if (!cancelled && respRes.ok && dqRes.ok && user.id) {
          try {
            for (let i = 0; i < localStorage.length; i++) {
              const key = localStorage.key(i);
              if (
                !key ||
                !key.startsWith("jdjs_exam_session_") ||
                !key.endsWith(`_${user.id}`)
              ) {
                continue;
              }
              const testId = key
                .slice("jdjs_exam_session_".length, key.length - `_${user.id}`.length);
              if (!subMap[testId] && !dqMap[testId]) {
                const raw = localStorage.getItem(key);
                if (raw) {
                  const parsed = JSON.parse(raw) as {
                    disqualified?: boolean;
                    submittedResp?: unknown;
                  };
                  if (parsed.disqualified || parsed.submittedResp) {
                    localStorage.removeItem(key);
                  }
                }
              }
            }
          } catch {
            // ignore storage errors
          }
        }
      } catch {
        // ignore network errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user.id, user.email]);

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
    const controller = new AbortController();
    const { signal } = controller;
    const rawUser =
      localStorage.getItem("jdjs_applicant") ||
      sessionStorage.getItem("jdjs_applicant");
    let owner: string | null = null;
    let profileFrame: number | undefined;
    if (rawUser) {
      try {
        const parsed = JSON.parse(rawUser) as HardcodedUser;
        owner = parsed.id || parsed.email;
        sessionOwnerRef.current = owner;
        const profileOwner = owner;
        const params = new URLSearchParams();
        if (parsed.id) params.set("id", parsed.id);
        if (parsed.email) params.set("email", parsed.email);
        profileFrame = requestAnimationFrame(() => {
          if (sessionOwnerRef.current !== profileOwner) return;
          const cached = readDisplayCache(profileOwner);
          setUser(parsed);
          setAvatar(cached.avatar ?? null);
          setAppDates(cached.appDates ?? null);
          setIsSignedIn(true);
          void fetch(`/api/portal/me?${params.toString()}`, { cache: "no-store", signal })
            .then(async (res) => {
              if (signal.aborted || sessionOwnerRef.current !== owner) return;
              if (res.status === 401 || res.status === 403) {
                sessionOwnerRef.current = null;
                clearDisplayCache();
                setAvatar(null);
                setAppDates(null);
                setIsSignedIn(false);
                localStorage.removeItem("jdjs_applicant");
                sessionStorage.removeItem("jdjs_applicant");
                router.replace("/login");
                return;
              }
              if (!res.ok) return;
              const json = (await res.json()) as {
                user?: HardcodedUser & { status?: string };
                credentials?: SavedCredentials | null;
              };
              if (signal.aborted || !owner || sessionOwnerRef.current !== owner) return;
              const photoUrl = json.credentials?.documents?.idPhoto?.url;
              const cachedAvatar = readDisplayCache(owner).avatar;
              const nextAvatar = photoUrl
                ? cachedAvatar?.url === photoUrl ? cachedAvatar : { url: photoUrl }
                : null;
              updateDisplayCache(owner, { avatar: nextAvatar });
              setAvatar(nextAvatar);
              setSavedCredentials(json.credentials ?? null);
              if (json.user) {
                setUser(json.user);
                const nextStatus = json.user.status || "For Verification";
                setApplicantStatus(nextStatus);
                const verifiedFromDb = nextStatus === "Verified & Approved";
                setIsVerified(verifiedFromDb);
                setHasLoadedVerification(true);
                localStorage.setItem(
                  `jdjs_verified_${json.user.email}`,
                  verifiedFromDb ? "true" : "false"
                );
                localStorage.setItem("jdjs_applicant", JSON.stringify(json.user));
                sessionStorage.setItem(
                  "jdjs_applicant",
                  JSON.stringify(json.user)
                );
                // Load persistent notifications from database
                fetch(
                  `/api/notifications?applicantId=${encodeURIComponent(json.user.id)}`,
                  { cache: "no-store" }
                )
                  .then(async (nRes) => {
                    if (!nRes.ok) return;
                    const nJson = (await nRes.json()) as {
                      notifications?: NotificationItem[];
                    };
                    if (Array.isArray(nJson.notifications)) {
                      setNotifications(nJson.notifications);
                    }
                  })
                  .catch(() => {
                    // leave empty if offline or table not ready
                  })
                  .finally(() => {
                    setIsLoadingNotifications(false);
                  });
              }
              if (json.credentials) {
                if (json.credentials.documents) {
                  const docNames: Record<string, string> = {};
                  for (const [k, v] of Object.entries(
                    json.credentials.documents
                  )) {
                    if (v?.fileName) docNames[k] = v.fileName;
                  }
                  if (Object.keys(docNames).length > 0) {
                    setUploadedFiles(docNames);
                  }
                }
              }
            })
            .catch(() => {
              // keep current session on transient network error
            });
        });
      } catch {
        owner = null;
      }
    }
    if (!owner) {
      clearDisplayCache();
      router.replace("/login");
      return () => controller.abort();
    }
    const displayOwner = owner;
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

      // Hydrate official exam dates & sessions from Supabase
      fetch("/api/exam-settings", { cache: "no-store", signal })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as {
            examMonths?: ExamMonth[] | null;
            sessions?: ExamSessionConfig | null;
            appDates?: { start?: string; end?: string } | null;
            courseSchedules?: Array<{
              facultyEmail: string | null;
              examMonths: ExamMonth[];
              appDates?: Record<string, string> | null;
            }> | null;
          };
          if (signal.aborted || sessionOwnerRef.current !== displayOwner) return;
          if (Array.isArray(json.examMonths) && json.examMonths.length > 0) {
            setExamMonths(json.examMonths);
            if (json.examMonths[0]?.availableDays[0]) {
              setSelectedDay(json.examMonths[0].availableDays[0]);
            }
          }
          if (json.sessions) {
            setSessions(json.sessions);
          }
          if (json.appDates !== undefined) {
            setAppDates(json.appDates);
            updateDisplayCache(displayOwner, { appDates: json.appDates });
          }
          if (Array.isArray(json.courseSchedules)) {
            setCourseSchedules(json.courseSchedules);
          }
        })
        .catch(() => {
          // keep localStorage/default fallback if offline
        });
    });
    return () => {
      controller.abort();
      if (profileFrame !== undefined) cancelAnimationFrame(profileFrame);
      cancelAnimationFrame(rafId);
    };
  }, [router]);

  const avatarUrl = avatar?.url;
  const cachedAvatarImage = avatar?.dataUrl;
  useEffect(() => {
    const owner = sessionOwnerRef.current;
    if (!owner || !avatarUrl || cachedAvatarImage) return;

    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      try {
        const response = await fetch(avatarUrl, { cache: "no-store", signal });
        if (!response.ok) return;
        const blob = await response.blob();
        if (!blob.type.startsWith("image/")) return;
        const bitmap = await createImageBitmap(blob);
        try {
          if (signal.aborted || sessionOwnerRef.current !== owner) return;
          if (readDisplayCache(owner).avatar?.url !== avatarUrl) return;
          const canvas = document.createElement("canvas");
          canvas.width = AVATAR_THUMBNAIL_SIZE;
          canvas.height = AVATAR_THUMBNAIL_SIZE;
          const context = canvas.getContext("2d");
          if (!context) return;
          const size = Math.min(bitmap.width, bitmap.height);
          context.drawImage(
            bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size,
            0, 0, canvas.width, canvas.height
          );
          const nextAvatar = { url: avatarUrl, dataUrl: canvas.toDataURL("image/webp") };
          updateDisplayCache(owner, { avatar: nextAvatar });
          setAvatar(nextAvatar);
        } finally {
          bitmap.close();
        }
      } catch {
        // The image can still display by URL if its host blocks cross-origin reads.
      }
    })();
    return () => controller.abort();
  }, [avatarUrl, cachedAvatarImage]);

  const activeTimeSlots: string[] = [];
  if (sessions.morningEnabled) {
    activeTimeSlots.push(`${sessions.morningTime} (Morning Session)`);
  }
  if (sessions.afternoonEnabled) {
    activeTimeSlots.push(`${sessions.afternoonTime} (Afternoon Session)`);
  }

  const chosenCourseDef = chosenCourse
    ? COURSE_GPA_REQUIREMENTS.find(
        (c) => c.name.toLowerCase() === chosenCourse.trim().toLowerCase()
      )
    : undefined;
  const chosenCourseFacultyEmail = chosenCourseDef
    ? `${chosenCourseDef.id.replace("CRS-", "").toLowerCase()}.faculty@jdjs.edu`
    : "";
  const chosenCourseSchedule = chosenCourseFacultyEmail
    ? courseSchedules.find(
        (cs) =>
          cs.facultyEmail?.toLowerCase() ===
          chosenCourseFacultyEmail.toLowerCase()
      )
    : undefined;
  const calendarMonths =
    chosenCourse &&
    chosenCourseSchedule &&
    Array.isArray(chosenCourseSchedule.examMonths) &&
    chosenCourseSchedule.examMonths.length > 0
      ? chosenCourseSchedule.examMonths
      : examMonths;

  const earliestChosenCourseExamDate = (() => {
    const sourceMonths = chosenCourseSchedule?.examMonths ?? [];
    for (const m of sourceMonths) {
      if (Array.isArray(m.availableDays) && m.availableDays.length > 0) {
        const sortedDays = [...m.availableDays].sort((a, b) => a - b);
        const d = new Date(m.year, m.monthIndex, sortedDays[0]);
        return d.toLocaleDateString("en-US", {
          month: "long",
          day: "numeric",
          year: "numeric",
        });
      }
    }
    return "";
  })();

  const nowDate = new Date();
  const todayIso = `${nowDate.getFullYear()}-${String(
    nowDate.getMonth() + 1
  ).padStart(2, "0")}-${String(nowDate.getDate()).padStart(2, "0")}`;

  const requirementDeadlineIso =
    chosenCourseSchedule?.appDates?.requirementSubmissionDeadline || "";
  const isPastRequirementDeadline = Boolean(
    chosenCourse &&
      !identitySubmitted &&
      requirementDeadlineIso &&
      todayIso > requirementDeadlineIso
  );

  useEffect(() => {
    if (isPastRequirementDeadline && showIdentityModal) {
      setShowIdentityModal(false);
    }
  }, [isPastRequirementDeadline, showIdentityModal]);

  const currentMonth = calendarMonths[monthIdx] ?? calendarMonths[0];
  const isApplicationOpen = Boolean(
    appDates?.start &&
      appDates?.end &&
      todayIso >= appDates.start &&
      todayIso <= appDates.end
  );
  const isExamDateToday = examMonths.some(
    (m) =>
      m.year === nowDate.getFullYear() &&
      m.monthIndex === nowDate.getMonth() &&
      m.availableDays.includes(nowDate.getDate())
  );

  const handleMonthChange = (nextIdx: number) => {
    if (monthSwitchTimerRef.current) {
      clearTimeout(monthSwitchTimerRef.current);
    }
    setIsSwitchingMonth(true);
    setMonthIdx(nextIdx);
    setSelectedDay(calendarMonths[nextIdx]?.availableDays[0] ?? 1);
    monthSwitchTimerRef.current = setTimeout(() => {
      setIsSwitchingMonth(false);
    }, 180);
  };

  const confirmLogout = async () => {
    sessionOwnerRef.current = null;
    clearDisplayCache();
    setAvatar(null);
    setAppDates(null);
    setIsSignedIn(false);
    try {
      const prefixes = [
        "jdjs_form_completed_",
        "jdjs_portal_draft_",
        "jdjs_verified_",
      ];
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && prefixes.some((p) => key.startsWith(p))) {
          localStorage.removeItem(key);
        }
      }
      localStorage.removeItem("jdjs_applicant");
      localStorage.removeItem("jdjs_submission");
      localStorage.removeItem("jdjs_exam_schedule");
      sessionStorage.removeItem("jdjs_applicant");
      sessionStorage.removeItem("jdjs_exam_schedule");
      sessionStorage.removeItem("jdjs_promo_shown");
    } catch {
      // ignore storage errors
    }
    await fetch("/api/portal/class-schedule", { method: "DELETE", keepalive: true }).catch(() => {});
    router.replace("/");
  };

  const handleSaveCredentials = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canEditCredentials || isSavingCredentials) return;
    setCredentialsSaveError("");
    setIsSavingCredentials(true);

    try {
      const form = credentialsFormRef.current;
      const fd = form ? new FormData(form) : new FormData();
      const getStr = (k: string) => String(fd.get(k) ?? "").trim();

      const updatedFamilyInfo = {
        ...(savedCredentials?.familyInfo ?? {}),
        fatherFirstName: getStr("fatherFirstName"),
        fatherMiddleName: getStr("fatherMiddleName"),
        fatherLastName: getStr("fatherLastName"),
        fatherOccupation: getStr("fatherOccupation"),
        fatherContact: getStr("fatherContact"),
        fatherAddress: getStr("fatherAddress"),
        motherFirstName: getStr("motherFirstName"),
        motherMiddleName: getStr("motherMiddleName"),
        motherLastName: getStr("motherLastName"),
        motherOccupation: getStr("motherOccupation"),
        motherContact: getStr("motherContact"),
        motherAddress: getStr("motherAddress"),
        guardianFullName: getStr("guardianFullName"),
        guardianRelationship: getStr("guardianRelationship"),
        guardianContact: getStr("guardianContact"),
        guardianAddress: getStr("guardianAddress"),
      };

      const updatedShsBackground = {
        ...(savedCredentials?.shsBackground ?? {}),
        shsName: getStr("shsName"),
        shsAddress: getStr("shsAddress"),
        schoolType: getStr("schoolType"),
        lrn: getStr("lrn"),
        strand: getStr("strand"),
        gwa: getStr("gwa"),
        yearGraduated: getStr("shsYearGraduated"),
        honors: getStr("honors"),
      };

      const payload = new FormData();
      payload.append("applicantId", user.id);
      payload.append("applicantEmail", user.email);
      payload.append(
        "addressInfo",
        JSON.stringify(savedCredentials?.addressInfo ?? {})
      );
      payload.append("familyInfo", JSON.stringify(updatedFamilyInfo));
      payload.append(
        "elementaryBackground",
        JSON.stringify(savedCredentials?.elementaryBackground ?? {})
      );
      payload.append("shsBackground", JSON.stringify(updatedShsBackground));
      payload.append("mockFileNames", JSON.stringify(uploadedFiles));

      for (const [key, file] of Object.entries(selectedCredentialFiles)) {
        payload.append(key, file);
      }

      const res = await fetch("/api/portal/credentials", {
        method: "POST",
        body: payload,
      });
      const json = (await res.json()) as {
        code?: string;
        error?: string;
        documents?: Record<string, { fileName?: string; url?: string }>;
      };
      if (!res.ok) {
        if (json.code === "CREDENTIALS_VERIFIED") {
          setIsVerified(true);
          setApplicantStatus("Verified & Approved");
          setSelectedCredentialFiles({});
          setHasCredentialsChanges(false);
          setCredentialsSaved(false);
        }
        setCredentialsSaveError(
          json.error || "Unable to update credentials. Please try again."
        );
        setIsSavingCredentials(false);
        return;
      }

      const owner = sessionOwnerRef.current;
      if (!owner) return;
      if (json.documents) {
        const photoUrl = json.documents.idPhoto?.url;
        const nextAvatar = photoUrl
          ? avatar?.url === photoUrl ? avatar : { url: photoUrl }
          : null;
        updateDisplayCache(owner, { avatar: nextAvatar });
        setAvatar(nextAvatar);
      }
      setSavedCredentials((prev) => ({
        ...(prev ?? {}),
        familyInfo: updatedFamilyInfo,
        shsBackground: updatedShsBackground,
        documents: json.documents ?? prev?.documents,
        submittedAt: new Date().toISOString(),
      }));
      setSelectedCredentialFiles({});
      setHasCredentialsChanges(false);
      setCredentialsSaved(true);
      setApplicantStatus("For Verification");
    } catch {
      setCredentialsSaveError("Network error while saving updated credentials.");
    } finally {
      setIsSavingCredentials(false);
    }
  };

  const leadingBlanks = Array.from({ length: currentMonth.startDayOfWeek });
  const monthDays = Array.from(
    { length: currentMonth.daysInMonth },
    (_, i) => i + 1
  );

  const renderCalendarSection = () => {
    const hasExamDates =
      currentMonth.availableDays.length > 0 &&
      currentMonth.availableDays.includes(selectedDay);
    const daySession = currentMonth.dateSessions?.[selectedDay] ?? sessions;
    const dayTimeSlots: string[] = [];
    if (daySession.morningEnabled) {
      dayTimeSlots.push(`${daySession.morningTime} (Morning Session)`);
    }
    if (daySession.afternoonEnabled) {
      dayTimeSlots.push(`${daySession.afternoonTime} (Afternoon Session)`);
    }

    const selectedDateObj = new Date(
      `${currentMonth.label.split(" ")[0]} ${selectedDay}, ${currentMonth.year}`
    );
    const weekdayName = Number.isNaN(selectedDateObj.getTime())
      ? "Scheduled"
      : selectedDateObj.toLocaleDateString("en-US", { weekday: "long" });

    return (
      <section className="min-w-0 bg-white sm:rounded-2xl sm:border sm:border-[#132337]/10 sm:p-8 sm:shadow-sm">
        <div className="flex flex-col gap-4 border-b border-[#132337]/10 pb-4 sm:flex-row sm:items-center sm:justify-between sm:pb-6">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
              Official Examination Schedule
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
              Entrance Examination Dates &amp; Times
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[#132337]/70 sm:text-xs">
              Highlighted dates are official JDJS University examination dates.
              Click any highlighted date to view when and what time the exam
              will take place.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowDatePanel((prev) => !prev)}
              aria-expanded={showDatePanel}
              className="min-h-11 cursor-pointer rounded-md border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] transition-colors hover:bg-[#f4f6f9] sm:min-h-0"
            >
              {showDatePanel ? "Hide Date Details" : "Show Date Details"}
            </button>
          </div>
        </div>

      <div className="mt-4 grid grid-cols-1 items-start gap-5 sm:mt-6 sm:gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-xl border border-[#132337]/15 bg-white p-2 sm:bg-[#f9fafb] sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-serif text-xl font-semibold text-[#132337]">
              {currentMonth.label}
            </h3>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {chosenCourse && (
                <div className="mb-1 w-full rounded-lg border border-[#d4a037]/40 bg-[#d4a037]/10 px-3 py-2 text-xs leading-relaxed text-[#132337] sm:mb-3">
                  Showing Exam Calendar for your chosen course:{" "}
                  <strong>{chosenCourse}</strong>
                  {!chosenCourseSchedule && (
                    <span className="text-[#132337]/70">
                      {" "}
                      (Course faculty has not published exam dates yet.)
                    </span>
                  )}
                </div>
              )}
              {calendarMonths.map((m, idx) => (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => handleMonthChange(idx)}
                  aria-pressed={monthIdx === idx}
                  className={`min-h-11 cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 sm:px-3 ${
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

          <div className="mb-2 grid grid-cols-7 gap-x-0.5 text-center text-[11px] font-bold uppercase text-[#132337]/65 sm:gap-x-1.5 sm:tracking-wider">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1.5">
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-x-0.5 gap-y-1.5 sm:gap-x-1.5">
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
              const isAvailable = currentMonth.availableDays.includes(day);
              const isSelected = selectedDay === day && isAvailable;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={!isAvailable}
                  aria-pressed={isAvailable ? isSelected : undefined}
                  onClick={() => setSelectedDay(day)}
                  className={`flex h-11 flex-col items-center justify-center rounded-md text-sm font-semibold transition-colors sm:rounded-lg sm:text-xs ${
                    isSelected
                      ? "bg-[#132337] text-white ring-2 ring-[#d4a037] shadow-sm cursor-pointer"
                      : isAvailable
                      ? "bg-[#d4a037]/20 text-[#132337] border border-[#d4a037] hover:bg-[#d4a037] hover:text-[#0c1826] cursor-pointer"
                      : "cursor-not-allowed border border-transparent bg-[#f4f6f9] text-[#132337]/60 sm:bg-white sm:text-[#132337]/35"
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
              Official Exam Date
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-[#132337] ring-1 ring-[#d4a037]" />
              Viewing Date
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div>
            <p className="block text-xs font-semibold text-[#132337] mb-2">
              Official Exam Time Slots
            </p>
            <div className="space-y-2">
              {hasExamDates && dayTimeSlots.length > 0 ? (
                dayTimeSlots.map((slot) => (
                  <div
                    key={slot}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#132337]/15 bg-[#f9fafb] px-3.5 py-2.5 text-xs font-medium text-[#132337]"
                  >
                    <span>{slot}</span>
                    <span className="rounded-full bg-[#d4a037]/20 text-[#8a6510] px-2 py-0.5 text-[10px] font-semibold">
                      Official
                    </span>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border border-dashed border-[#132337]/20 bg-[#f9fafb] px-3.5 py-3 text-xs text-[#132337]/60">
                  No time slots scheduled for {currentMonth.label}.
                </div>
              )}
            </div>
          </div>

          {showDatePanel && (
            <div className="rounded-xl bg-[#132337] text-white p-5 space-y-2.5 border-l-4 border-[#d4a037]">
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#d4a037] font-semibold">
                Exam Schedule Details
              </p>
              {hasExamDates ? (
                <>
                  <p className="font-serif text-lg font-semibold">
                    {weekdayName}, {currentMonth.label.split(" ")[0]}{" "}
                    {selectedDay}, {currentMonth.year}
                  </p>
                  <p className="text-xs text-white/85">
                    Time:{" "}
                    <span className="font-semibold">
                      {dayTimeSlots.length > 0
                        ? dayTimeSlots.join(" • ")
                        : "To be announced"}
                    </span>
                  </p>
                  <p className="text-xs text-white/75">
                    Venue: JDJS University Main Campus – Testing Hall A (or
                    Online Examination Portal)
                  </p>
                </>
              ) : (
                <p className="text-xs text-white/80 leading-relaxed">
                  No entrance examination dates are currently scheduled for{" "}
                  <strong>{currentMonth.label}</strong>. Select another
                  highlighted month to view active dates.
                </p>
              )}

              <div className="pt-2.5 border-t border-white/15">
                <p className="text-[11px] text-white/65 mb-1.5">
                  Official Dates in {currentMonth.label}:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {currentMonth.availableDays.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDay(d)}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                        selectedDay === d
                          ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                          : "bg-white/10 text-[#d4a037] hover:bg-white/20"
                      }`}
                    >
                      {currentMonth.label.split(" ")[0]} {d}, {currentMonth.year}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
  };

  if (!isSignedIn) return null;

  const selectSidebarTab = (tab: typeof activeTab) => {
    if (isExamInProgress && tab !== "online-test") return;
    setActiveTab(tab);
    if (tab === "calendar") setShowDatePanel(true);
    mobileNavigationRef.current?.close();
  };

  const sidebarContent = (
    <>
      <div className="w-full lg:w-72">
        <div className="flex items-center gap-3 border-b border-white/10 p-6 max-lg:pr-14">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#162638] p-1 ring-1 ring-white/15">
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

        <nav aria-label="Student portal" className="p-4 space-y-1.5 text-sm">
          <button
            type="button"
            disabled={isExamInProgress}
            title={
              isExamInProgress
                ? "Navigation locked while examination is in progress"
                : undefined
            }
            aria-current={activeTab === "overview" ? "page" : undefined}
            onClick={() => selectSidebarTab("overview")}
            className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors ${
              isExamInProgress
                ? "opacity-40 cursor-not-allowed text-white/60"
                : activeTab === "overview"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold cursor-pointer"
                  : "text-white/80 hover:bg-white/10 cursor-pointer"
            }`}
          >
            Student Homepage
          </button>
          {!isAccepted && (
            <button
              type="button"
              disabled={isExamInProgress}
              title={
                isExamInProgress
                  ? "Navigation locked while examination is in progress"
                  : undefined
              }
              aria-current={activeTab === "calendar" ? "page" : undefined}
              onClick={() => selectSidebarTab("calendar")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors ${
                isExamInProgress
                  ? "opacity-40 cursor-not-allowed text-white/60"
                  : activeTab === "calendar"
                    ? "bg-[#d4a037] text-[#0c1826] font-semibold cursor-pointer"
                    : "text-white/80 hover:bg-white/10 cursor-pointer"
              }`}
            >
              Exam Calendar
            </button>
          )}
          {isVerified && !isAccepted && (
            <button
              type="button"
              aria-current={activeTab === "online-test" ? "page" : undefined}
              onClick={() => selectSidebarTab("online-test")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "online-test"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Online Examination
            </button>
          )}
          {isAccepted && (
            <button
              type="button"
              aria-current={activeTab === "entrance-document" ? "page" : undefined}
              onClick={() => selectSidebarTab("entrance-document")}
              className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors cursor-pointer ${
                activeTab === "entrance-document"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              Entrance Document
            </button>
          )}
          <button
            type="button"
            disabled={isExamInProgress}
            title={
              isExamInProgress
                ? "Navigation locked while examination is in progress"
                : undefined
            }
            aria-current={activeTab === "credentials" ? "page" : undefined}
            onClick={() => selectSidebarTab("credentials")}
            className={`w-full text-left rounded-lg px-4 py-2.5 font-medium transition-colors ${
              isExamInProgress
                ? "opacity-40 cursor-not-allowed text-white/60"
                : activeTab === "credentials"
                  ? "bg-[#d4a037] text-[#0c1826] font-semibold cursor-pointer"
                  : "text-white/80 hover:bg-white/10 cursor-pointer"
            }`}
          >
            Credentials &amp; Docs
          </button>
          {isExamInProgress && (
            <p className="px-4 pt-2 text-[10px] uppercase tracking-[0.14em] text-[#d4a037]/80 font-semibold">
              Sidebar locked during active exam
            </p>
          )}
        </nav>
      </div>

      <div className="p-4 border-t border-white/10 w-full lg:w-72">
        <button
          type="button"
          onClick={() => {
            mobileNavigationRef.current?.close();
            setShowLogoutConfirm(true);
          }}
          className="w-full rounded-lg border border-white/20 py-2 text-xs font-semibold text-white hover:bg-white hover:text-[#132337] transition-colors cursor-pointer"
        >
          Log Out
        </button>
      </div>
    </>
  );
  const menuIcon = (
    <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#132337] sm:bg-[#f4f6f9] lg:flex-row">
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

      <aside
        id="student-desktop-sidebar"
        inert={!sidebarOpen}
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col justify-between overflow-y-auto bg-[#132337] text-white transition-[width,opacity] duration-300 motion-reduce:transition-none lg:flex ${
          sidebarOpen ? "w-72 opacity-100" : "w-0 overflow-hidden opacity-0"
        }`}
      >
        {sidebarContent}
      </aside>

      <dialog
        id="student-mobile-navigation"
        ref={mobileNavigationRef}
        aria-label="Student navigation"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(20rem,calc(100vw-2.75rem))] max-w-none overflow-y-auto overscroll-contain bg-[#132337] text-white shadow-xl backdrop:bg-[#0c1826]/65 lg:hidden"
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

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-[#132337]/10 bg-white px-4 sm:px-8">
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

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <NotificationBell
              items={notifications}
              loading={isLoadingNotifications}
              onMarkRead={(id) => {
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
                );
                fetch("/api/notifications", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id }),
                }).catch(() => {});
              }}
              onMarkAllRead={() => {
                setNotifications((prev) =>
                  prev.map((n) => ({ ...n, unread: false }))
                );
                fetch("/api/notifications", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ markAll: true, applicantId: user.id }),
                }).catch(() => {});
              }}
            />
            <span className="truncate text-xs font-medium text-[#132337] sm:text-sm">
              Welcome,{" "}
              <span className="font-semibold">
                {user.firstName} {user.lastName}
              </span>
            </span>
            {avatar ? (
              <img
                src={avatar.dataUrl ?? avatar.url}
                alt={`${user.firstName} ${user.lastName}`}
                className="size-9 shrink-0 rounded-full object-cover ring-2 ring-[#d4a037]/50"
              />
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#132337] font-serif text-base font-bold text-[#d4a037] ring-2 ring-[#d4a037]/50">
                {user.firstName.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
        </header>

        {/* Flowing Running Banner (only when application date is active) */}
        {isApplicationOpen && (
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
                  <span className="text-[#d4a037]">&bull;</span>
                  <span className="font-semibold text-[#d4a037]">
                    Entrance Exam Is Underway — Don&apos;t Miss It!
                  </span>
                  <span className="text-[#d4a037]">&bull;</span>
                  <span className="text-white/90">
                    Check Your Exam Calendar &amp; Online Examination Requirements
                  </span>
                  <span className="text-[#d4a037]">&bull;</span>
                  <span className="text-white/80">
                    AY 2027–2028 Merit Scholarships Open for Top Examinees
                  </span>
                  <span className="text-[#d4a037]">&bull;</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab-Specific Content */}
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-5 sm:p-8">
          {activeTab === "overview" && (() => {
            const dqRecords = Object.values(disqualifiedTestMap);
            const isDisqualified =
              dqRecords.length > 0 || applicantStatus === "Disqualified";
            const releasedResults = Object.values(releasedResultMap);
            const latestResult = releasedResults[0] ?? null;
            const hasSubmittedExam = Object.values(submittedTestMap).length > 0;
            return (
            <>
              <div
                className={`rounded-2xl bg-[#132337] text-white p-5 sm:p-6 shadow-md border-l-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 ${
                  isDisqualified
                    ? "border-red-500"
                    : latestResult
                      ? latestResult.qualified
                        ? "border-emerald-400"
                        : "border-amber-400"
                      : hasSubmittedExam
                        ? "border-[#d4a037]"
                        : isVerified
                          ? "border-emerald-400"
                          : "border-[#d4a037]"
                }`}
              >
                <div>
                  <p
                    className={`text-xs uppercase tracking-[0.2em] font-semibold ${
                      isDisqualified
                        ? "text-red-400"
                        : latestResult
                          ? latestResult.qualified
                            ? "text-emerald-300"
                            : "text-amber-300"
                          : hasSubmittedExam
                            ? "text-[#d4a037]"
                            : isVerified
                              ? "text-emerald-300"
                              : "text-[#d4a037]"
                    }`}
                  >
                    {isDisqualified
                      ? "Examination Disqualified"
                      : latestResult
                        ? latestResult.qualified && !acceptanceStatus.finalized
                          ? "Wait for Announcement"
                          : "Official Examination Result"
                        : hasSubmittedExam
                          ? "Examination Submitted"
                          : isVerified
                            ? "Verified & Approved"
                            : "Submission Complete"}
                  </p>
                  <h1 className="mt-1 font-serif text-xl sm:text-2xl font-semibold">
                    {isDisqualified
                      ? `Your examination attempt has been disqualified, ${user.firstName}.`
                      : latestResult
                        ? latestResult.qualified
                          ? acceptanceStatus.finalized
                            ? acceptanceStatus.accepted
                              ? `Congratulations, ${user.firstName}! You are accepted for ${latestResult.appliedProgram || user.program}.`
                              : `Admission results for ${latestResult.appliedProgram || user.program} have been announced, ${user.firstName}.`
                            : `You passed the entrance exam, ${user.firstName}! Please wait for the official acceptance announcement.`
                          : `Your examination result has been released, ${user.firstName}.`
                        : hasSubmittedExam
                          ? `Great job, ${user.firstName}! Your examination has been submitted.`
                          : isVerified
                            ? `Congratulations, ${user.firstName}! Your application is verified.`
                            : `Thank you, ${user.firstName}! Your application is under review.`}
                  </h1>
                  <p className="mt-1 text-xs sm:text-sm text-white/80">
                    {isDisqualified ? (
                      <>
                        A proctoring or integrity violation was recorded
                        {dqRecords[0]?.reason ? ` (${dqRecords[0].reason})` : ""}.
                        Please contact the Office of Admissions for further
                        guidance.
                      </>
                    ) : latestResult ? (
                      <>
                        Score:{" "}
                        <strong className="text-white">
                          {latestResult.totalScore} /{" "}
                          {latestResult.totalPossiblePoints}
                        </strong>{" "}
                        • Computed GPA:{" "}
                        <strong className="text-white">
                          {latestResult.computedGpa.toFixed(2)} / 4.00
                        </strong>
                        {latestResult.minGpaRequired !== undefined && (
                          <>
                            {" "}
                            (Required Min GPA:{" "}
                            <strong className="text-white">
                              {latestResult.minGpaRequired.toFixed(2)}
                            </strong>
                            )
                          </>
                        )}
                      </>
                    ) : hasSubmittedExam ? (
                      <>
                        Your examination responses have been recorded and are
                        under review by the{" "}
                        <span className="font-semibold text-white">
                          Admissions Committee
                        </span>
                        . You will be notified of your results via email at{" "}
                        <span className="font-semibold text-white underline">
                          {user.email}
                        </span>
                        .
                      </>
                    ) : isVerified ? (
                      <>
                        Your credentials have been approved by the Office of
                        Admissions. You may now check your{" "}
                        <span className="font-semibold text-white">
                          Exam Calendar
                        </span>{" "}
                        and proceed to your{" "}
                        <span className="font-semibold text-white">
                          Online Examination
                        </span>
                        .
                      </>
                    ) : (
                      <>
                        When your submission is verified by the Office of
                        Admissions, you will be notified via email at{" "}
                        <span className="font-semibold text-white underline">
                          {user.email}
                        </span>
                        .
                      </>
                    )}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold border ${
                    isDisqualified || isPastRequirementDeadline
                      ? "bg-red-500/20 text-red-200 border-red-400/40"
                      : latestResult
                        ? latestResult.qualified
                          ? acceptanceStatus.finalized && acceptanceStatus.accepted
                            ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/30"
                            : "bg-amber-500/20 text-amber-200 border-amber-400/40"
                          : "bg-amber-500/20 text-amber-200 border-amber-400/40"
                        : hasSubmittedExam
                          ? "bg-[#d4a037]/20 text-[#f3d485] border-[#d4a037]/40"
                          : "bg-emerald-500/20 text-emerald-200 border-emerald-400/30"
                  }`}
                >
                  {isDisqualified
                    ? "Disqualified"
                    : isPastRequirementDeadline
                      ? "Failed to Submit Requirement on Time"
                      : latestResult
                        ? latestResult.qualified
                          ? acceptanceStatus.finalized
                            ? acceptanceStatus.accepted
                              ? "Accepted"
                              : "Not Accepted"
                            : "Wait for Announcement"
                          : "Not Qualified"
                      : hasSubmittedExam
                        ? "Examination Submitted"
                        : isVerified
                          ? "Verified & Approved"
                          : "Credentials Submitted"}
                </span>
              </div>

              {hasLoadedVerification && !isVerified && !isDisqualified && (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-800">
                      Verification Pending
                    </p>
                    <p className="mt-1 text-xs sm:text-sm text-amber-950/85">
                      Please wait for your submitted documents to be verified by
                      the Admissions Faculty before you can take the{" "}
                      <strong>Online Exam</strong> or{" "}
                      <strong>Physical Exam</strong>.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-200/80 text-amber-900 px-3.5 py-1 text-xs font-semibold">
                    {applicantStatus}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                <div className="xl:col-span-8">
                  {isAccepted ? (
                    <section className="rounded-2xl bg-white p-6 sm:p-8 border border-[#132337]/10 shadow-xs space-y-5">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4a037] font-bold">
                          Enrollment Next Steps
                        </p>
                        <h2 className="mt-1.5 font-serif text-xl sm:text-2xl font-semibold text-[#132337]">
                          Please pay your tuition and submit necessary documents and information.
                        </h2>
                        <p className="mt-2 text-sm text-[#132337]/75 leading-relaxed">
                          You have been officially accepted into{" "}
                          <strong className="text-[#132337]">{chosenCourse || user.program}</strong>.
                          To finalize your enrollment, please settle your tuition fees and submit all required entrance documents and information.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => selectSidebarTab("entrance-document")}
                          className="rounded-lg bg-[#132337] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0c1826] transition-colors cursor-pointer"
                        >
                          Open Entrance Document
                        </button>
                        <button
                          type="button"
                          onClick={() => selectSidebarTab("credentials")}
                          className="rounded-lg border border-[#132337]/25 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#132337] hover:bg-[#f4f6f9] transition-colors cursor-pointer"
                        >
                          View Credentials &amp; Docs
                        </button>
                      </div>
                    </section>
                  ) : (
                    renderCalendarSection()
                  )}
                </div>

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
                        <span
                          className={`font-semibold text-right ${
                            isDisqualified
                              ? "text-red-600"
                              : hasSubmittedExam
                                ? "text-[#9c6e12]"
                                : "text-emerald-700"
                          }`}
                        >
                          {isDisqualified
                            ? "Disqualified"
                            : hasSubmittedExam
                              ? "Examination Submitted"
                              : isVerified
                                ? "Verified & Approved"
                                : "For Registrar Verification"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#132337]/60">Next Exam Date</span>
                        <span className="font-semibold text-right">
                          {confirmedSchedule
                            ? confirmedSchedule.dateLabel
                            : currentMonth.availableDays[0]
                              ? `${currentMonth.label.split(" ")[0]} ${currentMonth.availableDays[0]}, ${currentMonth.year}`
                              : "To Be Announced"}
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
            );
          })()}

          {activeTab === "calendar" && !isAccepted && (
            <div className="max-w-5xl mx-auto">{renderCalendarSection()}</div>
          )}

          {activeTab === "entrance-document" && isAccepted && (
            <div className="max-w-4xl mx-auto">
              <section className="rounded-2xl bg-white p-6 sm:p-8 border border-[#132337]/10 shadow-xs space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#132337]/10 pb-5">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#d4a037] font-bold">
                      Official Admission Clearance
                    </p>
                    <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                      Entrance Document
                    </h2>
                    <p className="mt-1 text-sm text-[#132337]/70">
                      Please pay your tuition and submit the necessary documents and information below to complete your enrollment.
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3.5 py-1.5 text-xs font-semibold text-emerald-800">
                    Accepted
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 rounded-xl bg-[#f4f6f9] p-4 text-xs sm:text-sm">
                  <div>
                    <p className="text-[#132337]/60">Applicant Name</p>
                    <p className="mt-0.5 font-semibold text-[#132337]">
                      {user.firstName} {user.middleName} {user.lastName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#132337]/60">Applicant ID</p>
                    <p className="mt-0.5 font-semibold text-[#132337]">{user.id}</p>
                  </div>
                  <div>
                    <p className="text-[#132337]/60">Accepted Program</p>
                    <p className="mt-0.5 font-semibold text-[#132337]">
                      {chosenCourse || user.program}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#132337]/60">Announcement Date</p>
                    <p className="mt-0.5 font-semibold text-[#132337]">
                      {acceptanceStatus.submittedAt
                        ? new Date(acceptanceStatus.submittedAt).toLocaleDateString("en-PH")
                        : "Official Release"}
                    </p>
                  </div>
                </div>

                <EntranceDocumentsForm
                  applicantId={user.id}
                  applicantEmail={user.email}
                />

                <div className="space-y-3 border-t border-[#132337]/10 pt-5">
                  <h3 className="text-sm font-semibold text-[#132337]">
                    Required Enrollment Steps &amp; Documents
                  </h3>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[#132337]/80">
                    <li className="rounded-lg border border-[#132337]/10 px-4 py-3">
                      <strong className="text-[#132337]">1. Tuition &amp; Fee Payment:</strong>{" "}
                      Proceed to the University Cashier / Accounting Office to settle your tuition and miscellaneous fees.
                    </li>
                    <li className="rounded-lg border border-[#132337]/10 px-4 py-3">
                      <strong className="text-[#132337]">2. Original Academic Records:</strong>{" "}
                      Submit your original Form 138 (Report Card), Certificate of Good Moral Character, and PSA Birth Certificate.
                    </li>
                    <li className="rounded-lg border border-[#132337]/10 px-4 py-3">
                      <strong className="text-[#132337]">3. Student Information &amp; Credentials:</strong>{" "}
                      Ensure all required personal information and uploaded documents are up to date under{" "}
                      <button
                        type="button"
                        onClick={() => selectSidebarTab("credentials")}
                        className="font-semibold text-[#132337] underline cursor-pointer"
                      >
                        Credentials &amp; Docs
                      </button>.
                    </li>
                  </ul>
                </div>
              </section>
            </div>
          )}

          {activeTab === "online-test" && isVerified && (
            <div className="max-w-5xl mx-auto space-y-6">
              {selectedOnlineTest ? (
                <TestPreviewRunner
                  test={selectedOnlineTest}
                  mode="exam"
                  applicantId={user.id}
                  initialApplicantName={[
                    user.firstName,
                    user.middleName,
                    user.lastName,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  initialApplicantEmail={user.email}
                  sessionKey={`${selectedOnlineTest.id}_${user.id}`}
                  enableAntiCheat
                  onExamActiveChange={setIsExamInProgress}
                  onDisqualify={(info: {
                    reason: string;
                    warningsCount: number;
                    answers: Record<string, QuestionResponseValue>;
                    durationSeconds: number;
                  }) => {
                    const applicantFullName = [
                      user.firstName,
                      user.middleName,
                      user.lastName,
                    ]
                      .filter(Boolean)
                      .join(" ");
                    const dq: ExamDisqualification = {
                      id: `dq_${selectedOnlineTest.id}_${user.id}`,
                      testId: selectedOnlineTest.id,
                      applicantId: user.id,
                      applicantName: applicantFullName || "Applicant",
                      applicantEmail: user.email || "applicant@jdjs.edu",
                      reason: info.reason,
                      warningsCount: info.warningsCount,
                      answers: info.answers,
                      durationSeconds: info.durationSeconds,
                      disqualifiedAt: new Date().toISOString(),
                    };
                    setDisqualifiedTestMap((prev) => ({
                      ...prev,
                      [selectedOnlineTest.id]: dq,
                    }));
                    void fetch("/api/exam-disqualifications", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ disqualification: dq }),
                    });
                  }}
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
                        applicantId: user.id,
                        applicantName:
                          applicantFullName || resp.applicantName,
                        applicantEmail: user.email || resp.applicantEmail,
                      };
                      setSubmittedTestMap((prev) => ({
                        ...prev,
                        [selectedOnlineTest.id]: enriched,
                      }));
                      localStorage.setItem(
                        ADMISSION_RESPONSES_STORAGE_KEY,
                        JSON.stringify([enriched, ...existing])
                      );
                      void fetch("/api/admission-test-responses", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ response: enriched }),
                      });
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
                      {(() => {
                        const bars = isOnline ? signalBars : 0;
                        const palette =
                          bars >= 4
                            ? {
                                pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
                                bar: "bg-emerald-500",
                                label: "Strong Signal",
                              }
                            : bars === 3
                              ? {
                                  pill: "bg-teal-50 text-teal-700 border-teal-200",
                                  bar: "bg-teal-500",
                                  label: "Good Signal",
                                }
                              : bars === 2
                                ? {
                                    pill: "bg-amber-50 text-amber-700 border-amber-200",
                                    bar: "bg-amber-500",
                                    label: "Fair Signal",
                                  }
                                : bars === 1
                                  ? {
                                      pill: "bg-orange-50 text-orange-700 border-orange-200",
                                      bar: "bg-orange-500",
                                      label: "Weak Signal",
                                    }
                                  : {
                                      pill: "bg-red-50 text-red-700 border-red-200",
                                      bar: "bg-red-400",
                                      label: "Offline",
                                    };
                        const heights = ["h-1.5", "h-2.5", "h-3.5", "h-4"];
                        return (
                          <span
                            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border shrink-0 ${palette.pill}`}
                          >
                            <span
                              className="inline-flex items-end gap-[2px] h-4"
                              aria-hidden="true"
                            >
                              {heights.map((h, idx) => (
                                <span
                                  key={h}
                                  className={`w-[3px] rounded-xs transition-colors ${h} ${
                                    idx < bars
                                      ? palette.bar
                                      : "bg-current opacity-20"
                                  }`}
                                />
                              ))}
                            </span>
                            <span>{palette.label}</span>
                          </span>
                        );
                      })()}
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
                          <div className="space-y-3">
                            <FaceEyeProctor active={cameraActive} showLandmarks />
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
                              onClick={() => {
                                setCameraError("");
                                setCameraActive(true);
                              }}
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
                      {(() => {
                        const generalResult = Object.values(
                          releasedResultMap
                        ).find((r) => {
                          const matched = publishedTests.find(
                            (pt) => pt.id === r.testId
                          );
                          return !matched?.forCourseFaculty;
                        });
                        const hasGeneralAdmissionResult = Boolean(generalResult);
                        const hasPassedGeneralAdmission = Boolean(
                          generalResult?.qualified
                        );

                        if (hasGeneralAdmissionResult && !hasPassedGeneralAdmission) {
                          return (
                            <div className="col-span-full rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
                              <p className="text-sm font-semibold text-amber-900">
                                General Admission Test Result Released
                              </p>
                              <p className="mt-1 text-xs text-amber-800">
                                Your general admission result did not meet the
                                minimum GPA cut-off for departmental entrance
                                examinations.
                              </p>
                            </div>
                          );
                        }

                        if (
                          hasGeneralAdmissionResult &&
                          hasPassedGeneralAdmission &&
                          !chosenCourse
                        ) {
                          const studentProgramLower = (user.program ?? "")
                            .trim()
                            .toLowerCase();
                          const eligibleCourses = COURSE_GPA_REQUIREMENTS.filter(
                            (c) => (generalResult?.computedGpa ?? 0) >= c.minGpa
                          ).sort((a, b) => {
                            const aApplied =
                              a.name.toLowerCase() === studentProgramLower;
                            const bApplied =
                              b.name.toLowerCase() === studentProgramLower;
                            if (aApplied === bApplied) return 0;
                            return aApplied ? -1 : 1;
                          });

                          if (eligibleCourses.length === 0) {
                            return (
                              <div className="col-span-full rounded-xl border border-dashed border-[#132337]/20 p-8 text-center">
                                <p className="text-sm font-medium text-[#132337]/70">
                                  No eligible course entrance tests found for your
                                  computed GPA.
                                </p>
                              </div>
                            );
                          }

                          return eligibleCourses.map((course) => {
                            const isAppliedCourse =
                              course.name.toLowerCase() === studentProgramLower;
                            return (
                              <div
                                key={course.id}
                                onClick={() => setPendingCourseChoice(course)}
                                className="relative overflow-hidden rounded-xl border border-[#132337]/15 bg-white p-5 transition-all cursor-pointer hover:border-[#d4a037] hover:shadow-md flex flex-col justify-between gap-4"
                              >
                                <div>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span
                                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                        isAppliedCourse
                                          ? "bg-emerald-100 text-emerald-800"
                                          : "bg-amber-100 text-amber-800"
                                      }`}
                                    >
                                      {isAppliedCourse
                                        ? "Applied Course"
                                        : "Other Eligible Course"}
                                    </span>
                                    <span className="text-xs text-[#132337]/60">
                                      Min GPA: {course.minGpa.toFixed(2)}
                                      {course.isBoardCourse ? " • Board" : ""}
                                    </span>
                                  </div>
                                  <h4 className="mt-2 font-serif text-lg font-semibold text-[#132337]">
                                    {course.name}
                                  </h4>
                                  <p className="mt-1 text-xs text-[#132337]/70">
                                    {isAppliedCourse
                                      ? "This is the program you applied for during admission."
                                      : "Note: Applicants who originally applied to this course may be prioritized, but you can still take and apply here."}
                                  </p>
                                </div>
                                <div className="w-full rounded-lg bg-[#132337] text-white text-center text-xs font-semibold py-2.5">
                                  Select {course.name} &rsaquo;
                                </div>
                              </div>
                            );
                          });
                        }

                        const visibleOnlineTests = hasGeneralAdmissionResult
                          ? publishedTests.filter(
                              (t) =>
                                t.forCourseFaculty &&
                                t.subject.trim().toLowerCase() ===
                                  chosenCourse.trim().toLowerCase()
                            )
                          : publishedTests.filter((t) => !t.forCourseFaculty);

                        if (visibleOnlineTests.length === 0) {
                          return (
                            <div className="col-span-full rounded-xl border border-dashed border-[#132337]/20 p-8 text-center">
                              <p className="text-sm font-medium text-[#132337]/70">
                                {chosenCourse
                                  ? `No published entrance test found yet for ${chosenCourse}.`
                                  : "No published online entrance tests are available at the moment."}
                              </p>
                            </div>
                          );
                        }

                        return visibleOnlineTests.map((t) => {
                          const existingResp = submittedTestMap[t.id];
                          const existingDq = disqualifiedTestMap[t.id];

                          let testHasPublishedDate = examMonths.some(
                            (m) =>
                              Array.isArray(m.availableDays) &&
                              m.availableDays.length > 0
                          );
                          let isTestUnlockedToday = isExamDateToday;

                          if (t.forCourseFaculty) {
                            const matchedSchedule = courseSchedules.find(
                              (cs) =>
                                cs.facultyEmail &&
                                t.createdBy &&
                                cs.facultyEmail.toLowerCase() ===
                                  t.createdBy.toLowerCase()
                            );
                            const schedMonths =
                              matchedSchedule?.examMonths ?? [];
                            testHasPublishedDate = schedMonths.some(
                              (m) =>
                                Array.isArray(m.availableDays) &&
                                m.availableDays.length > 0
                            );
                            isTestUnlockedToday =
                              testHasPublishedDate &&
                              schedMonths.some(
                                (m) =>
                                  m.year === nowDate.getFullYear() &&
                                  m.monthIndex === nowDate.getMonth() &&
                                  Array.isArray(m.availableDays) &&
                                  m.availableDays.includes(nowDate.getDate())
                              );
                          }

                          const isLocked =
                            !isTestUnlockedToday &&
                            !existingResp &&
                            !releasedResultMap[t.id] &&
                            !existingDq;
                          const canTake =
                            !isLocked && !existingResp && !existingDq;

                          return (
                            <div
                              key={t.id}
                              className={`relative overflow-hidden rounded-xl border p-5 transition-colors ${
                                !isLocked
                                  ? "border-[#132337]/15 hover:border-[#132337]/35"
                                  : "border-[#132337]/10 bg-[#f4f6f9]"
                              }`}
                            >
                              {isLocked && (
                                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#f4f6f9]/70 backdrop-blur-[1px] px-4 text-center">
                                  <div className="h-12 w-12 rounded-full bg-[#132337]/85 text-white flex items-center justify-center shadow-md">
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
                                        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                                      />
                                    </svg>
                                  </div>
                                  <p className="mt-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#132337]">
                                    {!testHasPublishedDate
                                      ? "Exam Date Not Published"
                                      : "Wait for Examination Date"}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#132337]/70">
                                    {!testHasPublishedDate
                                      ? "Exam schedule has not been published yet."
                                      : "Unlocks only on an official scheduled exam date."}
                                  </p>
                                </div>
                              )}
                              <div
                                className={`flex flex-col justify-between gap-4 h-full ${
                                  isLocked
                                    ? "opacity-40 grayscale pointer-events-none select-none"
                                    : ""
                                }`}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    {existingDq ? (
                                      <span className="rounded-full bg-red-100 text-red-700 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                        Disqualified
                                      </span>
                                    ) : existingResp ? (
                                      <span className="rounded-full bg-emerald-100 text-emerald-700 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                        Submitted
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-[#d4a037]/20 text-[#8a6510] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                        Published
                                      </span>
                                    )}
                                    <span className="text-xs text-[#132337]/60">
                                      {getTestDurationSeconds(t) > 0
                                        ? formatDurationShort(
                                            getTestDurationSeconds(t)
                                          )
                                        : "Untimed"}{" "}
                                      &bull; {t.questions.length} items
                                    </span>
                                  </div>
                                  <h4 className="mt-2 font-serif text-lg font-semibold text-[#132337]">
                                    {t.forCourseFaculty
                                      ? chosenCourse || t.subject || t.title
                                      : t.title}
                                  </h4>
                                  {t.forCourseFaculty && chosenCourse && (
                                    <p className="mt-0.5 text-[11px] font-semibold text-[#d4a037]">
                                      Selected Course: {chosenCourse}
                                    </p>
                                  )}
                                  <p className="mt-1 text-xs text-[#132337]/70 line-clamp-2">
                                    {existingDq
                                      ? `Disqualified: ${existingDq.reason}`
                                      : t.description}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={!canTake}
                                  onClick={() => {
                                    if (!canTake) return;
                                    stopCameraPreview();
                                    setSelectedOnlineTest(t);
                                  }}
                                  className={`w-full rounded-lg text-xs font-semibold py-2.5 transition-colors ${
                                    existingDq
                                      ? "bg-red-600/80 text-white cursor-not-allowed"
                                      : existingResp
                                        ? "bg-emerald-700/80 text-white cursor-not-allowed"
                                        : "bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 text-white cursor-pointer"
                                  }`}
                                >
                                  {existingDq
                                    ? "Disqualified • Attempt Locked"
                                    : existingResp
                                      ? "Examination Submitted"
                                      : "Take Online Test ›"}
                                </button>
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {activeTab === "credentials" && (
            <form
              key={`${savedCredentials?.submittedAt ?? "credentials"}-${canEditCredentials}`}
              ref={credentialsFormRef}
              onSubmit={handleSaveCredentials}
              onInput={() => {
                if (!canEditCredentials) return;
                setHasCredentialsChanges(true);
                setCredentialsSaved(false);
              }}
              onChange={() => {
                if (!canEditCredentials) return;
                setHasCredentialsChanges(true);
                setCredentialsSaved(false);
              }}
              className="max-w-5xl mx-auto space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl bg-white px-5 py-3.5 border border-[#132337]/15 shadow-xs">
                <div>
                  <p className="text-sm font-semibold text-[#132337]">
                    Submitted Credentials &amp; Documents
                  </p>
                  <p className="text-xs text-[#132337]/65">
                    {isVerified
                      ? "Your verified information and documents are read-only."
                      : hasLoadedVerification
                        ? "Review or update your submitted information and documents."
                        : "Checking your verification status…"}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 text-xs font-semibold">
                  {isVerified ? "Verified & Approved" : savedCredentials?.status || "Submitted"}
                </span>
              </div>

              {savedCredentials?.addressInfo && (
                <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-4">
                  <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                    Applicant Address &amp; Birth Place
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="rounded-lg bg-[#f9fafb] p-3.5 border border-[#132337]/10">
                      <p className="font-semibold text-[#132337]/60 uppercase tracking-wider text-[10px]">
                        Current Address
                      </p>
                      <p className="mt-1 text-sm text-[#132337]">
                        {formatAddressPart(
                          savedCredentials.addressInfo.currentAddress,
                          savedCredentials.addressInfo.formattedCurrentAddress
                        )}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f9fafb] p-3.5 border border-[#132337]/10">
                      <p className="font-semibold text-[#132337]/60 uppercase tracking-wider text-[10px]">
                        Permanent Address
                      </p>
                      <p className="mt-1 text-sm text-[#132337]">
                        {formatAddressPart(
                          savedCredentials.addressInfo.permanentAddress,
                          savedCredentials.addressInfo.formattedPermanentAddress
                        )}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#f9fafb] p-3.5 border border-[#132337]/10">
                      <p className="font-semibold text-[#132337]/60 uppercase tracking-wider text-[10px]">
                        Place of Birth
                      </p>
                      <p className="mt-1 text-sm text-[#132337]">
                        {formatAddressPart(
                          savedCredentials.addressInfo.birthAddress,
                          savedCredentials.addressInfo.formattedBirthAddress
                        )}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              <fieldset
                disabled={!canEditCredentials}
                className="min-w-0 rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-6"
              >
                <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                  Family &amp; Guardian Information
                </h2>

                <div className="pt-2 border-t border-[#132337]/10 space-y-4">
                  <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                    Father&apos;s Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Father&apos;s First Name
                      </label>
                      <input
                        required
                        name="fatherFirstName"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.fatherFirstName ?? ""
                        )}
                        placeholder="* Father's First Name"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Father&apos;s Middle Name
                      </label>
                      <input
                        name="fatherMiddleName"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.fatherMiddleName ?? ""
                        )}
                        placeholder="Father's Middle Name"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Father&apos;s Last Name
                      </label>
                      <input
                        required
                        name="fatherLastName"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.fatherLastName ?? ""
                        )}
                        placeholder="* Father's Last Name"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Father&apos;s Occupation
                      </label>
                      <input
                        required
                        name="fatherOccupation"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.fatherOccupation ?? ""
                        )}
                        placeholder="* Father's Occupation"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Father&apos;s Contact No.
                      </label>
                      <input
                        required
                        name="fatherContact"
                        type="tel"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.fatherContact ?? ""
                        )}
                        placeholder="* Father's Contact No."
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Father&apos;s Current Address
                      </label>
                      <input
                        required
                        name="fatherAddress"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.fatherAddress ?? ""
                        )}
                        placeholder="* Father's Current Address"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#132337]/10 space-y-4">
                  <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                    Mother&apos;s Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Mother&apos;s First Name
                      </label>
                      <input
                        required
                        name="motherFirstName"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.motherFirstName ?? ""
                        )}
                        placeholder="* Mother's First Name"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Mother&apos;s Maiden Middle Name
                      </label>
                      <input
                        name="motherMiddleName"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.motherMiddleName ?? ""
                        )}
                        placeholder="Mother's Maiden Middle Name"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Mother&apos;s Maiden Last Name
                      </label>
                      <input
                        required
                        name="motherLastName"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.motherLastName ?? ""
                        )}
                        placeholder="* Mother's Maiden Last Name"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Mother&apos;s Occupation
                      </label>
                      <input
                        required
                        name="motherOccupation"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.motherOccupation ?? ""
                        )}
                        placeholder="* Mother's Occupation"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Mother&apos;s Contact No.
                      </label>
                      <input
                        required
                        name="motherContact"
                        type="tel"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.motherContact ?? ""
                        )}
                        placeholder="* Mother's Contact No."
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Mother&apos;s Current Address
                      </label>
                      <input
                        required
                        name="motherAddress"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.motherAddress ?? ""
                        )}
                        placeholder="* Mother's Current Address"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#132337]/10 space-y-4">
                  <h3 className="text-xs uppercase tracking-[0.16em] font-bold text-[#132337]/70">
                    Legal Guardian
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Guardian Full Name
                      </label>
                      <input
                        required
                        name="guardianFullName"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.guardianFullName ?? ""
                        )}
                        placeholder="* Legal Guardian Full Name"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Relationship
                      </label>
                      <input
                        required
                        name="guardianRelationship"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.guardianRelationship ??
                            ""
                        )}
                        placeholder="* Guardian Relationship"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Guardian Contact No.
                      </label>
                      <input
                        required
                        name="guardianContact"
                        type="tel"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.guardianContact ?? ""
                        )}
                        placeholder="* Guardian Contact No."
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                        Guardian Address
                      </label>
                      <input
                        required
                        name="guardianAddress"
                        type="text"
                        defaultValue={String(
                          savedCredentials?.familyInfo?.guardianAddress ?? ""
                        )}
                        placeholder="* Guardian Current Address"
                        className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </fieldset>

              <fieldset
                disabled={!canEditCredentials}
                className="min-w-0 rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-4"
              >
                <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                  Senior High School Academic Background
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      Senior High School Name
                    </label>
                    <input
                      required
                      name="shsName"
                      type="text"
                      defaultValue={String(
                        savedCredentials?.shsBackground?.shsName ?? ""
                      )}
                      placeholder="* Senior High School Name"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      Senior High School Address
                    </label>
                    <input
                      required
                      name="shsAddress"
                      type="text"
                      defaultValue={String(
                        savedCredentials?.shsBackground?.shsAddress ?? ""
                      )}
                      placeholder="* Senior High School Address"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      School Type
                    </label>
                    <select
                      required
                      name="schoolType"
                      defaultValue={String(
                        savedCredentials?.shsBackground?.schoolType ?? ""
                      )}
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm bg-white focus:border-[#132337] focus:outline-none"
                    >
                      <option value="" disabled>
                        * School Type
                      </option>
                      <option value="public">Public High School</option>
                      <option value="private">Private High School</option>
                      <option value="science">Science High School</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      Learner Reference Number (LRN)
                    </label>
                    <input
                      required
                      name="lrn"
                      type="text"
                      inputMode="numeric"
                      minLength={12}
                      maxLength={12}
                      pattern="[0-9]{12}"
                      defaultValue={String(
                        savedCredentials?.shsBackground?.lrn ?? ""
                      )}
                      placeholder="* Learner Reference Number (LRN)"
                      className="w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      SHS Track / Strand
                    </label>
                    <select
                      required
                      name="strand"
                      defaultValue={String(
                        savedCredentials?.shsBackground?.strand ?? ""
                      )}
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
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      General Weighted Average (GWA)
                    </span>
                    <ShsGwaInput
                      defaultValue={String(
                        savedCredentials?.shsBackground?.gwa ?? ""
                      )}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      Year Graduated / Expected
                    </span>
                    <ShsGraduationYearInput
                      defaultValue={String(
                        savedCredentials?.shsBackground?.yearGraduated ?? ""
                      )}
                    />
                  </label>
                  <label className="block">
                    <span className="block text-[11px] font-semibold text-[#132337]/65 mb-1">
                      Honors / Academic Awards
                    </span>
                    <ShsHonorsSelect
                      defaultValue={String(
                        savedCredentials?.shsBackground?.honors ?? ""
                      )}
                    />
                  </label>
                </div>
              </fieldset>

              <section className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10">
                <h2 className="font-serif text-2xl font-semibold text-[#132337]">
                  Submitted Admission Documents
                </h2>
                <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {REQUIRED_DOCUMENTS.map((doc) => {
                    const savedDocument = savedCredentials?.documents?.[doc.key];
                    const fileName = canEditCredentials
                      ? uploadedFiles[doc.key] ?? savedDocument?.fileName
                      : savedDocument?.fileName;
                    const docUrl = savedDocument?.url;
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
                          {fileName && (
                            <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                              <span className="truncate text-[#132337] font-medium">
                                {fileName}
                              </span>
                              {docUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: doc.title,
                                      fileName,
                                      url: docUrl,
                                    })
                                  }
                                  className="shrink-0 font-semibold text-[#132337] underline hover:text-[#d4a037] cursor-pointer"
                                >
                                  View &rsaquo;
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        {canEditCredentials && (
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
                                setSelectedCredentialFiles((prev) => ({
                                  ...prev,
                                  [doc.key]: file,
                                }));
                                setHasCredentialsChanges(true);
                                setCredentialsSaved(false);
                              }
                            }}
                            className="text-xs text-[#132337]/80 file:mr-3 file:rounded-md file:border-0 file:bg-[#132337] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0c1826] cursor-pointer"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {credentialsSaveError && (
                  <div className="mt-5 rounded-xl bg-red-50 text-red-700 p-4 border border-red-200 text-sm">
                    {credentialsSaveError}
                  </div>
                )}

                {canEditCredentials && credentialsSaved && (
                  <div className="mt-5 rounded-xl bg-[#132337] text-white p-4 border-l-4 border-[#d4a037] text-sm">
                    Credentials &amp; {Object.keys(uploadedFiles).length} of{" "}
                    {REQUIRED_DOCUMENTS.length} documents saved. You will be
                    notified via email ({user.email}) once verified.
                  </div>
                )}

                {canEditCredentials && hasCredentialsChanges && (
                  <div className="mt-6 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingCredentials}
                      className="rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-60 text-white font-semibold text-sm px-6 py-2.5 transition-colors cursor-pointer"
                    >
                      {isSavingCredentials ? "Submitting..." : "Submit"}
                    </button>
                  </div>
                )}
              </section>
            </form>
          )}
          {pendingCourseChoice && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
              <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-[#132337]/15 space-y-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                    Confirm Course Entrance Exam
                  </p>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-[#132337]">
                    {pendingCourseChoice.name}
                  </h3>
                </div>
                {pendingCourseChoice.name.toLowerCase() !==
                  (user.program ?? "").trim().toLowerCase() && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    You originally applied for{" "}
                    <strong>{user.program || "another course"}</strong> during
                    admission. Applicants who applied to{" "}
                    <strong>{pendingCourseChoice.name}</strong> may be
                    prioritized, but you can still take this test and apply
                    here.
                  </div>
                )}
                <p className="text-xs text-[#132337]/75">
                  Are you sure you want to select{" "}
                  <strong className="text-[#132337]">
                    {pendingCourseChoice.name}
                  </strong>
                  ? Once confirmed, you <strong>cannot change</strong> your
                  chosen course.
                </p>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPendingCourseChoice(null)}
                    className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const selectedName = pendingCourseChoice.name;
                      setChosenCourse(selectedName);
                      try {
                        localStorage.setItem(
                          `jdjs_chosen_course_${user.id || user.email}`,
                          selectedName
                        );
                      } catch {
                        // ignore
                      }
                      setPendingCourseChoice(null);
                      setHasSignature(false);
                      setIdentityError("");
                      setShowIdentityModal(true);
                    }}
                    className="rounded-lg bg-[#132337] hover:bg-[#0c1826] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Confirm &amp; Lock Course
                  </button>
                </div>
              </div>
            </div>
          )}

          {showIdentityModal && !isPastRequirementDeadline && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
              <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl border border-[#132337]/15 space-y-5">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                    Course Application Verification
                  </p>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-[#132337]">
                    Draw Your Signature
                  </h3>
                  <p className="mt-1 text-xs text-[#132337]/70">
                    Selected Course:{" "}
                    <strong className="text-[#132337]">{chosenCourse}</strong>.
                    Draw your signature below to
                    complete your course application.
                  </p>
                  {!hasSignature && (
                    <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <strong>Submission Deadline:</strong>{" "}
                      {requirementDeadlineIso
                        ? new Date(
                            `${requirementDeadlineIso}T00:00:00`
                          ).toLocaleDateString("en-US", {
                            month: "long",
                            day: "numeric",
                            year: "numeric",
                          })
                        : `Before your scheduled exam${
                            earliestChosenCourseExamDate
                              ? ` (${earliestChosenCourseExamDate})`
                              : ""
                          }`}
                      .
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-[#132337]">
                      Signature
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const canvas = signatureCanvasRef.current;
                        if (!canvas) return;
                        const ctx = canvas.getContext("2d");
                        if (!ctx) return;
                        ctx.clearRect(0, 0, canvas.width, canvas.height);
                        sigHistoryRef.current = [];
                        setHasSignature(false);
                      }}
                      className="text-[11px] font-semibold text-[#132337]/70 hover:text-[#132337] underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="h-48 w-full rounded-xl border-2 border-[#132337]/20 bg-white overflow-hidden">
                    <canvas
                      ref={signatureCanvasRef}
                      width={400}
                      height={192}
                      className="w-full h-full touch-none cursor-crosshair"
                      onPointerDown={(e) => {
                        const canvas = signatureCanvasRef.current;
                        if (!canvas) return;
                        const ctx = canvas.getContext("2d");
                        if (!ctx) return;
                        sigMoveCountRef.current = 0;
                        sigHistoryRef.current.push(
                          ctx.getImageData(0, 0, canvas.width, canvas.height)
                        );
                        const rect = canvas.getBoundingClientRect();
                        const x =
                          ((e.clientX - rect.left) / rect.width) *
                          canvas.width;
                        const y =
                          ((e.clientY - rect.top) / rect.height) *
                          canvas.height;
                        ctx.strokeStyle = "#132337";
                        ctx.lineWidth = 2.5;
                        ctx.lineCap = "round";
                        ctx.lineJoin = "round";
                        ctx.beginPath();
                        ctx.moveTo(x, y);
                        setIsDrawingSig(true);
                        setHasSignature(true);
                        setIdentityError("");
                      }}
                      onPointerMove={(e) => {
                        if (!isDrawingSig) return;
                        const canvas = signatureCanvasRef.current;
                        if (!canvas) return;
                        const ctx = canvas.getContext("2d");
                        if (!ctx) return;
                        sigMoveCountRef.current = 0;
                        sigHistoryRef.current.push(
                          ctx.getImageData(0, 0, canvas.width, canvas.height)
                        );
                        const rect = canvas.getBoundingClientRect();
                        const x =
                          ((e.clientX - rect.left) / rect.width) *
                          canvas.width;
                        const y =
                          ((e.clientY - rect.top) / rect.height) *
                          canvas.height;
                        ctx.lineTo(x, y);
                        ctx.stroke();
                        sigMoveCountRef.current += 1;
                        if (sigMoveCountRef.current % 12 === 0) {
                          sigHistoryRef.current.push(
                            ctx.getImageData(0, 0, canvas.width, canvas.height)
                          );
                        }
                      }}
                      onPointerUp={() => setIsDrawingSig(false)}
                      onPointerLeave={() => setIsDrawingSig(false)}
                    />
                  </div>
                </div>

                {identityError && (
                  <p className="text-xs font-medium text-red-600">
                    {identityError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isSubmittingIdentity || !hasSignature}
                    onClick={async () => {
                      if (!hasSignature) return;
                      const canvas = signatureCanvasRef.current;
                      if (!canvas) return;
                      setIsSubmittingIdentity(true);
                      setIdentityError("");
                      try {
                        const sigBlob = await new Promise<Blob | null>(
                          (resolve) => canvas.toBlob(resolve, "image/png")
                        );
                        if (!sigBlob) {
                          throw new Error("Could not capture signature.");
                        }
                        const sigFile = new File(
                          [sigBlob],
                          `signature_${Date.now()}.png`,
                          { type: "image/png" }
                        );
                        const fd = new FormData();
                        fd.append("applicantId", user.id || "");
                        fd.append("applicantEmail", user.email || "");
                        fd.append("chosenCourse", chosenCourse);
                        fd.append("signature", sigFile);

                        const res = await fetch("/api/portal/course-identity", {
                          method: "POST",
                          body: fd,
                        });
                        const data = (await res.json()) as {
                          error?: string;
                        };
                        if (!res.ok) {
                          throw new Error(
                            data.error || "Failed to save your signature."
                          );
                        }
                        setIdentitySubmitted(true);
                        setUser((prev) => ({ ...prev, program: chosenCourse }));
                        try {
                          localStorage.setItem(
                            `jdjs_course_identity_${user.id || user.email}`,
                            "1"
                          );
                          const rawApp = localStorage.getItem("jdjs_applicant");
                          if (rawApp) {
                            const parsedApp = JSON.parse(rawApp) as Record<
                              string,
                              unknown
                            >;
                            localStorage.setItem(
                              "jdjs_applicant",
                              JSON.stringify({
                                ...parsedApp,
                                program: chosenCourse,
                              })
                            );
                          }
                        } catch {
                          // ignore
                        }
                        setShowIdentityModal(false);
                      } catch (err) {
                        setIdentityError(
                          err instanceof Error
                            ? err.message
                            : "Failed to save your signature."
                        );
                      } finally {
                        setIsSubmittingIdentity(false);
                      }
                    }}
                    className="rounded-lg bg-[#132337] hover:bg-[#0c1826] disabled:opacity-40 disabled:cursor-not-allowed px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    {isSubmittingIdentity ? "Saving..." : "Save Signature"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {previewDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl border border-[#132337]/15 overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#132337] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">
                  {previewDoc.title}
                </p>
                <p className="text-xs text-white/70 truncate">
                  {previewDoc.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close document preview"
                className="h-8 w-8 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 sm:p-6 bg-[#f4f6f9] flex-1 overflow-auto flex items-center justify-center">
              {previewDoc.url.toLowerCase().includes(".pdf") ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.title}
                  className="w-full h-[68vh] rounded-lg border border-[#132337]/15 bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewDoc.url}
                  alt={previewDoc.title}
                  className="max-h-[68vh] w-auto max-w-full object-contain rounded-lg shadow-sm"
                />
              )}
            </div>
            <div className="px-6 py-3 bg-white border-t border-[#132337]/10 flex items-center justify-end gap-3 shrink-0">
              <a
                href={previewDoc.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9]"
              >
                Open Original &rsaquo;
              </a>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {promoQueue.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="relative w-full max-w-2xl rounded-md bg-white shadow-2xl border border-[#d4a037]/40 overflow-hidden">
            <button
              type="button"
              onClick={() => setPromoQueue((prev) => prev.slice(1))}
              aria-label="Close announcement"
              className="absolute top-3 right-3 z-10 h-9 w-9 rounded-full bg-black/60 text-white hover:bg-black/85 flex items-center justify-center text-base font-bold shadow-md cursor-pointer"
            >
              ✕
            </button>

            <div className="relative h-72 sm:h-80 w-full bg-[#132337]">
              <Image
                src={promoQueue[0].imageUrl}
                alt={promoQueue[0].title}
                fill
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#132337] via-[#132337]/25 to-transparent" />
              <span className="absolute bottom-4 left-6 rounded-full bg-[#d4a037] text-[#0c1826] px-3 py-1 text-[11px] font-bold uppercase tracking-wider shadow">
                {promoQueue[0].badge}
              </span>
            </div>

            <div className="p-6 sm:p-7 space-y-2.5 bg-white">
              <h3 className="font-serif text-xl sm:text-2xl font-semibold text-[#132337]">
                {promoQueue[0].title}
              </h3>
              <p className="text-sm text-[#132337]/80 leading-relaxed">
                {promoQueue[0].description}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
