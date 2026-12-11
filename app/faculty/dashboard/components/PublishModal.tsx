"use client";

import Image from "next/image";
import { useMemo } from "react";
import {
  formatDurationLong,
  formatDurationShort,
  getTestDurationSeconds,
  type AdmissionTest,
  type TestQuestion,
} from "@/lib/admission-test";

export type PublishModalMode =
  | "confirm-publish"
  | "confirm-unpublish"
  | "review-changes";

interface QuestionDiffItem {
  id: string;
  status: "added" | "removed" | "modified";
  before?: TestQuestion;
  after?: TestQuestion;
}

interface SettingDiffItem {
  label: string;
  before: string;
  after: string;
}

export function normalizeTestForCompare(test: AdmissionTest): string {
  const { updatedAt: _omit, ...rest } = test;
  void _omit;
  return JSON.stringify(rest);
}

function summarizeQuestion(q: TestQuestion): string[] {
  const details: string[] = [];
  details.push(`Type: ${q.type.replace("_", " ")}`);
  if (q.type !== "section_break") {
    details.push(`Points: ${q.points}`);
  }
  if (q.options.length > 0) {
    details.push(
      `Options (${q.options.length}): ${q.options.map((o) => o.text).join(" | ")}`
    );
  }
  if (q.image) {
    details.push(`Image attached${q.image.caption ? ` (${q.image.caption})` : ""}`);
  }
  if (q.links.length > 0) {
    details.push(`Links: ${q.links.map((l) => l.label).join(", ")}`);
  }
  return details;
}

