"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  createId,
  formatDurationLong,
  formatDurationShort,
  getSectionDurationSeconds,
  getTestDurationSeconds,
  type AdmissionTest,
  type AdmissionTestResponse,
  type QuestionResponseValue,
  type TestQuestion,
} from "@/lib/admission-test";
import { MarkdownMath } from "./MarkdownMath";
import { FaceEyeProctor } from "@/app/components/FaceEyeProctor";

interface TestSection {
  header: TestQuestion | null;
  items: TestQuestion[];
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed || 1;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function TestPreviewRunner({
  test,
  onSubmitResponse,
  onExitPreview,
  onExamActiveChange,
  onDisqualify,
  sessionKey,
  enableAntiCheat = false,
  mode = "preview",
  applicantId,
  initialApplicantName,
  initialApplicantEmail,
}: {
  test: AdmissionTest;
  onSubmitResponse: (resp: AdmissionTestResponse) => void;
  onExitPreview?: () => void;
  onExamActiveChange?: (inProgress: boolean) => void;
  onDisqualify?: (info: {
    reason: string;
    warningsCount: number;
    answers: Record<string, QuestionResponseValue>;
    durationSeconds: number;
  }) => void;
  sessionKey?: string;
  enableAntiCheat?: boolean;
  mode?: "preview" | "exam" | "review";
  applicantId?: string;
  initialApplicantName?: string;
  initialApplicantEmail?: string;
}) {
  const isLiveExam = mode === "exam";
  const isReview = mode === "review";
  const [applicantName, setApplicantName] = useState(
    initialApplicantName || (isLiveExam ? "Applicant" : "Preview Applicant")
  );
  const [applicantEmail, setApplicantEmail] = useState(
    initialApplicantEmail || "applicant@jdjs.edu"
  );
  const [answers, setAnswers] = useState<Record<string, QuestionResponseValue>>(
    {}
  );
  const [sectionIdx, setSectionIdx] = useState(0);
  const [submittedResp, setSubmittedResp] =
    useState<AdmissionTestResponse | null>(null);
  const [autoSubmittedByTimer, setAutoSubmittedByTimer] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [sectionElapsedSeconds, setSectionElapsedSeconds] = useState(0);
  const [attemptSeed, setAttemptSeed] = useState(() => {
    const idStr = applicantId || initialApplicantEmail || "";
    let hash = 0;
    for (let i = 0; i < idStr.length; i++) {
      hash = (hash * 31 + idStr.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) + Math.floor(Math.random() * 100000) + 1;
  });
  const sectionStartPerfRef = useRef<number | null>(null);
  const examDurationSeconds = isReview ? 0 : getTestDurationSeconds(test);
  const [hasStarted, setHasStarted] = useState(examDurationSeconds <= 0);
  const autoSubmittedRef = useRef(false);
  const startPerfRef = useRef<number | null>(null);
  const clockDisplayRef = useRef<HTMLSpanElement | null>(null);
  const latestRemainingRef = useRef<number | null>(null);
  const startedAtEpochRef = useRef<number | null>(null);
  const sectionStartedAtEpochRef = useRef<number | null>(null);
  const [isRestoredSession, setIsRestoredSession] = useState(false);
  const skipNextSectionResetRef = useRef(false);
  const prevSectionIdxRef = useRef(0);
  const lastAutoAdvancedSectionRef = useRef<number>(-1);
  const lastViolationAtRef = useRef<number>(0);
  const [warningsCount, setWarningsCount] = useState(0);
  const [sectionWarningsCount, setSectionWarningsCount] = useState<
    Record<number, number>
  >({});
  const [showTabWarningModal, setShowTabWarningModal] = useState(false);
  const [violationLevel, setViolationLevel] = useState<"reminder" | "warning">(
    "reminder"
  );
  const [disqualified, setDisqualified] = useState(false);
  const [lastViolationReason, setLastViolationReason] = useState("");
  const pendingDisqualifyRef = useRef<{
    reason: string;
    warningsCount: number;
  } | null>(null);
  const notifiedDisqualifyRef = useRef(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [startCountdown, setStartCountdown] = useState<number | null>(null);

  const examActive =
    hasStarted &&
    cameraReady &&
    startCountdown === null &&
    !submittedResp &&
    !disqualified;

  const handleCameraReady = useCallback(() => {
    setCameraReady((prev) => {
      if (!prev && !isRestoredSession) {
        setStartCountdown(3);
      }
      return true;
    });
  }, [isRestoredSession]);

  useEffect(() => {
    onExamActiveChange?.(hasStarted && !submittedResp && !disqualified);
  }, [hasStarted, submittedResp, disqualified, onExamActiveChange]);

  useEffect(() => {
    if (startCountdown === null) return;
    if (startCountdown <= 0) {
      const id = requestAnimationFrame(() => setStartCountdown(null));
      return () => cancelAnimationFrame(id);
    }
    const timer = setTimeout(() => {
      setStartCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [startCountdown]);

  const storageKey = !isReview && sessionKey ? `jdjs_exam_session_${sessionKey}` : null;

  // Restore persisted exam session (timer, answers, warnings, disqualification)
  useEffect(() => {
    if (!storageKey) return;
    const rafId = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return;
        const saved = JSON.parse(raw) as {
          startedAt?: number;
          sectionIdx?: number;
          sectionStartedAt?: number;
          answers?: Record<string, QuestionResponseValue>;
          warningsCount?: number;
          sectionWarningsCount?: Record<number, number>;
          attemptSeed?: number;
          disqualified?: boolean;
          submittedResp?: AdmissionTestResponse | null;
        };
        if (saved.answers) setAnswers(saved.answers);
        if (typeof saved.warningsCount === "number") {
          setWarningsCount(saved.warningsCount);
        }
        if (
          saved.sectionWarningsCount &&
          typeof saved.sectionWarningsCount === "object"
        ) {
          setSectionWarningsCount(saved.sectionWarningsCount);
        }
        if (typeof saved.attemptSeed === "number" && saved.attemptSeed > 0) {
          setAttemptSeed(saved.attemptSeed);
        }
        if (saved.disqualified) setDisqualified(true);
        if (saved.submittedResp) setSubmittedResp(saved.submittedResp);
        if (typeof saved.sectionIdx === "number" && saved.sectionIdx > 0) {
          skipNextSectionResetRef.current = true;
          prevSectionIdxRef.current = saved.sectionIdx;
          setSectionIdx(saved.sectionIdx);
        }
        if (
          typeof saved.sectionStartedAt === "number" &&
          saved.sectionStartedAt > 0
        ) {
          sectionStartedAtEpochRef.current = saved.sectionStartedAt;
          setSectionElapsedSeconds(
            Math.max(0, Math.floor((Date.now() - saved.sectionStartedAt) / 1000))
          );
        }
        if (typeof saved.startedAt === "number" && saved.startedAt > 0) {
          startedAtEpochRef.current = saved.startedAt;
          if (!saved.submittedResp && !saved.disqualified) {
            setIsRestoredSession(true);
          }
          const elapsed = Math.max(
            0,
            Math.floor((Date.now() - saved.startedAt) / 1000)
          );
          setElapsedSeconds(elapsed);
          setHasStarted(true);
        }
      } catch {
        // ignore malformed session
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [storageKey]);

  // Persist exam session whenever state changes
  useEffect(() => {
    const shouldPersist =
      examActive || Boolean(submittedResp) || disqualified || isRestoredSession;
    if (!storageKey || !shouldPersist) return;
    if (startedAtEpochRef.current === null && examActive) {
      startedAtEpochRef.current = Date.now() - elapsedSeconds * 1000;
    }
    if (sectionStartedAtEpochRef.current === null && examActive) {
      sectionStartedAtEpochRef.current = Date.now() - sectionElapsedSeconds * 1000;
    }
    if (startedAtEpochRef.current === null) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          startedAt: startedAtEpochRef.current,
          sectionIdx,
          sectionStartedAt: sectionStartedAtEpochRef.current,
          answers,
          warningsCount,
          sectionWarningsCount,
          attemptSeed,
          disqualified,
          submittedResp,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [
    storageKey,
    examActive,
    sectionIdx,
    answers,
    warningsCount,
    sectionWarningsCount,
    attemptSeed,
    disqualified,
    submittedResp,
    elapsedSeconds,
    sectionElapsedSeconds,
  ]);

  const triggerViolation = useCallback(
    (reason: string) => {
      if (
        !enableAntiCheat ||
        !examActive ||
        showTabWarningModal
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastViolationAtRef.current < 2000) return;
      lastViolationAtRef.current = now;
      setLastViolationReason(reason);

      setSectionWarningsCount((prevSec) => ({
        ...prevSec,
        [sectionIdx]: (prevSec[sectionIdx] ?? 0) + 1,
      }));
      setWarningsCount((prev) => {
        const next = prev + 1;
        if (next === 1) {
          setViolationLevel("reminder");
          setShowTabWarningModal(true);
        } else if (next === 2) {
          setViolationLevel("warning");
          setShowTabWarningModal(true);
        } else if (next >= 3) {
          setShowTabWarningModal(false);
          pendingDisqualifyRef.current = { reason, warningsCount: next };
          setDisqualified(true);
        }
        return next;
      });
    },
    [enableAntiCheat, examActive, showTabWarningModal, sectionIdx]
  );

  // Detect tab switching / window blur: 1st = reminder, 2nd = warning, 3rd = disqualified
  useEffect(() => {
    if (!enableAntiCheat || !examActive) return;

    const handleVisibility = () => {
      if (document.hidden) {
        triggerViolation("Tab switch or minimized browser detected.");
      }
    };
    const handleBlur = () => {
      triggerViolation("Left the examination window.");
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
    };
  }, [enableAntiCheat, examActive, triggerViolation]);

  const isAutoGradeEnabled = test.autoGrade !== false;
  const allowBackNav = test.allowBackNavigation !== false;
  const showProgress = test.showProgressBar !== false;

  // Split questions into sections based on section_break, applying shuffleQuestions & shuffleOptions
  const sections: TestSection[] = useMemo(() => {
    const result: TestSection[] = [];
    let current: TestSection = { header: null, items: [] };
    for (const q of test.questions) {
      if (q.type === "section_break") {
        if (current.header || current.items.length > 0) {
          result.push(current);
        }
        current = { header: q, items: [] };
      } else {
        const shouldShuffleOpts =
          test.shuffleOptions &&
          (q.type === "multiple_choice" ||
            q.type === "checkboxes" ||
            q.type === "dropdown");
        const preparedQ = shouldShuffleOpts
          ? {
              ...q,
              options: seededShuffle(
                q.options,
                attemptSeed + q.id.charCodeAt(0) * 31
              ),
            }
          : q;
        current.items.push(preparedQ);
      }
    }
    if (current.header || current.items.length > 0) {
      result.push(current);
    }
    if (result.length === 0) {
      result.push({ header: null, items: [] });
    }
    return result.map((sec, idx) => {
      const secWarn = sectionWarningsCount[idx] ?? 0;
      if (test.shuffleQuestions || secWarn > 0) {
        return {
          ...sec,
          items: seededShuffle(
            sec.items,
            attemptSeed + secWarn * 7919 + idx * 97
          ),
        };
      }
      return sec;
    });
  }, [
    test.questions,
    test.shuffleQuestions,
    test.shuffleOptions,
    attemptSeed,
    sectionWarningsCount,
  ]);

  // Monotonic timer; waits for camera+countdown on fresh start, keeps running immediately on page refresh
  const timerRunning =
    (examActive || (hasStarted && isRestoredSession)) &&
    !submittedResp &&
    !disqualified;

  useEffect(() => {
    if (!timerRunning) {
      startPerfRef.current = null;
      sectionStartPerfRef.current = null;
      return;
    }
    const nowEpoch = Date.now();
    const nowPerf = performance.now();
    if (startedAtEpochRef.current === null) {
      startedAtEpochRef.current = nowEpoch - elapsedSeconds * 1000;
    }
    if (sectionStartedAtEpochRef.current === null) {
      sectionStartedAtEpochRef.current =
        sectionIdx === 0 && elapsedSeconds === 0 && sectionElapsedSeconds === 0
          ? startedAtEpochRef.current
          : nowEpoch - sectionElapsedSeconds * 1000;
    }
    if (startPerfRef.current === null) {
      startPerfRef.current = nowPerf - elapsedSeconds * 1000;
    }
    if (sectionStartPerfRef.current === null) {
      sectionStartPerfRef.current = nowPerf - sectionElapsedSeconds * 1000;
    }
    const timer = setInterval(() => {
      const tickNow = Date.now();
      if (startedAtEpochRef.current !== null) {
        const secs = Math.max(
          0,
          Math.floor((tickNow - startedAtEpochRef.current) / 1000)
        );
        setElapsedSeconds(secs);
      }
      if (sectionStartedAtEpochRef.current !== null) {
        const secElapsed = Math.max(
          0,
          Math.floor((tickNow - sectionStartedAtEpochRef.current) / 1000)
        );
        setSectionElapsedSeconds(secElapsed);
      }
    }, 250);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning]);

  // Reset per-section timer only when user/auto-advance moves to a different section
  useEffect(() => {
    if (isReview) return;
    if (skipNextSectionResetRef.current) {
      skipNextSectionResetRef.current = false;
      prevSectionIdxRef.current = sectionIdx;
      return;
    }
    if (prevSectionIdxRef.current === sectionIdx) {
      return;
    }
    prevSectionIdxRef.current = sectionIdx;
    sectionStartPerfRef.current = performance.now();
    sectionStartedAtEpochRef.current = Date.now();
    const id = requestAnimationFrame(() => setSectionElapsedSeconds(0));
    return () => cancelAnimationFrame(id);
  }, [isReview, sectionIdx]);

  const currentSection = sections[sectionIdx] ?? sections[0];
  const sectionDurationSeconds = isReview
    ? 0
    : getSectionDurationSeconds(currentSection?.header);
  const totalQuestions = test.questions.filter(
    (q) => q.type !== "section_break"
  ).length;
  const answeredCount = test.questions.filter((q) => {
    if (q.type === "section_break") return false;
    const val = answers[q.id];
    if (!val) return false;
    if (val.selectedOptionIds && val.selectedOptionIds.length > 0) return true;
    if (val.textAnswer && val.textAnswer.trim().length > 0) return true;
    if (val.scaleValue !== undefined) return true;
    return false;
  }).length;

  const gradeQuestion = useCallback(
    (
      q: TestQuestion,
      val?: QuestionResponseValue
    ): { earned: number; isAutoGraded: boolean; isCorrect: boolean } => {
      if (!val)
        return {
          earned: 0,
          isAutoGraded: q.type !== "paragraph",
          isCorrect: false,
        };
      if (
        q.type === "multiple_choice" ||
        q.type === "dropdown" ||
        q.type === "true_false"
      ) {
        if (q.correctOptionIds.length === 0) {
          return { earned: 0, isAutoGraded: false, isCorrect: false };
        }
        const selected = val.selectedOptionIds?.[0];
        const ok = Boolean(selected && q.correctOptionIds.includes(selected));
        return { earned: ok ? q.points : 0, isAutoGraded: true, isCorrect: ok };
      }
      if (q.type === "checkboxes") {
        if (q.correctOptionIds.length === 0) {
          return { earned: 0, isAutoGraded: false, isCorrect: false };
        }
        const selected = [...(val.selectedOptionIds ?? [])].sort();
        const expected = [...q.correctOptionIds].sort();
        const ok =
          selected.length === expected.length &&
          selected.every((v, i) => v === expected[i]);
        return { earned: ok ? q.points : 0, isAutoGraded: true, isCorrect: ok };
      }
      if (q.type === "short_answer") {
        if (!q.correctTextAnswer?.trim()) {
          return { earned: 0, isAutoGraded: false, isCorrect: false };
        }
        const ok =
          (val.textAnswer ?? "").trim().toLowerCase() ===
          q.correctTextAnswer.trim().toLowerCase();
        return { earned: ok ? q.points : 0, isAutoGraded: true, isCorrect: ok };
      }
      return { earned: 0, isAutoGraded: false, isCorrect: false };
    },
    []
  );

  const performSubmit = useCallback(
    (fromTimer = false) => {
      if (autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;

      let autoScore = 0;
      let totalPossiblePoints = 0;
      for (const q of test.questions) {
        if (q.type === "section_break") continue;
        totalPossiblePoints += q.points;
        if (isAutoGradeEnabled) {
          autoScore += gradeQuestion(q, answers[q.id]).earned;
        }
      }

      const resp: AdmissionTestResponse = {
        id: createId("resp"),
        testId: test.id,
        applicantId,
        applicantName:
          applicantName.trim() || (isLiveExam ? "Applicant" : "Preview Applicant"),
        applicantEmail: applicantEmail.trim() || "applicant@jdjs.edu",
        submittedAt: new Date().toISOString(),
        durationSeconds: elapsedSeconds,
        answers,
        autoScore,
        totalPossiblePoints,
      };

      onSubmitResponse(resp);
      setAutoSubmittedByTimer(fromTimer);
      setSubmittedResp(resp);
    },
    [
      answers,
      applicantEmail,
      applicantName,
      elapsedSeconds,
      gradeQuestion,
      isAutoGradeEnabled,
      onSubmitResponse,
      applicantId,
      isLiveExam,
      test.id,
      test.questions,
    ]
  );

  useEffect(() => {
    if (!disqualified || notifiedDisqualifyRef.current) return;
    if (!pendingDisqualifyRef.current) return;
    notifiedDisqualifyRef.current = true;
    const info = pendingDisqualifyRef.current;
    onDisqualify?.({
      reason: info.reason,
      warningsCount: info.warningsCount,
      answers,
      durationSeconds: elapsedSeconds,
    });
  }, [disqualified, onDisqualify, answers, elapsedSeconds]);

  // Auto-advance section when per-section timer expires, or auto-submit when overall timer expires
  useEffect(() => {
    if (submittedResp || !hasStarted) return;
    if (examDurationSeconds > 0 && elapsedSeconds >= examDurationSeconds) {
      const id = requestAnimationFrame(() => {
        performSubmit(true);
      });
      return () => cancelAnimationFrame(id);
    }
    if (sectionDurationSeconds > 0) {
      const secLimit = sectionDurationSeconds;
      if (
        sectionElapsedSeconds >= secLimit &&
        lastAutoAdvancedSectionRef.current !== sectionIdx
      ) {
        lastAutoAdvancedSectionRef.current = sectionIdx;
        const id = requestAnimationFrame(() => {
          if (sectionIdx < sections.length - 1) {
            sectionStartPerfRef.current = performance.now();
            sectionStartedAtEpochRef.current = Date.now();
            setSectionElapsedSeconds(0);
            setSectionIdx((i) => i + 1);
          } else {
            performSubmit(true);
          }
        });
        return () => cancelAnimationFrame(id);
      }
    }
  }, [
    elapsedSeconds,
    sectionElapsedSeconds,
    sectionDurationSeconds,
    sectionIdx,
    sections.length,
    performSubmit,
    submittedResp,
    hasStarted,
    examDurationSeconds,
  ]);

  const resetPreview = () => {
    autoSubmittedRef.current = false;
    setAutoSubmittedByTimer(false);
    setAnswers({});
    setSectionIdx(0);
    setSubmittedResp(null);
    setElapsedSeconds(0);
    setSectionElapsedSeconds(0);
    setCameraReady(false);
    setStartCountdown(null);
    setAttemptSeed((s) => s + 1);
    setHasStarted(examDurationSeconds <= 0);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const remainingSeconds =
    examDurationSeconds > 0
      ? Math.max(0, examDurationSeconds - elapsedSeconds)
      : null;

  const sectionRemainingSeconds =
    sectionDurationSeconds > 0
      ? Math.max(0, sectionDurationSeconds - sectionElapsedSeconds)
      : null;

  const prevSectionTimed =
    sectionIdx > 0 &&
    getSectionDurationSeconds(sections[sectionIdx - 1]?.header) > 0;
  const isSectionLocked =
    sectionRemainingSeconds !== null && sectionRemainingSeconds > 0;

  useEffect(() => {
    latestRemainingRef.current = remainingSeconds;
  }, [remainingSeconds]);

  // Prevent DevTools DOM edits from altering the displayed chess clock time
  useEffect(() => {
    const el = clockDisplayRef.current;
    if (!el || remainingSeconds === null) return;
    const enforceClock = () => {
      const expected =
        latestRemainingRef.current !== null
          ? formatTime(latestRemainingRef.current)
          : "";
      if (expected && el.textContent !== expected) {
        el.textContent = expected;
      }
    };
    const observer = new MutationObserver(enforceClock);
    observer.observe(el, {
      characterData: true,
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [remainingSeconds !== null, hasStarted, submittedResp]);

  const totalPoints = test.questions.reduce(
    (sum, q) => sum + (q.type === "section_break" ? 0 : q.points),
    0
  );

  // Timed Test Start Confirmation Pop-up
  if (!hasStarted && examDurationSeconds > 0 && !submittedResp) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/75 backdrop-blur-xs px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-7 shadow-2xl border border-[#132337]/15">
          <div className="flex items-center gap-3 pb-4 border-b border-[#132337]/10">
            <div className="h-11 w-11 rounded-xl bg-[#132337] p-1.5 flex items-center justify-center ring-1 ring-[#d4a037]/40 shrink-0">
              <Image
                src="/902388482_2035060637139785_7112406203382343773_n.png"
                alt="JDJS University Crest"
                width={36}
                height={36}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#d4a037]">
                Timed Admission Test
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                {test.title}
              </h2>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-xs sm:text-sm text-[#132337]/80 leading-relaxed">
            <p>
              This is a <strong>timed test</strong>. Once you click{" "}
              <strong>Start Test</strong>, the{" "}
              <strong>{formatDurationLong(examDurationSeconds)}</strong> countdown will
              begin immediately and your answers will be automatically submitted
              when time runs out.
            </p>

            <div className="rounded-xl bg-[#f4f6f9] p-3.5 text-xs space-y-1 border border-[#132337]/10">
              <p>
                • Time Limit:{" "}
                <strong>{formatDurationLong(examDurationSeconds)}</strong>
              </p>
              <p>
                • Total Items: <strong>{totalQuestions}</strong> ({totalPoints}{" "}
                pts)
              </p>
              {enableAntiCheat && (
                <p className="text-amber-800">
                  • Anti-Cheat Rule: <strong>1st violation</strong> issues a
                  reminder, <strong>2nd violation</strong> issues a final
                  warning, and a <strong>3rd violation</strong> disqualifies
                  your attempt.
                </p>
              )}
            </div>

            <p className="font-serif italic text-sm font-medium text-[#132337]">
              Have the best of luck!
            </p>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setHasStarted(true);
              }}
              className="rounded-lg bg-[#d4a037] px-5 py-2 text-xs font-bold text-[#0c1826] hover:bg-[#c3902c] transition-colors cursor-pointer shadow-sm"
            >
              Start Test
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (disqualified) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl bg-white p-8 shadow-sm border border-red-200 text-center space-y-4">
        <div className="mx-auto h-14 w-14 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-2xl font-bold">
          ✕
        </div>
        <p className="text-xs uppercase tracking-[0.2em] font-bold text-red-600">
          Examination Terminated
        </p>
        <h2 className="font-serif text-2xl font-semibold text-[#132337]">
          You Have Been Disqualified
        </h2>
        <p className="text-sm text-[#132337]/75 leading-relaxed">
          {lastViolationReason ||
            "A repeated proctoring or tab-switching violation was detected after your final warning."}{" "}
          Your examination attempt for <strong>{test.title}</strong> has been
          disqualified.
        </p>
        {onExitPreview && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onExitPreview}
              className="rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white px-5 py-2.5 text-xs font-semibold cursor-pointer"
            >
              Back to Online Examination
            </button>
          </div>
        )}
      </div>
    );
  }

  if (submittedResp) {
    const canShowScore = test.showScoreImmediately && isAutoGradeEnabled;
    const pct =
      submittedResp.totalPossiblePoints > 0
        ? Math.round(
            (submittedResp.autoScore / submittedResp.totalPossiblePoints) * 100
          )
        : 0;
    const passed = pct >= test.passingPercentage;

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-2xl bg-white border-t-8 border-t-[#d4a037] border border-[#132337]/10 p-6 sm:p-8 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#d4a037]">
                {autoSubmittedByTimer
                  ? "Time Expired • Auto-Submitted"
                  : "Submission Recorded"}
              </p>
              <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
                {test.title}
              </h2>
              <p className="mt-1 text-xs text-[#132337]/65">
                Examinee: <strong>{submittedResp.applicantName}</strong> (
                {submittedResp.applicantEmail}) • Time taken:{" "}
                {formatTime(submittedResp.durationSeconds)}
              </p>
            </div>
            {canShowScore ? (
              <div className="text-right">
                <p className="text-xs font-semibold text-[#132337]/60">
                  Auto-Graded Score
                </p>
                <p className="font-serif text-3xl font-bold text-[#132337]">
                  {submittedResp.autoScore} / {submittedResp.totalPossiblePoints}
                </p>
                <span
                  className={`inline-block mt-1 rounded-full px-3 py-0.5 text-[11px] font-bold ${
                    passed
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {pct}% ({passed ? "Meets Passing Cut-off" : "Pending / Below Cut-off"})
                </span>
              </div>
            ) : (
              <span className="rounded-lg bg-[#f4f6f9] border border-[#132337]/15 px-3 py-1.5 text-xs font-semibold text-[#132337]/75">
                {test.customStatusBadge?.trim() || "Pending Committee Review"}
              </span>
            )}
          </div>

          {(!canShowScore || Boolean(test.customConfirmationMessage?.trim())) && (
            <div className="mt-4 rounded-xl bg-[#f4f6f9] border border-[#132337]/10 p-4 text-xs sm:text-sm text-[#132337]/80">
              <MarkdownMath
                content={
                  test.customConfirmationMessage?.trim() ||
                  "Your responses have been recorded and will be reviewed by the Admissions Committee."
                }
              />
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {!isLiveExam && (
              <button
                type="button"
                onClick={resetPreview}
                className="rounded-lg bg-[#132337] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
              >
                Retake Preview
              </button>
            )}
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
              >
                {isLiveExam ? "Back to Online Examination" : "Back to Form Editor"}
              </button>
            )}
          </div>
        </div>

        {canShowScore && (
          <div className="space-y-4">
            {test.questions
              .filter((q) => q.type !== "section_break")
              .map((q, idx) => {
                const val = submittedResp.answers[q.id];
                const result = gradeQuestion(q, val);
                return (
                  <div
                    key={q.id}
                    className={`rounded-2xl bg-white p-5 border shadow-xs ${
                      result.isAutoGraded
                        ? result.isCorrect
                          ? "border-emerald-300"
                          : "border-red-200"
                        : "border-[#132337]/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#132337]/55">
                        Question {idx + 1}
                      </span>
                      <span className="text-xs font-semibold">
                        {result.isAutoGraded ? (
                          <span
                            className={
                              result.isCorrect
                                ? "text-emerald-700"
                                : "text-red-600"
                            }
                          >
                            {result.earned} / {q.points} pts
                          </span>
                        ) : (
                          <span className="text-[#b5831d]">
                            Manual Grading ({q.points} pts)
                          </span>
                        )}
                      </span>
                    </div>
                    <MarkdownMath
                      content={q.title}
                      className="text-sm font-medium"
                    />
                    {q.explanation && (
                      <div className="mt-3 rounded-xl bg-[#f4f6f9] p-3 border border-[#132337]/10">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#b5831d] mb-1">
                          Solution / Explanation
                        </p>
                        <MarkdownMath
                          content={q.explanation}
                          className="text-xs sm:text-sm"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      {/* Strike 1 Reminder / Strike 2 Final Warning Modal */}
      {showTabWarningModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
          <div
            className={`w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border-2 space-y-4 ${
              violationLevel === "reminder"
                ? "border-[#132337]/30"
                : "border-amber-400"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`h-10 w-10 rounded-full flex items-center justify-center text-lg font-bold shrink-0 ${
                  violationLevel === "reminder"
                    ? "bg-[#132337]/10 text-[#132337]"
                    : "bg-amber-100 text-amber-700"
                }`}
              >
                {violationLevel === "reminder" ? "i" : "!"}
              </div>
              <div>
                <p
                  className={`text-[10px] font-bold uppercase tracking-[0.18em] ${
                    violationLevel === "reminder"
                      ? "text-[#132337]/70"
                      : "text-amber-700"
                  }`}
                >
                  {violationLevel === "reminder"
                    ? "Reminder (Strike 1 of 3)"
                    : "Final Warning (Strike 2 of 3)"}
                </p>
                <h3 className="font-serif text-lg font-semibold text-[#132337]">
                  {violationLevel === "reminder"
                    ? "Please Keep Centered on Screen"
                    : "Proctoring Violation Detected"}
                </h3>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-[#132337]/80 leading-relaxed">
              {lastViolationReason ||
                "Suspicious activity (tab switch or looking away from screen) was detected."}{" "}
              {violationLevel === "reminder" ? (
                <strong className="text-[#132337]">
                  Please face forward and keep your eyes on the exam. Your next
                  violation will issue a final warning.
                </strong>
              ) : (
                <strong className="text-red-700">
                  One more violation (3rd strike) will immediately disqualify
                  your test.
                </strong>
              )}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  lastViolationAtRef.current = Date.now();
                  setShowTabWarningModal(false);
                }}
                className="rounded-lg bg-[#132337] hover:bg-[#0c1826] text-white px-5 py-2 text-xs font-semibold cursor-pointer"
              >
                {violationLevel === "reminder"
                  ? "Got It, Return to Exam"
                  : "Return to Exam"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {zoomImageUrl && (
        <div
          onClick={() => setZoomImageUrl(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/80 p-4 cursor-zoom-out"
        >
          <img
            src={zoomImageUrl}
            alt="Zoomed question figure"
            className="max-h-[90vh] max-w-[92vw] rounded-xl bg-white p-2 shadow-2xl object-contain"
          />
        </div>
      )}

      <div
        className={`grid grid-cols-1 gap-6 items-start ${isReview ? "" : "lg:grid-cols-[minmax(0,1fr)_240px]"}`}
      >
        <div className="relative min-w-0">
          {!isReview && !examActive && (
            <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none px-4">
              <div className="rounded-2xl bg-[#0c1826]/90 text-white border border-[#d4a037]/50 px-8 py-6 text-center shadow-2xl backdrop-blur-sm max-w-sm w-full">
                {!cameraReady ? (
                  <div className="space-y-2">
                    <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#d4a037] border-t-transparent animate-spin" />
                    <p className="text-xs uppercase tracking-[0.18em] font-bold text-[#d4a037]">
                      Camera &amp; Sensor Setup
                    </p>
                    <p className="text-xs text-white/80">
                      Waiting for camera permission and face sensor scan. Your
                      timer will start after a 3-second countdown.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-[0.2em] font-bold text-[#d4a037]">
                      Camera Ready • Get Set
                    </p>
                    <p className="font-mono text-6xl sm:text-7xl font-black text-white tabular-nums">
                      {startCountdown}
                    </p>
                    <p className="text-xs text-white/75">
                      Examination timer starts now...
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          <div
            className={`min-w-0 space-y-5 transition-opacity duration-300 ${
              !isReview && !examActive ? "opacity-35 pointer-events-none select-none" : ""
            }`}
          >

      {/* Form Header */}
      <div className="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-[#d4a037]/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#9c6e12]">
              {isLiveExam
                ? `Official Online Examination • ${test.subject}`
                : `Interactive Test Preview • ${test.subject}`}
            </span>
            <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-semibold text-[#132337]">
              {test.title}
            </h2>
          </div>
        </div>

        {test.description && (
          <MarkdownMath
            content={test.description}
            className="mt-3 text-sm text-[#132337]/80"
          />
        )}

        {/* Progress Bar */}
        {showProgress && (
          <div className="mt-5 pt-4 border-t border-[#132337]/10">
            <div className="flex items-center justify-between text-xs font-semibold text-[#132337]/70 mb-1.5">
              <span>
                Section {sectionIdx + 1} of {sections.length}
              </span>
              <span>
                {answeredCount} of {totalQuestions} answered
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#f4f6f9] overflow-hidden">
              <div
                className="h-full bg-[#d4a037] transition-all duration-300"
                style={{
                  width: `${
                    totalQuestions > 0
                      ? Math.round((answeredCount / totalQuestions) * 100)
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Examinee Info */}
        {!isReview && sectionIdx === 0 && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#f4f6f9] p-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#132337]/70">
                {isLiveExam ? "Examinee Name" : "Examinee Name (Preview)"}
              </label>
              <input
                type="text"
                value={applicantName}
                readOnly={isLiveExam}
                onChange={(e) => {
                  if (!isLiveExam) setApplicantName(e.target.value);
                }}
                className={`mt-1 w-full rounded-lg border border-[#132337]/15 px-3 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none ${
                  isLiveExam ? "bg-[#eef2f6] text-[#132337]/80" : "bg-white"
                }`}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#132337]/70">
                {isLiveExam ? "Examinee Email" : "Examinee Email (Preview)"}
              </label>
              <input
                type="email"
                value={applicantEmail}
                readOnly={isLiveExam}
                onChange={(e) => {
                  if (!isLiveExam) setApplicantEmail(e.target.value);
                }}
                className={`mt-1 w-full rounded-lg border border-[#132337]/15 px-3 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none ${
                  isLiveExam ? "bg-[#eef2f6] text-[#132337]/80" : "bg-white"
                }`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Section Header Card */}
      {currentSection.header && (
        <div className="rounded-2xl bg-[#132337] text-white p-6 shadow-sm">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#d4a037]">
            Section {sectionIdx + 1}
          </p>
          <MarkdownMath
            content={currentSection.header.title}
            className="mt-1 font-serif text-xl font-semibold [&_*]:text-white"
          />
          {currentSection.header.description && (
            <MarkdownMath
              content={currentSection.header.description}
              className="mt-1.5 text-sm [&_*]:text-white/80"
            />
          )}
          {currentSection.header.image && (
            <div className="mt-4 rounded-xl bg-white/10 p-3 text-center">
              <img
                src={currentSection.header.image.url}
                alt={currentSection.header.image.alt || "Section figure"}
                onClick={() =>
                  setZoomImageUrl(currentSection.header!.image!.url)
                }
                className="max-h-72 mx-auto rounded-lg object-contain cursor-zoom-in bg-white"
              />
              {currentSection.header.image.caption && (
                <p className="mt-2 text-xs text-white/80">
                  {currentSection.header.image.caption}
                </p>
              )}
            </div>
          )}
          {currentSection.header.links.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {currentSection.header.links.map((lnk) => (
                <a
                  key={lnk.id}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#d4a037] hover:bg-white/20"
                >
                  🔗 {lnk.label}
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Questions in Current Section */}
      {currentSection.items.map((q, qIdx) => {
        const val = answers[q.id] ?? {};
        return (
          <div
            key={q.id}
            className="rounded-2xl bg-white border border-[#132337]/10 p-6 shadow-xs space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#132337]/50">
                    Question {qIdx + 1}
                  </span>
                </div>
                <MarkdownMath
                  content={q.title}
                  className="text-sm sm:text-base font-medium text-[#132337]"
                />
                {q.description && (
                  <MarkdownMath
                    content={q.description}
                    className="mt-1.5 text-xs sm:text-sm text-[#132337]/70"
                  />
                )}
              </div>
              <span className="shrink-0 rounded-md bg-[#f4f6f9] px-2.5 py-1 text-xs font-semibold text-[#132337]">
                {q.points} {q.points === 1 ? "pt" : "pts"}
              </span>
            </div>

            {q.image && (
              <div className="rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-3 text-center">
                <img
                  src={q.image.url}
                  alt={q.image.alt || "Question figure"}
                  onClick={() => setZoomImageUrl(q.image!.url)}
                  className="max-h-72 mx-auto rounded-lg object-contain cursor-zoom-in bg-white"
                />
                {q.image.caption && (
                  <p className="mt-2 text-xs text-[#132337]/65">
                    {q.image.caption}
                  </p>
                )}
              </div>
            )}

            {q.links.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {q.links.map((lnk) => (
                  <a
                    key={lnk.id}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#132337]/15 bg-[#f4f6f9] px-3 py-1 text-xs font-medium text-[#132337] hover:border-[#d4a037] hover:text-[#b5831d]"
                  >
                    🔗 {lnk.label}
                  </a>
                ))}
              </div>
            )}

            {/* Answer Controls */}
            {(q.type === "multiple_choice" || q.type === "true_false") && (
              <div className="space-y-2">
                {q.options.map((opt) => {
                  const checked = val.selectedOptionIds?.[0] === opt.id;
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 cursor-pointer transition-colors ${
                        checked
                          ? "border-[#132337] bg-[#132337]/5"
                          : "border-[#132337]/15 hover:bg-[#f4f6f9]"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q_${q.id}`}
                        checked={checked}
                        onChange={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: { selectedOptionIds: [opt.id] },
                          }))
                        }
                        className="h-4 w-4 accent-[#132337]"
                      />
                      <MarkdownMath content={opt.text} className="text-sm" />
                    </label>
                  );
                })}
              </div>
            )}

            {q.type === "checkboxes" && (
              <div className="space-y-2">
                {q.options.map((opt) => {
                  const selected = val.selectedOptionIds ?? [];
                  const checked = selected.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 cursor-pointer transition-colors ${
                        checked
                          ? "border-[#132337] bg-[#132337]/5"
                          : "border-[#132337]/15 hover:bg-[#f4f6f9]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? selected.filter((id) => id !== opt.id)
                            : [...selected, opt.id];
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: { selectedOptionIds: next },
                          }));
                        }}
                        className="h-4 w-4 accent-[#132337] rounded"
                      />
                      <MarkdownMath content={opt.text} className="text-sm" />
                    </label>
                  );
                })}
              </div>
            )}

            {q.type === "dropdown" && (
              <select
                value={val.selectedOptionIds?.[0] ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.id]: e.target.value
                      ? { selectedOptionIds: [e.target.value] }
                      : {},
                  }))
                }
                className="w-full sm:w-72 rounded-xl border border-[#132337]/20 bg-white px-3.5 py-2 text-sm focus:border-[#d4a037] focus:outline-none"
              >
                <option value="">Choose an option...</option>
                {q.options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.text}
                  </option>
                ))}
              </select>
            )}

            {q.type === "short_answer" && (
              <input
                type="text"
                value={val.textAnswer ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.id]: { textAnswer: e.target.value },
                  }))
                }
                placeholder="Type your answer..."
                className="w-full rounded-xl border border-[#132337]/20 px-4 py-2.5 text-sm focus:border-[#d4a037] focus:outline-none"
              />
            )}

            {q.type === "paragraph" && (
              <textarea
                rows={4}
                value={val.textAnswer ?? ""}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [q.id]: { textAnswer: e.target.value },
                  }))
                }
                placeholder="Write your full response here..."
                className="w-full rounded-xl border border-[#132337]/20 p-3.5 text-sm focus:border-[#d4a037] focus:outline-none"
              />
            )}

            {q.type === "linear_scale" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f4f6f9] p-4">
                <span className="text-xs font-medium text-[#132337]/70">
                  {q.scaleMinLabel || q.scaleMin || 1}
                </span>
                <div className="flex flex-wrap gap-2">
                  {Array.from(
                    { length: (q.scaleMax ?? 5) - (q.scaleMin ?? 1) + 1 },
                    (_, i) => (q.scaleMin ?? 1) + i
                  ).map((num) => {
                    const selected = val.scaleValue === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [q.id]: { scaleValue: num },
                          }))
                        }
                        className={`h-9 w-9 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                          selected
                            ? "bg-[#132337] text-[#d4a037]"
                            : "bg-white border border-[#132337]/20 text-[#132337] hover:border-[#d4a037]"
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-medium text-[#132337]/70">
                  {q.scaleMaxLabel || q.scaleMax || 5}
                </span>
              </div>
            )}
          </div>
        );
      })}

      {/* Navigation & Submit */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex gap-2">
          {sectionIdx > 0 &&
            (isReview ||
              (allowBackNav && sectionDurationSeconds <= 0 && !prevSectionTimed)) && (
              <button
                type="button"
                onClick={() => setSectionIdx((i) => Math.max(0, i - 1))}
                className="rounded-xl border border-[#132337]/20 bg-white px-5 py-2.5 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
              >
                ← Back
              </button>
            )}
          {onExitPreview && !isLiveExam && (
            <button
              type="button"
              onClick={onExitPreview}
              className="rounded-xl border border-[#132337]/15 bg-white px-4 py-2.5 text-xs font-semibold text-[#132337]/70 hover:text-[#132337] cursor-pointer"
            >
              Exit Preview
            </button>
          )}
        </div>

        <div className="flex gap-2">
          {sectionIdx < sections.length - 1 ? (
            <button
              type="button"
              disabled={isSectionLocked}
              onClick={() => {
                if (!isSectionLocked) setSectionIdx((i) => i + 1);
              }}
              className={`rounded-xl px-6 py-2.5 text-xs font-semibold transition-colors ${
                isSectionLocked
                  ? "bg-[#132337]/40 text-white/80 cursor-not-allowed"
                  : "bg-[#132337] text-white hover:bg-[#0c1826] cursor-pointer"
              }`}
            >
              {isSectionLocked && sectionRemainingSeconds !== null
                ? `Next Section (${formatTime(sectionRemainingSeconds)})`
                : "Next Section →"}
            </button>
          ) : !isReview && (
            <button
              type="button"
              onClick={() => performSubmit(false)}
              className="rounded-xl bg-[#d4a037] px-6 py-2.5 text-xs font-bold text-[#0c1826] hover:bg-[#c3902c] cursor-pointer shadow-sm"
            >
              Submit Admission Test
            </button>
          )}
        </div>
      </div>
          </div>
        </div>

        {/* Upper-Right Chess-Clock Style Timers & Live Proctoring Sensor */}
        {!isReview && (
          <aside className="order-first lg:order-last lg:sticky lg:top-24 space-y-4">
            {remainingSeconds !== null && (
              <div className="rounded-2xl bg-[#0c1826] text-white border-2 border-[#d4a037]/50 shadow-xl overflow-hidden select-none">
                <div className="bg-[#132337] px-4 py-2.5 flex items-center justify-between border-b border-white/10">
                  <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] font-bold text-[#d4a037]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        remainingSeconds <= 60
                          ? "bg-red-500 animate-ping"
                          : "bg-emerald-400 animate-pulse"
                      }`}
                    />
                    Exam Clock
                  </span>
                  <span className="text-[10px] font-medium text-white/60">
                    {formatDurationShort(examDurationSeconds)} limit
                  </span>
                </div>

              <div className="p-4 space-y-3">
                <div
                  className={`rounded-xl px-3 py-4 text-center border ${
                    remainingSeconds === 0
                      ? "bg-red-950/80 border-red-500/60"
                      : remainingSeconds <= 60
                      ? "bg-amber-950/60 border-amber-400/60"
                      : "bg-[#08111c] border-white/10"
                  }`}
                >
                  <span
                    ref={clockDisplayRef}
                    className={`block font-mono text-4xl sm:text-5xl font-extrabold tracking-widest tabular-nums ${
                      remainingSeconds === 0
                        ? "text-red-400"
                        : remainingSeconds <= 60
                        ? "text-amber-300 animate-pulse"
                        : "text-[#d4a037]"
                    }`}
                  >
                    {formatTime(remainingSeconds)}
                  </span>
                  <span className="mt-1.5 block text-[10px] uppercase tracking-[0.2em] text-white/55 font-semibold">
                    Time Remaining
                  </span>
                </div>

                {showProgress && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-white/75">
                      <span>Answered</span>
                      <span className="font-semibold text-[#d4a037]">
                        {answeredCount} / {totalQuestions}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[#d4a037] transition-all"
                        style={{
                          width: `${
                            totalQuestions > 0
                              ? Math.round(
                                  (answeredCount / totalQuestions) * 100
                                )
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
            )}

            {sectionRemainingSeconds !== null && (
              <div className="rounded-2xl bg-[#132337] text-white border-2 border-[#d4a037]/60 shadow-xl overflow-hidden select-none">
                <div className="bg-[#0c1826] px-4 py-2.5 flex items-center justify-between border-b border-white/10">
                  <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] font-bold text-[#d4a037]">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        sectionRemainingSeconds <= 30
                          ? "bg-red-500 animate-ping"
                          : "bg-amber-400 animate-pulse"
                      }`}
                    />
                    Section {sectionIdx + 1} Clock
                  </span>
                  <span className="text-[10px] font-medium text-white/60">
                    {formatDurationShort(sectionDurationSeconds)} limit
                  </span>
                </div>
                <div className="p-4">
                  <div
                    className={`rounded-xl px-3 py-3 text-center border ${
                      sectionRemainingSeconds === 0
                        ? "bg-red-950/80 border-red-500/60"
                        : sectionRemainingSeconds <= 30
                          ? "bg-amber-950/60 border-amber-400/60"
                          : "bg-[#08111c] border-white/10"
                    }`}
                  >
                    <span
                      className={`block font-mono text-3xl sm:text-4xl font-extrabold tracking-widest tabular-nums ${
                        sectionRemainingSeconds === 0
                          ? "text-red-400"
                          : sectionRemainingSeconds <= 30
                            ? "text-amber-300 animate-pulse"
                            : "text-white"
                      }`}
                    >
                      {formatTime(sectionRemainingSeconds)}
                    </span>
                    <span className="mt-1 block text-[10px] uppercase tracking-[0.16em] text-white/55 font-semibold">
                      Section Time Remaining
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-white p-3.5 border border-[#132337]/15 shadow-sm space-y-2.5">
              <p className="text-[10px] uppercase tracking-[0.18em] font-bold text-[#132337]/70">
                Live Face &amp; Eye Sensor
              </p>
              <FaceEyeProctor
                active={hasStarted && !submittedResp && !disqualified}
                compact
                showLandmarks={false}
                onReady={handleCameraReady}
                onWarning={(reason) => triggerViolation(reason)}
              />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
