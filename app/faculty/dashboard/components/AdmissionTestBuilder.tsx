"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ADMISSION_RESPONSES_STORAGE_KEY,
  ADMISSION_TESTS_STORAGE_KEY,
  createId,
  DEFAULT_ADMISSION_RESPONSES,
  DEFAULT_ADMISSION_TESTS,
  type AdmissionTest,
  type AdmissionTestResponse,
  type ExamDisqualification,
  type QuestionType,
  type TestQuestion,
} from "@/lib/admission-test";
import { MarkdownMath, MarkdownMathEditor } from "./MarkdownMath";
import {
  normalizeTestForCompare,
  PublishModal,
  type PublishModalMode,
} from "./PublishModal";
import { QuestionCard } from "./QuestionCard";
import { TestPreviewRunner } from "./TestPreviewRunner";

const ADMISSION_PUBLISHED_STORAGE_KEY = "jdjs_admission_tests_published";

function buildDefaultSnapshots(): Record<string, AdmissionTest> {
  const map: Record<string, AdmissionTest> = {};
  for (const t of DEFAULT_ADMISSION_TESTS) {
    if (t.status === "published") {
      map[t.id] = JSON.parse(JSON.stringify(t)) as AdmissionTest;
    }
  }
  return map;
}

type BuilderTab = "questions" | "responses" | "settings" | "preview";

function createBlankQuestion(type: QuestionType = "multiple_choice"): TestQuestion {
  const isSection = type === "section_break";
  const hasOptions =
    type === "multiple_choice" ||
    type === "checkboxes" ||
    type === "dropdown";

  const options =
    type === "true_false"
      ? [
          { id: createId("opt"), text: "True" },
          { id: createId("opt"), text: "False" },
        ]
      : hasOptions
      ? [
          { id: createId("opt"), text: "Option 1" },
          { id: createId("opt"), text: "Option 2" },
        ]
      : [];

  return {
    id: createId("q"),
    type,
    title: isSection ? "New Section" : "Untitled Question",
    description: "",
    required: !isSection,
    points: isSection ? 0 : 1,
    options,
    correctOptionIds: type === "true_false" ? [options[0].id] : [],
    links: [],
    scaleMin: type === "linear_scale" ? 1 : undefined,
    scaleMax: type === "linear_scale" ? 5 : undefined,
  };
}

