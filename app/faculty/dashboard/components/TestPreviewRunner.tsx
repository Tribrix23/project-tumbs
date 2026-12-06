"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  createId,
  type AdmissionTest,
  type AdmissionTestResponse,
  type QuestionResponseValue,
  type TestQuestion,
} from "@/lib/admission-test";
import { MarkdownMath } from "./MarkdownMath";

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
}: {
  test: AdmissionTest;
  onSubmitResponse: (resp: AdmissionTestResponse) => void;
  onExitPreview?: () => void;
}) {
  const [applicantName, setApplicantName] = useState("Preview Applicant");
  const [applicantEmail, setApplicantEmail] = useState("applicant@jdjs.edu");
  const [answers, setAnswers] = useState<Record<string, QuestionResponseValue>>(
    {}
  );
  const [sectionIdx, setSectionIdx] = useState(0);
  const [submittedResp, setSubmittedResp] =
    useState<AdmissionTestResponse | null>(null);
  const [autoSubmittedByTimer, setAutoSubmittedByTimer] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [attemptSeed, setAttemptSeed] = useState(1);
  const [hasStarted, setHasStarted] = useState(test.timeLimitMinutes <= 0);
  const autoSubmittedRef = useRef(false);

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
    if (test.shuffleQuestions) {
      return result.map((sec, idx) => ({
        ...sec,
        items: seededShuffle(sec.items, attemptSeed + idx * 97),
      }));
    }
    return result;
  }, [test.questions, test.shuffleQuestions, test.shuffleOptions, attemptSeed]);

  useEffect(() => {
    if (submittedResp || !hasStarted) return;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [submittedResp, hasStarted]);

  const currentSection = sections[sectionIdx] ?? sections[0];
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
        applicantName: applicantName.trim() || "Preview Applicant",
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
      test.id,
      test.questions,
    ]
  );

  // Auto-submit when timer reaches 00:00
  useEffect(() => {
    if (submittedResp || test.timeLimitMinutes <= 0) return;
    const limitSeconds = test.timeLimitMinutes * 60;
    if (elapsedSeconds >= limitSeconds) {
      const id = requestAnimationFrame(() => {
        performSubmit(true);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [elapsedSeconds, performSubmit, submittedResp, test.timeLimitMinutes]);

  const resetPreview = () => {
    autoSubmittedRef.current = false;
    setAutoSubmittedByTimer(false);
    setAnswers({});
    setSectionIdx(0);
    setSubmittedResp(null);
    setElapsedSeconds(0);
    setAttemptSeed((s) => s + 1);
    setHasStarted(test.timeLimitMinutes <= 0);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const remainingSeconds =
    test.timeLimitMinutes > 0
      ? Math.max(0, test.timeLimitMinutes * 60 - elapsedSeconds)
      : null;

  const totalPoints = test.questions.reduce(
    (sum, q) => sum + (q.type === "section_break" ? 0 : q.points),
    0
  );

  // Timed Test Start Confirmation Pop-up
  if (!hasStarted && test.timeLimitMinutes > 0 && !submittedResp) {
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
              <strong>{test.timeLimitMinutes}-minute</strong> countdown will
              begin immediately and your answers will be automatically submitted
              when time runs out.
            </p>

            <div className="rounded-xl bg-[#f4f6f9] p-3.5 text-xs space-y-1 border border-[#132337]/10">
              <p>
                • Time Limit:{" "}
                <strong>{test.timeLimitMinutes} minutes</strong>
              </p>
              <p>
                • Total Items: <strong>{totalQuestions}</strong> ({totalPoints}{" "}
                pts)
              </p>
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
              onClick={() => setHasStarted(true)}
              className="rounded-lg bg-[#d4a037] px-5 py-2 text-xs font-bold text-[#0c1826] hover:bg-[#c3902c] transition-colors cursor-pointer shadow-sm"
            >
              Start Test
            </button>
          </div>
        </div>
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
            <button
              type="button"
              onClick={resetPreview}
              className="rounded-lg bg-[#132337] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
            >
              Retake Preview
            </button>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
              >
                Back to Form Editor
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
    <div className="max-w-3xl mx-auto space-y-5">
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

      {/* Sticky Countdown Timer Bar (stays visible while scrolling) */}
      {remainingSeconds !== null && (
        <div className="sticky top-48 z-10 flex items-center justify-between gap-4 rounded-xl bg-[#0c1826]/95 backdrop-blur-sm px-4 py-2.5 text-white shadow-lg border border-[#d4a037]/30">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-semibold text-white/80 truncate">
              {test.title}
            </span>
            {showProgress && (
              <span className="hidden sm:inline-block rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/75">
                {answeredCount}/{totalQuestions} answered
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-[#d4a037] font-bold">
              ⏱ Time Remaining
            </span>
            <span
              className={`rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${
                remainingSeconds === 0
                  ? "bg-red-600 text-white"
                  : remainingSeconds <= 60
                  ? "bg-amber-500 text-[#0c1826] animate-pulse"
                  : "bg-white/10 text-[#d4a037]"
              }`}
            >
              {formatTime(remainingSeconds)}
            </span>
          </div>
        </div>
      )}

      {/* Form Header */}
      <div className="rounded-2xl bg-white border-t-8 border-t-[#132337] border border-[#132337]/10 p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-[#d4a037]/20 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#9c6e12]">
              Interactive Test Preview • {test.subject}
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

        {/* Preview Examinee Info */}
        {sectionIdx === 0 && (
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#f4f6f9] p-3.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#132337]/70">
                Examinee Name (Preview)
              </label>
              <input
                type="text"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#132337]/15 bg-white px-3 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#132337]/70">
                Examinee Email (Preview)
              </label>
              <input
                type="email"
                value={applicantEmail}
                onChange={(e) => setApplicantEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#132337]/15 bg-white px-3 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none"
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
          {sectionIdx > 0 && allowBackNav && (
            <button
              type="button"
              onClick={() => setSectionIdx((i) => Math.max(0, i - 1))}
              className="rounded-xl border border-[#132337]/20 bg-white px-5 py-2.5 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
            >
              ← Back
            </button>
          )}
          {onExitPreview && (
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
              onClick={() => setSectionIdx((i) => i + 1)}
              className="rounded-xl bg-[#132337] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
            >
              Next Section →
            </button>
          ) : (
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
  );
}