export function PublishModal({
  mode,
  publishedTest,
  draftTest,
  busy,
  error,
  onClose,
  onConfirmPublish,
  onConfirmUnpublish,
}: {
  mode: PublishModalMode;
  publishedTest: AdmissionTest | null;
  draftTest: AdmissionTest;
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirmPublish: () => void;
  onConfirmUnpublish: () => void;
}) {
  const { settingDiffs, questionDiffs } = useMemo(() => {
    const sDiffs: SettingDiffItem[] = [];
    const qDiffs: QuestionDiffItem[] = [];

    if (!publishedTest) {
      return { settingDiffs: sDiffs, questionDiffs: qDiffs };
    }

    if (publishedTest.title !== draftTest.title) {
      sDiffs.push({
        label: "Test Title",
        before: publishedTest.title,
        after: draftTest.title,
      });
    }
    if (publishedTest.subject !== draftTest.subject) {
      sDiffs.push({
        label: "Subject / Track",
        before: publishedTest.subject,
        after: draftTest.subject,
      });
    }
    if (publishedTest.description !== draftTest.description) {
      sDiffs.push({
        label: "Instructions",
        before: publishedTest.description || "(empty)",
        after: draftTest.description || "(empty)",
      });
    }
    const pubSecs = getTestDurationSeconds(publishedTest);
    const draftSecs = getTestDurationSeconds(draftTest);
    if (pubSecs !== draftSecs) {
      sDiffs.push({
        label: "Exam Timer",
        before: pubSecs > 0 ? formatDurationShort(pubSecs) : "Untimed",
        after: draftSecs > 0 ? formatDurationShort(draftSecs) : "Untimed",
      });
    }
    if (publishedTest.passingPercentage !== draftTest.passingPercentage) {
      sDiffs.push({
        label: "Passing Cut-off",
        before: `${publishedTest.passingPercentage}%`,
        after: `${draftTest.passingPercentage}%`,
      });
    }
    if (publishedTest.shuffleQuestions !== draftTest.shuffleQuestions) {
      sDiffs.push({
        label: "Shuffle Questions",
        before: publishedTest.shuffleQuestions ? "Enabled" : "Disabled",
        after: draftTest.shuffleQuestions ? "Enabled" : "Disabled",
      });
    }
    if (publishedTest.showScoreImmediately !== draftTest.showScoreImmediately) {
      sDiffs.push({
        label: "Show Score Immediately",
        before: publishedTest.showScoreImmediately ? "Enabled" : "Disabled",
        after: draftTest.showScoreImmediately ? "Enabled" : "Disabled",
      });
    }

    const beforeMap = new Map(publishedTest.questions.map((q) => [q.id, q]));
    const afterMap = new Map(draftTest.questions.map((q) => [q.id, q]));

    for (const q of draftTest.questions) {
      const prev = beforeMap.get(q.id);
      if (!prev) {
        qDiffs.push({ id: q.id, status: "added", after: q });
      } else if (JSON.stringify(prev) !== JSON.stringify(q)) {
        qDiffs.push({
          id: q.id,
          status: "modified",
          before: prev,
          after: q,
        });
      }
    }

    for (const q of publishedTest.questions) {
      if (!afterMap.has(q.id)) {
        qDiffs.push({ id: q.id, status: "removed", before: q });
      }
    }

    return { settingDiffs: sDiffs, questionDiffs: qDiffs };
  }, [publishedTest, draftTest]);

  const totalQuestions = draftTest.questions.filter(
    (q) => q.type !== "section_break"
  ).length;
  const totalPoints = draftTest.questions.reduce(
    (sum, q) => sum + (q.type === "section_break" ? 0 : q.points),
    0
  );

  // Small Confirm Publish / Unpublish Modal
  if (mode === "confirm-publish" || mode === "confirm-unpublish") {
    const isPublish = mode === "confirm-publish";
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/70 backdrop-blur-xs px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-[#132337]/15">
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
                JDJS University • Admissions
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#132337]">
                {isPublish
                  ? "Confirm Publish Test"
                  : "Confirm Unpublish Test"}
              </h2>
            </div>
          </div>

          <div className="mt-4 space-y-2 text-xs sm:text-sm text-[#132337]/80 leading-relaxed">
            {isPublish ? (
              <>
                <p>
                  Are you sure you want to publish{" "}
                  <strong className="text-[#132337]">{draftTest.title}</strong>?
                </p>
                <div className="rounded-xl bg-[#f4f6f9] p-3 text-xs space-y-1 border border-[#132337]/10">
                  <p>
                    • Questions: <strong>{totalQuestions}</strong>
                  </p>
                  <p>
                    • Total Points: <strong>{totalPoints}</strong>
                  </p>
                  <p>
                    • Timer:{" "}
                    <strong>
                      {getTestDurationSeconds(draftTest) > 0
                        ? formatDurationLong(getTestDurationSeconds(draftTest))
                        : "Untimed"}
                    </strong>
                  </p>
                </div>
              </>
            ) : (
              <p>
                Are you sure you want to unpublish{" "}
                <strong className="text-[#132337]">{draftTest.title}</strong>? It
                will be moved back to <strong>Draft</strong> status.
              </p>
            )}
          </div>

          {error && <p role="alert" className="mt-4 text-sm text-red-800">{error}</p>}
          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={isPublish ? onConfirmPublish : onConfirmUnpublish}
              disabled={busy}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                isPublish
                  ? "bg-[#132337] hover:bg-[#0c1826] text-white"
                  : "bg-amber-600 hover:bg-amber-700 text-white"
              }`}
            >
              {busy ? "Saving…" : isPublish ? "Confirm Publish" : "Unpublish"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Big Side-by-Side Changes Review Modal
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1826]/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-[#132337]/15 overflow-hidden">
        {/* Modal Header with JDJS Icon */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#132337]/10 bg-[#f4f6f9]">
          <div className="flex items-center gap-3">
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
                JDJS University • Published Form Diff
              </p>
              <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#132337]">
                Review Changes Before Publishing
              </h2>
            </div>
          </div>

          <span className="rounded-lg bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            {settingDiffs.length + questionDiffs.length || 1} change(s) detected
          </span>
        </div>

        {/* Fixed Column Headers (outside scroll container so nothing layers behind) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 px-6 py-3 bg-white border-b border-[#132337]/10 shrink-0">
          <div className="rounded-lg bg-[#f4f6f9] px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#132337]/70">
            Currently Published
          </div>
          <div className="rounded-lg bg-[#d4a037]/15 px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#9c6e12]">
            New Changes (To Be Published)
          </div>
        </div>

        {/* Scrollable Side-by-Side Diff Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* Metadata / Settings Diff */}
          {settingDiffs.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#132337]/60">
                Form Settings &amp; Header Changes
              </p>
              {settingDiffs.map((item) => (
                <div
                  key={item.label}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  <div className="rounded-xl border border-red-200 bg-red-50/40 p-3 text-xs">
                    <p className="font-bold text-[#132337]/65 mb-1">
                      {item.label}
                    </p>
                    <p className="text-[#132337] whitespace-pre-wrap">
                      {item.before}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs">
                    <p className="font-bold text-emerald-800 mb-1">
                      {item.label}
                    </p>
                    <p className="text-[#132337] whitespace-pre-wrap">
                      {item.after}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Question-by-Question Side-by-Side Diff */}
          {questionDiffs.length > 0 ? (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#132337]/60">
                Question &amp; Section Changes
              </p>
              {questionDiffs.map((diff) => (
                <div
                  key={diff.id}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  {/* Left: Published */}
                  <div
                    className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                      diff.before
                        ? "border-red-200 bg-red-50/30"
                        : "border-dashed border-[#132337]/15 bg-[#f4f6f9]/50 flex items-center justify-center text-[#132337]/45 italic"
                    }`}
                  >
                    {diff.before ? (
                      <>
                        <span className="inline-block rounded bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase text-red-700">
                          {diff.status === "removed" ? "Removed" : "Previous"}
                        </span>
                        <p className="font-semibold text-sm text-[#132337]">
                          {diff.before.title}
                        </p>
                        {diff.before.description && (
                          <p className="text-[#132337]/70">
                            {diff.before.description}
                          </p>
                        )}
                        <ul className="space-y-0.5 text-[11px] text-[#132337]/70 pt-1">
                          {summarizeQuestion(diff.before).map((line, i) => (
                            <li key={i}>• {line}</li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <span>Not in published version</span>
                    )}
                  </div>

                  {/* Right: Draft / New */}
                  <div
                    className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                      diff.after
                        ? "border-emerald-200 bg-emerald-50/40"
                        : "border-dashed border-[#132337]/15 bg-[#f4f6f9]/50 flex items-center justify-center text-[#132337]/45 italic"
                    }`}
                  >
                    {diff.after ? (
                      <>
                        <span className="inline-block rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                          {diff.status === "added" ? "Added" : "Updated"}
                        </span>
                        <p className="font-semibold text-sm text-[#132337]">
                          {diff.after.title}
                        </p>
                        {diff.after.description && (
                          <p className="text-[#132337]/70">
                            {diff.after.description}
                          </p>
                        )}
                        <ul className="space-y-0.5 text-[11px] text-[#132337]/70 pt-1">
                          {summarizeQuestion(diff.after).map((line, i) => (
                            <li key={i}>• {line}</li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <span>Deleted in draft</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            settingDiffs.length === 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#132337]/15 bg-[#f4f6f9] p-4 text-xs">
                  <p className="font-semibold text-[#132337]">
                    Previous question order
                  </p>
                  <p className="text-[#132337]/65 mt-1">
                    {publishedTest?.questions.length ?? 0} item(s)
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
                  <p className="font-semibold text-emerald-800">
                    Updated question order
                  </p>
                  <p className="text-[#132337]/75 mt-1">
                    {draftTest.questions.length} item(s) reordered
                  </p>
                </div>
              </div>
            )
          )}
        </div>

        {error && <p role="alert" className="px-6 py-2 text-sm text-red-800">{error}</p>}
        {/* Lower-Right Action Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#132337]/10 bg-[#f4f6f9]">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border border-[#132337]/20 bg-white px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onConfirmPublish}
            disabled={busy}
            className="rounded-lg bg-[#132337] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer shadow-sm"
          >
            {busy ? "Saving…" : "Publish Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