export function AdmissionTestBuilder() {
  const [tests, setTests] = useState<AdmissionTest[]>(DEFAULT_ADMISSION_TESTS);
  const [activeTestId, setActiveTestId] = useState<string>(
    DEFAULT_ADMISSION_TESTS[0].id
  );
  const [responses, setResponses] = useState<AdmissionTestResponse[]>(
    DEFAULT_ADMISSION_RESPONSES
  );
  const [disqualifications, setDisqualifications] = useState<
    ExamDisqualification[]
  >([]);
  const [subTab, setSubTab] = useState<BuilderTab>("questions");
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [selectedResponseId, setSelectedResponseId] = useState<string | null>(
    null
  );
  const [saveNotice, setSaveNotice] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [editingHeaderDesc, setEditingHeaderDesc] = useState(false);
  const [showTimerEditor, setShowTimerEditor] = useState(false);
  const [publishedSnapshots, setPublishedSnapshots] = useState<
    Record<string, AdmissionTest>
  >(buildDefaultSnapshots);
  const [publishModalMode, setPublishModalMode] =
    useState<PublishModalMode | null>(null);
  const skipNextDbSaveRef = useRef(true);

  // Hydrate from database (/api/admission-tests & /api/admission-test-responses), with localStorage fallback
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [testsRes, respsRes, dqsRes] = await Promise.all([
          fetch("/api/admission-tests", { cache: "no-store" }),
          fetch("/api/admission-test-responses", { cache: "no-store" }),
          fetch("/api/exam-disqualifications", { cache: "no-store" }),
        ]);

        if (!cancelled && testsRes.ok) {
          const data = (await testsRes.json()) as { tests?: AdmissionTest[] };
          if (Array.isArray(data.tests) && data.tests.length > 0) {
            skipNextDbSaveRef.current = true;
            setTests(data.tests);
            setActiveTestId(data.tests[0].id);
            setActiveQuestionId(null);
            const snaps: Record<string, AdmissionTest> = {};
            for (const t of data.tests) {
              if (t.status === "published") {
                snaps[t.id] = JSON.parse(JSON.stringify(t)) as AdmissionTest;
              }
            }
            setPublishedSnapshots(snaps);
          } else {
            // Fresh DB: check localStorage or seed default template to DB
            const rawTests = localStorage.getItem(ADMISSION_TESTS_STORAGE_KEY);
            const seedList = rawTests
              ? (JSON.parse(rawTests) as AdmissionTest[])
              : DEFAULT_ADMISSION_TESTS;
            if (Array.isArray(seedList) && seedList.length > 0) {
              setTests(seedList);
              setActiveTestId(seedList[0].id);
              void fetch("/api/admission-tests", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tests: seedList }),
              });
            }
          }
        }

        if (!cancelled && respsRes.ok) {
          const respData = (await respsRes.json()) as {
            responses?: AdmissionTestResponse[];
          };
          if (Array.isArray(respData.responses)) {
            setResponses(respData.responses);
          }
        }

        if (!cancelled && dqsRes.ok) {
          const dqData = (await dqsRes.json()) as {
            disqualifications?: ExamDisqualification[];
          };
          if (Array.isArray(dqData.disqualifications)) {
            setDisqualifications(dqData.disqualifications);
          }
        }
      } catch {
        // Fallback to localStorage if offline
        try {
          const rawTests = localStorage.getItem(ADMISSION_TESTS_STORAGE_KEY);
          if (rawTests) {
            const parsed = JSON.parse(rawTests) as AdmissionTest[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setTests(parsed);
              setActiveTestId(parsed[0].id);
            }
          }
          const rawResps = localStorage.getItem(ADMISSION_RESPONSES_STORAGE_KEY);
          if (rawResps) {
            const parsedResps = JSON.parse(rawResps) as AdmissionTestResponse[];
            if (Array.isArray(parsedResps)) setResponses(parsedResps);
          }
        } catch {
          // ignore
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Google Colab-style click-outside to collapse active question into preview mode
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest('[data-question-card="true"]') ||
        target.closest('[data-builder-toolbar="true"]')
      ) {
        return;
      }
      setActiveQuestionId(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  // Auto-persist to localStorage & debounced sync to database after hydration
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(ADMISSION_TESTS_STORAGE_KEY, JSON.stringify(tests));
    } catch {
      // Ignore quota errors
    }
    if (skipNextDbSaveRef.current) {
      skipNextDbSaveRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void fetch("/api/admission-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tests }),
      }).then((res) => {
        if (res.ok) {
          setSaveNotice("Changes saved to database.");
          setTimeout(() => setSaveNotice(""), 2000);
        }
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [tests, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        ADMISSION_RESPONSES_STORAGE_KEY,
        JSON.stringify(responses)
      );
      localStorage.setItem(
        ADMISSION_PUBLISHED_STORAGE_KEY,
        JSON.stringify(publishedSnapshots)
      );
    } catch {
      // Ignore quota errors
    }
  }, [responses, publishedSnapshots, hydrated]);

  const activeTest = useMemo(
    () => tests.find((t) => t.id === activeTestId) ?? tests[0],
    [tests, activeTestId]
  );

  const publishedSnapshot = publishedSnapshots[activeTest.id] ?? null;

  const hasUnpublishedChanges = useMemo(() => {
    if (activeTest.status !== "published" || !publishedSnapshot) return false;
    return (
      normalizeTestForCompare(publishedSnapshot) !==
      normalizeTestForCompare(activeTest)
    );
  }, [activeTest, publishedSnapshot]);

  const handleUnpublishButtonClick = () => {
    setPublishModalMode("confirm-unpublish");
  };

  const handlePublishButtonClick = () => {
    setPublishModalMode("confirm-publish");
  };

  const handleSaveAndPublishClick = () => {
    if (activeTest.status !== "published") {
      setPublishModalMode("confirm-publish");
    } else if (hasUnpublishedChanges) {
      setPublishModalMode("review-changes");
    }
  };

  const handleConfirmPublish = () => {
    const publishedVersion: AdmissionTest = {
      ...activeTest,
      status: "published",
      updatedAt: new Date().toISOString(),
    };
    setTests((prev) =>
      prev.map((t) => (t.id === activeTest.id ? publishedVersion : t))
    );
    setPublishedSnapshots((prev) => ({
      ...prev,
      [activeTest.id]: JSON.parse(
        JSON.stringify(publishedVersion)
      ) as AdmissionTest,
    }));
    setPublishModalMode(null);
    setSaveNotice("Admission test published to database.");
    setTimeout(() => setSaveNotice(""), 2500);
    void fetch("/api/admission-tests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: publishedVersion }),
    });
  };

  const handleConfirmUnpublish = () => {
    const draftVersion: AdmissionTest = {
      ...activeTest,
      status: "draft",
      updatedAt: new Date().toISOString(),
    };
    setTests((prev) =>
      prev.map((t) => (t.id === activeTest.id ? draftVersion : t))
    );
    setPublishedSnapshots((prev) => {
      const next = { ...prev };
      delete next[activeTest.id];
      return next;
    });
    setPublishModalMode(null);
    setSaveNotice("Admission test unpublished (moved to Draft).");
    setTimeout(() => setSaveNotice(""), 2500);
    void fetch("/api/admission-tests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: draftVersion }),
    });
  };

  const testResponses = useMemo(
    () => responses.filter((r) => r.testId === activeTest.id),
    [responses, activeTest.id]
  );

  const testDisqualifications = useMemo(
    () => disqualifications.filter((d) => d.testId === activeTest.id),
    [disqualifications, activeTest.id]
  );

  const totalQuestions = useMemo(
    () =>
      activeTest.questions.filter((q) => q.type !== "section_break").length,
    [activeTest.questions]
  );

  const totalPoints = useMemo(
    () =>
      activeTest.questions.reduce(
        (sum, q) => sum + (q.type === "section_break" ? 0 : q.points),
        0
      ),
    [activeTest.questions]
  );

  const updateActiveTest = (updater: (prev: AdmissionTest) => AdmissionTest) => {
    setTests((prev) =>
      prev.map((t) =>
        t.id === activeTest.id
          ? { ...updater(t), updatedAt: new Date().toISOString() }
          : t
      )
    );
  };

  const handleCreateNewTest = () => {
    const newQ = createBlankQuestion("multiple_choice");
    const newTest: AdmissionTest = {
      id: createId("test"),
      title: `New Admission Test (${tests.length + 1})`,
      description:
        "Add instructions here. Supports **Markdown** and LaTeX math like $a^2 + b^2 = c^2$.",
      subject: "General Admissions",
      status: "draft",
      timeLimitMinutes: 30,
      passingPercentage: 70,
      shuffleQuestions: false,
      showScoreImmediately: true,
      updatedAt: new Date().toISOString(),
      questions: [newQ],
    };
    setTests((prev) => [...prev, newTest]);
    setActiveTestId(newTest.id);
    setActiveQuestionId(newQ.id);
    setSubTab("questions");
    void fetch("/api/admission-tests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: newTest }),
    });
  };

  const handleDuplicateTest = () => {
    const copy: AdmissionTest = {
      ...activeTest,
      id: createId("test"),
      title: `${activeTest.title} (Copy)`,
      status: "draft",
      updatedAt: new Date().toISOString(),
      questions: activeTest.questions.map((q) => ({
        ...q,
        id: createId("q"),
      })),
    };
    setTests((prev) => [...prev, copy]);
    setActiveTestId(copy.id);
    setSubTab("questions");
    void fetch("/api/admission-tests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ test: copy }),
    });
  };

  const handleDeleteTest = () => {
    if (tests.length <= 1) return;
    const deletedId = activeTest.id;
    const remaining = tests.filter((t) => t.id !== deletedId);
    setTests(remaining);
    setActiveTestId(remaining[0].id);
    setActiveQuestionId(remaining[0].questions[0]?.id ?? null);
    void fetch(`/api/admission-tests?id=${encodeURIComponent(deletedId)}`, {
      method: "DELETE",
    });
  };

  const addQuestion = (type: QuestionType = "multiple_choice") => {
    const newQ = createBlankQuestion(type);
    updateActiveTest((t) => ({
      ...t,
      questions: [...t.questions, newQ],
    }));
    setActiveQuestionId(newQ.id);
    requestAnimationFrame(() => {
      const el = document.getElementById(`question-card-${newQ.id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const updateQuestion = (updated: TestQuestion) => {
    updateActiveTest((t) => ({
      ...t,
      questions: t.questions.map((q) => (q.id === updated.id ? updated : q)),
    }));
  };

  const duplicateQuestion = (q: TestQuestion) => {
    const copy: TestQuestion = {
      ...q,
      id: createId("q"),
      options: q.options.map((o) => ({ ...o, id: createId("opt") })),
      links: q.links.map((l) => ({ ...l, id: createId("lnk") })),
    };
    // Remap correctOptionIds if options were cloned
    if (q.options.length > 0 && q.correctOptionIds.length > 0) {
      copy.correctOptionIds = q.correctOptionIds
        .map((oldId) => {
          const idx = q.options.findIndex((o) => o.id === oldId);
          return idx >= 0 ? copy.options[idx]?.id : null;
        })
        .filter((id): id is string => Boolean(id));
    }
    updateActiveTest((t) => {
      const idx = t.questions.findIndex((item) => item.id === q.id);
      const next = [...t.questions];
      next.splice(idx + 1, 0, copy);
      return { ...t, questions: next };
    });
    setActiveQuestionId(copy.id);
  };

  const deleteQuestion = (qId: string) => {
    updateActiveTest((t) => ({
      ...t,
      questions: t.questions.filter((q) => q.id !== qId),
    }));
    if (activeQuestionId === qId) {
      setActiveQuestionId(null);
    }
  };

  const moveQuestion = (idx: number, direction: "up" | "down") => {
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= activeTest.questions.length) return;
    updateActiveTest((t) => {
      const next = [...t.questions];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item);
      return { ...t, questions: next };
    });
  };



  const computeResponseTotal = useCallback(
    (resp: AdmissionTestResponse) => {
      let manualTotal = 0;
      for (const q of activeTest.questions) {
        if (q.type === "paragraph") {
          manualTotal += resp.answers[q.id]?.manualPoints ?? 0;
        }
      }
      return resp.autoScore + manualTotal;
    },
    [activeTest.questions]
  );

  const updateManualPoints = (
    respId: string,
    qId: string,
    points: number
  ) => {
    let updatedResp: AdmissionTestResponse | null = null;
    setResponses((prev) =>
      prev.map((r) => {
        if (r.id !== respId) return r;
        updatedResp = {
          ...r,
          answers: {
            ...r.answers,
            [qId]: {
              ...(r.answers[qId] ?? {}),
              manualPoints: Math.max(0, points),
            },
          },
        };
        return updatedResp;
      })
    );
    if (updatedResp) {
      void fetch("/api/admission-test-responses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response: updatedResp }),
      });
    }
  };

  const avgPct = useMemo(() => {
    if (testResponses.length === 0) return 0;
    const sum = testResponses.reduce((acc, r) => {
      const total = computeResponseTotal(r);
      const pct =
        r.totalPossiblePoints > 0 ? (total / r.totalPossiblePoints) * 100 : 0;
      return acc + pct;
    }, 0);
    return Math.round(sum / testResponses.length);
  }, [testResponses, computeResponseTotal]);

  const passCount = useMemo(() => {
    return testResponses.filter((r) => {
      const total = computeResponseTotal(r);
      const pct =
        r.totalPossiblePoints > 0 ? (total / r.totalPossiblePoints) * 100 : 0;
      return pct >= activeTest.passingPercentage;
    }).length;
  }, [testResponses, activeTest.passingPercentage, computeResponseTotal]);

  const selectedResponse =
    testResponses.find((r) => r.id === selectedResponseId) ??
    testResponses[0] ??
    null;

  return (
    <div className="space-y-6">
      {publishModalMode && (
        <PublishModal
          mode={publishModalMode}
          publishedTest={publishedSnapshot}
          draftTest={activeTest}
          onClose={() => setPublishModalMode(null)}
          onConfirmPublish={handleConfirmPublish}
          onConfirmUnpublish={handleConfirmUnpublish}
        />
      )}

      {/* Sticky Top Control Bar (stays pinned below main header when scrolling) */}
      <section className="sticky top-16 z-20 rounded-2xl bg-white/95 backdrop-blur-sm px-5 py-4 shadow-md border border-[#132337]/15">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#d4a037] font-bold">
                Admission Test Studio
              </p>
              <h1 className="font-serif text-xl sm:text-2xl font-semibold text-[#132337] leading-tight">
                Admission Test Form Builder
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeTest.id}
              onChange={(e) => {
                const nextId = e.target.value;
                setActiveTestId(nextId);
                const found = tests.find((t) => t.id === nextId);
                setActiveQuestionId(found?.questions[0]?.id ?? null);
                setSelectedResponseId(null);
              }}
              className="rounded-lg border border-[#132337]/20 bg-[#f4f6f9] px-3 py-1.5 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none max-w-[230px]"
            >
              {tests.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status === "published" ? "Published" : "Draft"})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleCreateNewTest}
              className="rounded-lg bg-[#132337] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
            >
              + New Form
            </button>
            <button
              type="button"
              onClick={handleDuplicateTest}
              className="rounded-lg border border-[#132337]/20 px-3 py-1.5 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
            >
              Duplicate
            </button>
            {tests.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteTest}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
              >
                Delete
              </button>
            )}
          </div>
        </div>

        {/* Sub-navigation Tabs & Status */}
        <div className="mt-3 pt-3 border-t border-[#132337]/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#f4f6f9] p-1">
            {(
              [
                { id: "questions", label: `Questions (${totalQuestions})` },
                {
                  id: "responses",
                  label: `Responses (${testResponses.length})`,
                },
                { id: "settings", label: "Settings" },
                { id: "preview", label: "▶ Preview & Take Test" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  subTab === tab.id
                    ? tab.id === "preview"
                      ? "bg-[#d4a037] text-[#0c1826]"
                      : "bg-[#132337] text-white"
                    : "text-[#132337]/75 hover:text-[#132337]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#132337]/70">
              Total Points:{" "}
              <strong className="text-[#132337]">{totalPoints}</strong>
            </span>
            <button
              type="button"
              onClick={
                activeTest.status === "published"
                  ? handleUnpublishButtonClick
                  : handlePublishButtonClick
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeTest.status === "published"
                  ? "border-[#132337]/20 bg-white text-[#132337] hover:bg-[#f4f6f9]"
                  : "border-[#132337] bg-[#132337] text-white hover:bg-[#0c1826]"
              }`}
            >
              <span>
                {activeTest.status === "published" ? "Unpublish" : "Publish"}
              </span>
            </button>
            <button
              type="button"
              disabled={
                activeTest.status === "published" && !hasUnpublishedChanges
              }
              onClick={handleSaveAndPublishClick}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                activeTest.status === "published" && !hasUnpublishedChanges
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-[#d4a037] text-[#0c1826] hover:bg-[#c3902c] cursor-pointer"
              }`}
            >
              Save &amp; Publish
            </button>
          </div>
        </div>

        {saveNotice && (
          <p className="mt-2 text-xs font-semibold text-emerald-700">
            {saveNotice}
          </p>
        )}
      </section>

      {/* TAB 1: QUESTIONS BUILDER */}
      {subTab === "questions" && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_220px] gap-6 items-start">
          <div className="space-y-4 max-w-4xl">
            {/* Google Forms Style Form Header Card */}
            <div className="rounded-2xl bg-white border-t-8 border-t-[#d4a037] border border-[#132337]/10 p-6 shadow-sm space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#132337]/60">
                    Test Title
                  </label>
                  <input
                    type="text"
                    value={activeTest.title}
                    onChange={(e) =>
                      updateActiveTest((t) => ({ ...t, title: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#132337]/15 px-3 py-2 font-serif text-xl font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#132337]/60">
                    Subject / Track
                  </label>
                  <input
                    type="text"
                    value={activeTest.subject}
                    onChange={(e) =>
                      updateActiveTest((t) => ({
                        ...t,
                        subject: e.target.value,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#132337]/15 px-3 py-2.5 text-sm font-medium text-[#132337] focus:border-[#d4a037] focus:outline-none"
                  />
                </div>
              </div>

              {editingHeaderDesc ? (
                <div className="space-y-2">
                  <MarkdownMathEditor
                    label="Form Description & Instructions"
                    value={activeTest.description}
                    onChange={(description) =>
                      updateActiveTest((t) => ({ ...t, description }))
                    }
                    rows={2}
                    placeholder="Instructions for applicants (Markdown & $LaTeX$ supported)..."
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setEditingHeaderDesc(false)}
                      className="rounded-lg bg-[#132337] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
                    >
                      Done Editing Description
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => setEditingHeaderDesc(true)}
                  className="group rounded-xl border border-dashed border-[#132337]/15 bg-[#f4f6f9]/60 p-3 cursor-pointer hover:border-[#d4a037] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#132337]/50">
                      Form Instructions (Click to Edit)
                    </span>
                    <span className="text-[11px] font-semibold text-[#b5831d] opacity-0 group-hover:opacity-100 transition-opacity">
                      Edit
                    </span>
                  </div>
                  <MarkdownMath
                    content={
                      activeTest.description ||
                      "*Click to add test instructions...*"
                    }
                    className="text-xs sm:text-sm text-[#132337]/80"
                  />
                </div>
              )}
            </div>

            {/* Question Cards */}
            {activeTest.questions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#132337]/25 bg-white p-10 text-center">
                <p className="font-serif text-lg font-semibold text-[#132337]">
                  No questions yet
                </p>
                <p className="mt-1 text-xs text-[#132337]/65">
                  Use the toolbar on the right to add your first question or
                  section.
                </p>
                <button
                  type="button"
                  onClick={() => addQuestion("multiple_choice")}
                  className="mt-4 rounded-lg bg-[#132337] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
                >
                  + Add First Question
                </button>
              </div>
            ) : (
              activeTest.questions.map((q, idx) => (
                <div key={q.id} id={`question-card-${q.id}`}>
                  <QuestionCard
                    question={q}
                    index={idx}
                    totalCount={activeTest.questions.length}
                    isActive={activeQuestionId === q.id}
                    onSelect={() => setActiveQuestionId(q.id)}
                    onDone={() => setActiveQuestionId(null)}
                    onChange={updateQuestion}
                    onDuplicate={() => duplicateQuestion(q)}
                    onDelete={() => deleteQuestion(q.id)}
                    onMove={(dir) => moveQuestion(idx, dir)}
                  />
                </div>
              ))
            )}
          </div>

          {/* Sticky Google Forms-Style Floating Action Palette + Timer Control */}
          <aside
            data-builder-toolbar="true"
            className="xl:sticky xl:top-52 space-y-3"
          >
            <div className="rounded-2xl bg-white border border-[#132337]/10 p-4 shadow-sm space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037] px-1">
                Add Form Item
              </p>
              {(
                [
                  {
                    type: "multiple_choice",
                    label: "+ Multiple Choice",
                  },
                  {
                    type: "checkboxes",
                    label: "+ Checkboxes",
                  },
                  {
                    type: "dropdown",
                    label: "+ Dropdown",
                  },
                  {
                    type: "short_answer",
                    label: "+ Short Answer",
                  },
                  {
                    type: "paragraph",
                    label: "+ Essay / Paragraph",
                  },
                  {
                    type: "true_false",
                    label: "+ True / False",
                  },
                  {
                    type: "linear_scale",
                    label: "+ Linear Scale",
                  },
                  {
                    type: "section_break",
                    label: "+ Add Section",
                  },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.type}
                  type="button"
                  onClick={() => addQuestion(btn.type)}
                  className={`w-full text-left rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    btn.type === "section_break"
                      ? "bg-[#132337] text-[#d4a037] hover:bg-[#0c1826] mt-2"
                      : "bg-[#f4f6f9] text-[#132337] hover:bg-[#d4a037]/20"
                  }`}
                >
                  {btn.label}
                </button>
              ))}

              <div className="pt-3 mt-3 border-t border-[#132337]/10">
                <button
                  type="button"
                  onClick={() => setSubTab("preview")}
                  className="w-full rounded-xl bg-[#d4a037] px-3 py-2.5 text-xs font-bold text-[#0c1826] hover:bg-[#c3902c] cursor-pointer"
                >
                  ▶ Preview Live Form
                </button>
              </div>
            </div>

            {/* Add / Specify Exam Timer Card */}
            <div className="rounded-2xl bg-white border border-[#132337]/10 p-4 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#132337]/65">
                  Exam Timer
                </p>
                {activeTest.timeLimitMinutes > 0 && (
                  <span className="rounded-full bg-[#132337] px-2 py-0.5 text-[10px] font-bold text-[#d4a037]">
                    {activeTest.timeLimitMinutes} min
                  </span>
                )}
              </div>

              {!showTimerEditor ? (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTest.timeLimitMinutes === 0) {
                      updateActiveTest((t) => ({
                        ...t,
                        timeLimitMinutes: 30,
                      }));
                    }
                    setShowTimerEditor(true);
                  }}
                  className="w-full rounded-xl border border-[#132337]/20 bg-[#f4f6f9] px-3 py-2.5 text-xs font-semibold text-[#132337] hover:border-[#d4a037] hover:bg-[#d4a037]/15 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>⏱</span>
                  <span>
                    {activeTest.timeLimitMinutes > 0
                      ? `Edit Timer (${activeTest.timeLimitMinutes}m)`
                      : "+ Add Timer"}
                  </span>
                </button>
              ) : (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-3 gap-1.5">
                    {[15, 30, 45, 60, 90, 120].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          updateActiveTest((t) => ({
                            ...t,
                            timeLimitMinutes: mins,
                          }))
                        }
                        className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                          activeTest.timeLimitMinutes === mins
                            ? "bg-[#132337] text-[#d4a037]"
                            : "bg-[#f4f6f9] text-[#132337] hover:bg-[#d4a037]/20"
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#132337]/60">
                      Custom Minutes
                    </label>
                    <div className="mt-1 flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={300}
                        value={activeTest.timeLimitMinutes}
                        onChange={(e) =>
                          updateActiveTest((t) => ({
                            ...t,
                            timeLimitMinutes: Math.min(
                              300,
                              Math.max(0, Number(e.target.value) || 0)
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-[#132337]/20 px-2.5 py-1.5 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none"
                      />
                      <span className="text-xs font-medium text-[#132337]/60">
                        min
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        updateActiveTest((t) => ({
                          ...t,
                          timeLimitMinutes: 0,
                        }));
                        setShowTimerEditor(false);
                      }}
                      className="rounded-lg border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTimerEditor(false)}
                      className="rounded-lg bg-[#132337] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: RESPONSES & GRADING */}
      {subTab === "responses" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white p-5 border border-[#132337]/10 shadow-xs">
              <p className="text-xs uppercase tracking-wider text-[#132337]/60 font-semibold">
                Total Submissions
              </p>
              <p className="mt-1 font-serif text-3xl font-bold text-[#132337]">
                {testResponses.length}
              </p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-[#132337]/10 shadow-xs">
              <p className="text-xs uppercase tracking-wider text-[#132337]/60 font-semibold">
                Average Score
              </p>
              <p className="mt-1 font-serif text-3xl font-bold text-[#132337]">
                {avgPct}%
              </p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-[#132337]/10 shadow-xs">
              <p className="text-xs uppercase tracking-wider text-[#132337]/60 font-semibold">
                Passing ({activeTest.passingPercentage}%+)
              </p>
              <p className="mt-1 font-serif text-3xl font-bold text-emerald-700">
                {passCount} / {testResponses.length}
              </p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-red-200 shadow-xs">
              <p className="text-xs uppercase tracking-wider text-red-600/80 font-semibold">
                Disqualified
              </p>
              <p className="mt-1 font-serif text-3xl font-bold text-red-700">
                {testDisqualifications.length}
              </p>
            </div>
          </div>

          {testDisqualifications.length > 0 && (
            <div className="rounded-2xl bg-white border border-red-200 p-5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                Disqualified Examinees ({testDisqualifications.length})
              </p>
              <div className="divide-y divide-red-100">
                {testDisqualifications.map((d) => (
                  <div
                    key={d.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#132337]">
                        {d.applicantName}{" "}
                        <span className="font-normal text-[#132337]/60">
                          ({d.applicantEmail})
                        </span>
                      </p>
                      <p className="text-red-700 mt-0.5">{d.reason}</p>
                    </div>
                    <div className="text-left sm:text-right text-[11px] text-[#132337]/60">
                      <p>Warnings: {d.warningsCount}</p>
                      <p>{new Date(d.disqualifiedAt).toLocaleString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {testResponses.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center border border-[#132337]/10">
              <p className="font-serif text-lg font-semibold text-[#132337]">
                No responses submitted for this test yet
              </p>
              <p className="mt-1 text-xs text-[#132337]/65">
                Open &ldquo;Preview &amp; Take Test&rdquo; and submit a test to
                see live grading and response analytics here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Submissions List */}
              <div className="rounded-2xl bg-white border border-[#132337]/10 p-4 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#132337]/60 px-2 pb-1">
                  Examinee Submissions
                </p>
                {testResponses.map((r) => {
                  const total = computeResponseTotal(r);
                  const pct =
                    r.totalPossiblePoints > 0
                      ? Math.round((total / r.totalPossiblePoints) * 100)
                      : 0;
                  const isSelected = selectedResponse?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedResponseId(r.id)}
                      className={`w-full text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        isSelected
                          ? "border-[#d4a037] bg-[#d4a037]/10"
                          : "border-[#132337]/10 hover:bg-[#f4f6f9]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#132337]">
                          {r.applicantName}
                        </span>
                        <span className="text-xs font-bold text-[#132337]">
                          {total}/{r.totalPossiblePoints} ({pct}%)
                        </span>
                      </div>
                      <p className="text-xs text-[#132337]/60 mt-0.5">
                        {r.applicantEmail}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Selected Response Inspector */}
              {selectedResponse && (
                <div className="lg:col-span-2 rounded-2xl bg-white border border-[#132337]/10 p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#132337]/10">
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-[#132337]">
                        {selectedResponse.applicantName}
                      </h3>
                      <p className="text-xs text-[#132337]/65">
                        {selectedResponse.applicantEmail} • Submitted{" "}
                        {new Date(selectedResponse.submittedAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[#132337]/60">
                        Total Score
                      </span>
                      <p className="font-serif text-2xl font-bold text-[#132337]">
                        {computeResponseTotal(selectedResponse)} /{" "}
                        {selectedResponse.totalPossiblePoints}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {activeTest.questions
                      .filter((q) => q.type !== "section_break")
                      .map((q, idx) => {
                        const ans = selectedResponse.answers[q.id];
                        const selectedLabels = (ans?.selectedOptionIds ?? [])
                          .map(
                            (id) =>
                              q.options.find((o) => o.id === id)?.text ?? id
                          )
                          .join(", ");

                        return (
                          <div
                            key={q.id}
                            className="rounded-xl border border-[#132337]/10 bg-[#f4f6f9]/60 p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold uppercase tracking-wider text-[#132337]/55">
                                Item {idx + 1} ({q.points} pts)
                              </span>
                            </div>
                            <MarkdownMath
                              content={q.title}
                              className="text-sm font-medium"
                            />
                            <div className="rounded-lg bg-white p-3 border border-[#132337]/10 text-xs sm:text-sm">
                              <span className="font-semibold text-[#132337]/65">
                                Answer:{" "}
                              </span>
                              {selectedLabels ? (
                                <MarkdownMath
                                  content={selectedLabels}
                                  className="inline-block"
                                />
                              ) : ans?.textAnswer ? (
                                <span>{ans.textAnswer}</span>
                              ) : ans?.scaleValue !== undefined ? (
                                <span>{ans.scaleValue}</span>
                              ) : (
                                <span className="italic text-[#132337]/45">
                                  No response
                                </span>
                              )}
                            </div>

                            {q.type === "paragraph" && (
                              <div className="flex items-center gap-2 pt-1">
                                <label className="text-xs font-semibold text-[#132337]">
                                  Manual Essay Score (max {q.points}):
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={q.points}
                                  value={ans?.manualPoints ?? 0}
                                  onChange={(e) =>
                                    updateManualPoints(
                                      selectedResponse.id,
                                      q.id,
                                      Number(e.target.value) || 0
                                    )
                                  }
                                  className="w-20 rounded-md border border-[#132337]/20 bg-white px-2.5 py-1 text-xs font-semibold"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SETTINGS */}
      {subTab === "settings" && (
        <section className="max-w-2xl rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-[#132337]/10 space-y-5">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
              Exam Configuration
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-[#132337]">
              Admission Test Settings
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#132337]">
                Time Limit (Minutes, 0 = Untimed)
              </label>
              <input
                type="number"
                min={0}
                max={300}
                value={activeTest.timeLimitMinutes}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    timeLimitMinutes: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#d4a037] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#132337]">
                Passing Score Cut-off (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={activeTest.passingPercentage}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    passingPercentage: Math.min(
                      100,
                      Math.max(0, Number(e.target.value) || 0)
                    ),
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#d4a037] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#132337]">
                  Auto-Grade Objective Questions
                </p>
                <p className="text-xs text-[#132337]/65">
                  Automatically score Multiple Choice, Checkboxes, Dropdown,
                  True/False, and Short Answer items upon submission.
                </p>
              </div>
              <input
                type="checkbox"
                checked={activeTest.autoGrade !== false}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    autoGrade: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#132337] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#132337]">
                  Show Score &amp; Explanations Immediately
                </p>
                <p className="text-xs text-[#132337]/65">
                  Display score, pass/fail status, and LaTeX solution
                  explanations right after submission (requires Auto-Grade).
                </p>
              </div>
              <input
                type="checkbox"
                checked={activeTest.showScoreImmediately}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    showScoreImmediately: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#132337] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#132337]">
                  Shuffle Question Order
                </p>
                <p className="text-xs text-[#132337]/65">
                  Randomize question order within each section for each
                  applicant session.
                </p>
              </div>
              <input
                type="checkbox"
                checked={activeTest.shuffleQuestions}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    shuffleQuestions: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#132337] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#132337]">
                  Shuffle Answer Choices
                </p>
                <p className="text-xs text-[#132337]/65">
                  Randomize option order for Multiple Choice, Checkboxes, and
                  Dropdown questions.
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(activeTest.shuffleOptions)}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    shuffleOptions: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#132337] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#132337]">
                  Allow Going Back to Previous Sections
                </p>
                <p className="text-xs text-[#132337]/65">
                  When disabled, applicants cannot return to earlier sections
                  once they advance.
                </p>
              </div>
              <input
                type="checkbox"
                checked={activeTest.allowBackNavigation !== false}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    allowBackNavigation: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#132337] shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[#132337]">
                  Show Progress Bar
                </p>
                <p className="text-xs text-[#132337]/65">
                  Display answered question count and section progress bar while
                  taking the test.
                </p>
              </div>
              <input
                type="checkbox"
                checked={activeTest.showProgressBar !== false}
                onChange={(e) =>
                  updateActiveTest((t) => ({
                    ...t,
                    showProgressBar: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#132337] shrink-0"
              />
            </label>

            <div className="rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-4 space-y-3">
              <div>
                <label className="block text-sm font-semibold text-[#132337]">
                  Post-Submission Status Badge
                </label>
                <p className="text-xs text-[#132337]/65">
                  Short label shown on the submitted screen when immediate
                  scoring is turned off.
                </p>
                <input
                  type="text"
                  value={
                    activeTest.customStatusBadge ?? "Pending Committee Review"
                  }
                  onChange={(e) =>
                    updateActiveTest((t) => ({
                      ...t,
                      customStatusBadge: e.target.value,
                    }))
                  }
                  placeholder="Pending Committee Review"
                  className="mt-1.5 w-full rounded-lg border border-[#132337]/20 bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#d4a037] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#132337]">
                  Post-Submission Message
                </label>
                <p className="text-xs text-[#132337]/65">
                  Message displayed to applicants after they submit the test
                  (supports Markdown &amp; links).
                </p>
                <textarea
                  rows={3}
                  value={
                    activeTest.customConfirmationMessage ??
                    "Your responses have been recorded and will be reviewed by the Admissions Committee."
                  }
                  onChange={(e) =>
                    updateActiveTest((t) => ({
                      ...t,
                      customConfirmationMessage: e.target.value,
                    }))
                  }
                  placeholder="Your responses have been recorded and will be reviewed by the Admissions Committee."
                  className="mt-1.5 w-full rounded-lg border border-[#132337]/20 bg-white p-2.5 text-xs sm:text-sm focus:border-[#d4a037] focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: LIVE INTERACTIVE PREVIEW */}
      {subTab === "preview" && (
        <TestPreviewRunner
          test={activeTest}
          onSubmitResponse={(resp) => {
            setResponses((prev) => [resp, ...prev]);
            void fetch("/api/admission-test-responses", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ response: resp }),
            });
          }}
          onExitPreview={() => setSubTab("questions")}
        />
      )}
    </div>
  );
}
