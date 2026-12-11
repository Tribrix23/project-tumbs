"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ADMISSION_RESPONSES_STORAGE_KEY,
  ADMISSION_TESTS_STORAGE_KEY,
  computeAutoReleaseDateFromMonths,
  computeExamGpa,
  createId,
  DEFAULT_ADMISSION_RESPONSES,
  DEFAULT_ADMISSION_TESTS,
  formatDurationShort,
  getTestDurationSeconds,
  getTotalSectionsDurationSeconds,
  splitDurationSeconds,
  type AdmissionTest,
  type AdmissionTestResponse,
  type ExamDisqualification,
  type ExamResult,
  type QuestionResponseValue,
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
import { MISSED_COURSE_DEADLINE, useDeadlinePassed } from "./useDeadlinePassed";

const ADMISSION_PUBLISHED_STORAGE_KEY = "jdjs_admission_tests_published";

function enforceExamMinimumDuration(t: AdmissionTest): AdmissionTest {
  const minSectionSecs = getTotalSectionsDurationSeconds(t.questions);
  const examSecs = getTestDurationSeconds(t);
  if (examSecs > 0 && minSectionSecs > examSecs) {
    const { minutes, seconds } = splitDurationSeconds(minSectionSecs);
    return { ...t, timeLimitMinutes: minutes, timeLimitSeconds: seconds };
  }
  return t;
}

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

export function AdmissionTestBuilder({ onTestSaved }: {
  onTestSaved?: (test: AdmissionTest | null, id: string) => void;
}) {
  const [tests, setTests] = useState<AdmissionTest[]>([]);
  const [activeTestId, setActiveTestId] = useState<string>("");
  const [responses, setResponses] = useState<AdmissionTestResponse[]>([]);
  const [disqualifications, setDisqualifications] = useState<
    ExamDisqualification[]
  >([]);
  const [applicantProgramsByEmail, setApplicantProgramsByEmail] = useState<
    Record<string, string>
  >({});
  const [releasedResultsByResponseId, setReleasedResultsByResponseId] =
    useState<Record<string, ExamResult>>({});
  const [courseMinGpaByName, setCourseMinGpaByName] = useState<
    Record<string, number>
  >({});
  const [submittingResultId, setSubmittingResultId] = useState<string | null>(
    null
  );
  const [defaultAutoReleaseAt, setDefaultAutoReleaseAt] = useState<
    string | undefined
  >(undefined);
  const [courseSubmissionDeadline, setCourseSubmissionDeadline] = useState<
    string | undefined
  >(undefined);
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
  >({});
  const [publishModalMode, setPublishModalMode] =
    useState<PublishModalMode | null>(null);
  const [savingPublication, setSavingPublication] = useState(false);
  const [publicationError, setPublicationError] = useState("");
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const skipNextDbSaveRef = useRef(true);
  const pendingAutosave = useRef<Promise<void> | null>(null);
  const getFacultySessionContext = () => {
    try {
      const raw = sessionStorage.getItem("jdjs_faculty");
      if (raw) {
        const parsed = JSON.parse(raw) as {
          email?: string;
          fullName?: string;
          role?: string;
          courseFaculty?: boolean;
          courseId?: string;
        };
        const isCourseFaculty =
          parsed.courseFaculty === true || parsed.role === "Course Faculty";
        const facultyEmail = (parsed.email ?? "").trim().toLowerCase();
        const courseId = (parsed.courseId ?? "").trim();
        const fullName = (parsed.fullName ?? "").trim();
        const suffix = isCourseFaculty && facultyEmail ? `_${facultyEmail}` : "";
        return {
          isCourseFaculty,
          facultyEmail,
          courseId,
          fullName,
          testsStorageKey: `${ADMISSION_TESTS_STORAGE_KEY}${suffix}`,
          responsesStorageKey: `${ADMISSION_RESPONSES_STORAGE_KEY}${suffix}`,
          publishedStorageKey: `${ADMISSION_PUBLISHED_STORAGE_KEY}${suffix}`,
        };
      }
    } catch {
      // ignore
    }
    return {
      isCourseFaculty: false,
      facultyEmail: "",
      courseId: "",
      fullName: "",
      testsStorageKey: ADMISSION_TESTS_STORAGE_KEY,
      responsesStorageKey: ADMISSION_RESPONSES_STORAGE_KEY,
      publishedStorageKey: ADMISSION_PUBLISHED_STORAGE_KEY,
    };
  };

  // Hydrate from database (/api/admission-tests & /api/admission-test-responses), with localStorage fallback
  useEffect(() => {
    let cancelled = false;
    const facCtx = getFacultySessionContext();
    (async () => {
      try {
        const testsParams = new URLSearchParams();
        testsParams.set(
          "forCourseFaculty",
          facCtx.isCourseFaculty ? "true" : "false"
        );
        if (facCtx.isCourseFaculty && facCtx.facultyEmail) {
          testsParams.set("createdBy", facCtx.facultyEmail);
        }

        const respsParams = new URLSearchParams();
        respsParams.set(
          "forCourseFaculty",
          facCtx.isCourseFaculty ? "true" : "false"
        );
        if (facCtx.isCourseFaculty && facCtx.facultyEmail) {
          respsParams.set("facultyEmail", facCtx.facultyEmail);
        }

        const appsParams = new URLSearchParams();
        if (facCtx.isCourseFaculty) {
          appsParams.set("forCourseFaculty", "true");
          if (facCtx.courseId) appsParams.set("courseId", facCtx.courseId);
          if (facCtx.facultyEmail)
            appsParams.set("facultyEmail", facCtx.facultyEmail);
        }

        const settingsParams = new URLSearchParams();
        if (facCtx.isCourseFaculty) {
          settingsParams.set("forCourseFaculty", "true");
          if (facCtx.facultyEmail)
            settingsParams.set("facultyEmail", facCtx.facultyEmail);
        }

        const [testsRes, respsRes, dqsRes, appsRes, resultsRes, coursesRes, settingsRes] =
          await Promise.all([
            fetch(`/api/admission-tests?${testsParams.toString()}`, {
              cache: "no-store",
            }),
            fetch(`/api/admission-test-responses?${respsParams.toString()}`, {
              cache: "no-store",
            }),
            fetch("/api/exam-disqualifications", { cache: "no-store" }),
            fetch(
              `/api/faculty/applicants${appsParams.toString() ? `?${appsParams.toString()}` : ""}`,
              { cache: "no-store" }
            ),
            fetch("/api/exam-results", { cache: "no-store" }),
            fetch("/api/courses", { cache: "no-store" }),
            fetch(
              `/api/exam-settings${settingsParams.toString() ? `?${settingsParams.toString()}` : ""}`,
              { cache: "no-store" }
            ),
          ]);

        let defaultAutoReleaseAt: string | undefined;
        if (settingsRes.ok) {
          const settingsData = (await settingsRes.json()) as {
            examMonths?: Array<{
              label?: string;
              year?: number;
              availableDays?: number[];
            }>;
            appDates?: Record<string, string> | null;
          };
          defaultAutoReleaseAt = computeAutoReleaseDateFromMonths(
            settingsData.examMonths
          );
          if (!cancelled) {
            setDefaultAutoReleaseAt(defaultAutoReleaseAt);
            if (
              facCtx.isCourseFaculty &&
              settingsData.appDates?.courseFacultyDeadline
            ) {
              setCourseSubmissionDeadline(
                settingsData.appDates.courseFacultyDeadline
              );
            }
          }
        }

        if (!cancelled && testsRes.ok) {
          const data = (await testsRes.json()) as { tests?: AdmissionTest[] };
          if (Array.isArray(data.tests) && data.tests.length > 0) {
            skipNextDbSaveRef.current = true;
            const normalized = data.tests.map((t) => {
              const enforced = enforceExamMinimumDuration(t);
              if (!enforced.autoReleaseResultsAt && defaultAutoReleaseAt) {
                return {
                  ...enforced,
                  autoReleaseResultsAt: defaultAutoReleaseAt,
                };
              }
              return enforced;
            });
            setTests(normalized);
            setActiveTestId(normalized[0].id);
            setActiveQuestionId(null);
            const snaps: Record<string, AdmissionTest> = {};
            for (const t of data.tests) {
              if (t.status === "published") {
                snaps[t.id] = JSON.parse(JSON.stringify(t)) as AdmissionTest;
              }
            }
            setPublishedSnapshots(snaps);
          } else {
            // Fresh DB for this faculty scope: check scoped localStorage or create starter test
            const rawTests = localStorage.getItem(facCtx.testsStorageKey);
            let seedList: AdmissionTest[] = [];
            if (rawTests) {
              try {
                const parsed = JSON.parse(rawTests) as AdmissionTest[];
                if (Array.isArray(parsed) && parsed.length > 0) {
                  seedList = parsed;
                }
              } catch {
                // ignore
              }
            }
            if (seedList.length === 0) {
              if (facCtx.isCourseFaculty) {
                const courseLabel =
                  facCtx.fullName.replace(/\s*Faculty$/i, "").trim() ||
                  "Course";
                const starterQ = createBlankQuestion("multiple_choice");
                seedList = [
                  {
                    id: createId("test"),
                    title: `${courseLabel} Admission Test`,
                    description:
                      "Add instructions here. Supports **Markdown** and LaTeX math like $a^2 + b^2 = c^2$.",
                    subject: courseLabel,
                    status: "draft",
                    timeLimitMinutes: 30,
                    passingPercentage: 70,
                    shuffleQuestions: false,
                    showScoreImmediately: true,
                    createdBy: facCtx.facultyEmail || undefined,
                    forCourseFaculty: true,
                    courseId: facCtx.courseId || undefined,
                    updatedAt: new Date().toISOString(),
                    questions: [starterQ],
                  },
                ];
              } else {
                seedList = DEFAULT_ADMISSION_TESTS.map((t) => ({
                  ...t,
                  forCourseFaculty: false,
                }));
              }
            }
            if (seedList.length > 0) {
              setTests(seedList);
              setActiveTestId(seedList[0].id);
              void fetch("/api/admission-tests", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  tests: seedList,
                  createdBy: facCtx.facultyEmail || undefined,
                  forCourseFaculty: facCtx.isCourseFaculty,
                  courseId: facCtx.courseId || undefined,
                }),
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

        if (!cancelled && appsRes.ok) {
          const appData = (await appsRes.json()) as {
            applicants?: Array<{ email?: string; program?: string }>;
          };
          const progMap: Record<string, string> = {};
          for (const a of appData.applicants ?? []) {
            if (a.email && a.program) {
              progMap[a.email.toLowerCase()] = a.program;
            }
          }
          setApplicantProgramsByEmail(progMap);
        }

        if (!cancelled && resultsRes.ok) {
          const resData = (await resultsRes.json()) as {
            results?: ExamResult[];
          };
          const map: Record<string, ExamResult> = {};
          for (const item of resData.results ?? []) {
            map[item.responseId] = item;
          }
          setReleasedResultsByResponseId(map);
        }

        if (!cancelled && coursesRes.ok) {
          const cData = (await coursesRes.json()) as {
            courses?: Array<{ name?: string; minimum_gpa?: number }>;
          };
          const minMap: Record<string, number> = {};
          for (const c of cData.courses ?? []) {
            if (c.name && c.minimum_gpa !== undefined && c.minimum_gpa !== null) {
              minMap[c.name.toLowerCase()] = Number(c.minimum_gpa);
            }
          }
          setCourseMinGpaByName(minMap);
        }
      } catch {
        // Fallback to scoped localStorage if offline
        try {
          const rawTests = localStorage.getItem(facCtx.testsStorageKey);
          if (rawTests) {
            const parsed = JSON.parse(rawTests) as AdmissionTest[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setTests(parsed);
              setActiveTestId(parsed[0].id);
            }
          }
          const rawResps = localStorage.getItem(facCtx.responsesStorageKey);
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
    const facCtx = getFacultySessionContext();
    try {
      localStorage.setItem(facCtx.testsStorageKey, JSON.stringify(tests));
    } catch {
      // Ignore quota errors
    }
    if (savingPublication) return;
    if (skipNextDbSaveRef.current) {
      skipNextDbSaveRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      pendingAutosave.current = fetch("/api/admission-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tests,
          createdBy: facCtx.facultyEmail || undefined,
          forCourseFaculty: facCtx.isCourseFaculty,
          courseId: facCtx.courseId || undefined,
        }),
      }).then((res) => {
        if (res.ok) {
          setSaveNotice("Changes saved to database.");
          setTimeout(() => setSaveNotice(""), 2000);
        }
      }).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [tests, hydrated, savingPublication]);

  useEffect(() => {
    if (!hydrated) return;
    const facCtx = getFacultySessionContext();
    try {
      localStorage.setItem(
        facCtx.responsesStorageKey,
        JSON.stringify(responses)
      );
      localStorage.setItem(
        facCtx.publishedStorageKey,
        JSON.stringify(publishedSnapshots)
      );
    } catch {
      // Ignore quota errors
    }
  }, [responses, publishedSnapshots, hydrated]);

  const activeTest = useMemo(
    () =>
      tests.find((t) => t.id === activeTestId) ??
      tests[0] ??
      DEFAULT_ADMISSION_TESTS[0],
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

  const isPastCourseDeadline = useDeadlinePassed(courseSubmissionDeadline);
  const missedDeadline = isPastCourseDeadline && !tests.some((test) => test.status === "published");
  const deadlineMessage = missedDeadline ? MISSED_COURSE_DEADLINE : "The test submission deadline has passed. Contact Admissions Faculty.";

  const handleUnpublishButtonClick = () => {
    setPublicationError("");
    setPublishModalMode("confirm-unpublish");
  };

  const handlePublishButtonClick = () => {
    if (isPastCourseDeadline) {
      setSaveNotice(
        deadlineMessage
      );
      setTimeout(() => setSaveNotice(""), 3500);
      return;
    }
    setPublicationError("");
    setPublishModalMode("confirm-publish");
  };

  const handleSaveAndPublishClick = () => {
    if (isPastCourseDeadline) {
      setSaveNotice(
        deadlineMessage
      );
      setTimeout(() => setSaveNotice(""), 3500);
      return;
    }
    setPublicationError("");
    if (activeTest.status !== "published") {
      setPublishModalMode("confirm-publish");
    } else if (hasUnpublishedChanges) {
      setPublishModalMode("review-changes");
    }
  };

  const savePublication = async (status: AdmissionTest["status"]) => {
    if (savingPublication) return;
    if (status === "published" && isPastCourseDeadline) {
      setPublicationError(deadlineMessage);
      return;
    }
    const facCtx = getFacultySessionContext();
    const next: AdmissionTest = {
      ...activeTest,
      status,
      createdBy: facCtx.facultyEmail || activeTest.createdBy,
      courseId: facCtx.courseId || activeTest.courseId,
      forCourseFaculty: facCtx.isCourseFaculty,
      updatedAt: new Date().toISOString(),
    };
    setPublicationError("");
    setSavingPublication(true);
    try {
      await pendingAutosave.current;
      if (status === "published" && courseSubmissionDeadline && Date.now() >= Date.parse(courseSubmissionDeadline)) {
        setPublicationError(deadlineMessage);
        return;
      }
      const response = await fetch("/api/admission-tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: next }),
      });
      if (!response.ok) throw new Error("Could not save the test’s submission status. Try again.");

      setTests((prev) => prev.map((test) => test.id === next.id ? next : test));
      setPublishedSnapshots((prev) => {
        const snapshots = { ...prev };
        if (status === "published") snapshots[next.id] = next;
        else delete snapshots[next.id];
        return snapshots;
      });
      onTestSaved?.(next, next.id);
      setPublishModalMode(null);
      setSaveNotice(status === "published" ? "Admission test published to database." : "Admission test moved back to Draft.");
      setTimeout(() => setSaveNotice(""), 2500);
    } catch (error) {
      setPublicationError(error instanceof Error ? error.message : "Could not save the test’s submission status.");
    } finally {
      setSavingPublication(false);
    }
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
          ? {
              ...enforceExamMinimumDuration(updater(t)),
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  };

  const handleCreateNewTest = () => {
    const facCtx = getFacultySessionContext();
    const courseLabel = facCtx.isCourseFaculty
      ? facCtx.fullName.replace(/\s*Faculty$/i, "").trim() || "Course"
      : "General Admissions";
    const newQ = createBlankQuestion("multiple_choice");
    const newTest: AdmissionTest = {
      id: createId("test"),
      title: `New Admission Test (${tests.length + 1})`,
      description:
        "Add instructions here. Supports **Markdown** and LaTeX math like $a^2 + b^2 = c^2$.",
      subject: courseLabel,
      status: "draft",
      timeLimitMinutes: 30,
      passingPercentage: 70,
      shuffleQuestions: false,
      showScoreImmediately: true,
      createdBy: facCtx.facultyEmail || undefined,
      forCourseFaculty: facCtx.isCourseFaculty,
      courseId: facCtx.courseId || undefined,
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
      body: JSON.stringify({
        test: newTest,
        createdBy: facCtx.facultyEmail || undefined,
        forCourseFaculty: facCtx.isCourseFaculty,
        courseId: facCtx.courseId || undefined,
      }),
    });
  };

  const handleDuplicateTest = () => {
    const facCtx = getFacultySessionContext();
    const copy: AdmissionTest = {
      ...activeTest,
      id: createId("test"),
      title: `${activeTest.title} (Copy)`,
      status: "draft",
      createdBy: facCtx.facultyEmail || undefined,
      forCourseFaculty: facCtx.isCourseFaculty,
      courseId: facCtx.courseId || undefined,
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
      body: JSON.stringify({
        test: copy,
        createdBy: facCtx.facultyEmail || undefined,
        forCourseFaculty: facCtx.isCourseFaculty,
        courseId: facCtx.courseId || undefined,
      }),
    });
  };

  const handleDeleteTest = async () => {
    if (tests.length <= 1) return;
    const deletedId = activeTest.id;
    try {
      const response = await fetch(`/api/admission-tests?id=${encodeURIComponent(deletedId)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete the test. Try again.");
    } catch {
      setSaveNotice("Could not delete the test. Try again.");
      return;
    }
    const remaining = tests.filter((t) => t.id !== deletedId);
    onTestSaved?.(null, deletedId);
    setTests(remaining);
    setActiveTestId(remaining[0].id);
    setActiveQuestionId(remaining[0].questions[0]?.id ?? null);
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

  const applyExamDuration = (t: AdmissionTest, requestedSeconds: number): AdmissionTest => {
    const minSectionSecs = getTotalSectionsDurationSeconds(t.questions);
    const clamped =
      requestedSeconds <= 0
        ? 0
        : Math.min(300 * 60, Math.max(requestedSeconds, minSectionSecs));
    const { minutes, seconds } = splitDurationSeconds(clamped);
    return {
      ...t,
      timeLimitMinutes: minutes,
      timeLimitSeconds: seconds,
    };
  };

  const updateQuestion = (updated: TestQuestion) => {
    updateActiveTest((t) => {
      const nextQuestions = t.questions.map((q) =>
        q.id === updated.id ? updated : q
      );
      const minSectionSecs = getTotalSectionsDurationSeconds(nextQuestions);
      const currentExamSecs = getTestDurationSeconds(t);
      if (currentExamSecs > 0 && minSectionSecs > currentExamSecs) {
        const { minutes, seconds } = splitDurationSeconds(minSectionSecs);
        return {
          ...t,
          questions: nextQuestions,
          timeLimitMinutes: minutes,
          timeLimitSeconds: seconds,
        };
      }
      return {
        ...t,
        questions: nextQuestions,
      };
    });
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



  const needsManualGrading = useCallback(
    (q: TestQuestion) => {
      if (activeTest.autoGrade === false) return true;
      if (q.type === "paragraph" || q.type === "linear_scale") return true;
      if (q.type === "short_answer") {
        return !(q.correctTextAnswer && q.correctTextAnswer.trim().length > 0);
      }
      if (
        q.type === "multiple_choice" ||
        q.type === "checkboxes" ||
        q.type === "dropdown" ||
        q.type === "true_false"
      ) {
        return q.correctOptionIds.length === 0;
      }
      return false;
    },
    [activeTest.autoGrade]
  );

  const evaluateResponseQuestion = useCallback(
    (
      q: TestQuestion,
      ans?: QuestionResponseValue
    ): {
      status: "correct" | "incorrect" | "manual";
      earned: number;
      expectedLabel?: string;
    } => {
      if (needsManualGrading(q)) {
        return {
          status: "manual",
          earned: ans?.manualPoints ?? 0,
        };
      }
      if (
        q.type === "multiple_choice" ||
        q.type === "dropdown" ||
        q.type === "true_false"
      ) {
        const expectedLabel = q.correctOptionIds
          .map((id) => q.options.find((o) => o.id === id)?.text ?? id)
          .join(", ");
        const selected = ans?.selectedOptionIds?.[0];
        const ok = Boolean(selected && q.correctOptionIds.includes(selected));
        return {
          status: ok ? "correct" : "incorrect",
          earned: ok ? q.points : 0,
          expectedLabel,
        };
      }
      if (q.type === "checkboxes") {
        const expectedLabel = q.correctOptionIds
          .map((id) => q.options.find((o) => o.id === id)?.text ?? id)
          .join(", ");
        const sel = [...(ans?.selectedOptionIds ?? [])].sort();
        const cor = [...q.correctOptionIds].sort();
        const ok =
          sel.length === cor.length && sel.every((v, i) => v === cor[i]);
        return {
          status: ok ? "correct" : "incorrect",
          earned: ok ? q.points : 0,
          expectedLabel,
        };
      }
      if (q.type === "short_answer") {
        const expectedLabel = q.correctTextAnswer?.trim() ?? "";
        const ok =
          Boolean(expectedLabel) &&
          (ans?.textAnswer ?? "").trim().toLowerCase() ===
            expectedLabel.toLowerCase();
        return {
          status: ok ? "correct" : "incorrect",
          earned: ok ? q.points : 0,
          expectedLabel,
        };
      }
      return { status: "manual", earned: ans?.manualPoints ?? 0 };
    },
    [needsManualGrading]
  );

  const computeResponseTotal = useCallback(
    (resp: AdmissionTestResponse) => {
      let manualTotal = 0;
      for (const q of activeTest.questions) {
        if (q.type === "section_break") continue;
        if (needsManualGrading(q)) {
          manualTotal += resp.answers[q.id]?.manualPoints ?? 0;
        }
      }
      return resp.autoScore + manualTotal;
    },
    [activeTest.questions, needsManualGrading]
  );

  const updateManualPoints = (
    respId: string,
    qId: string,
    points: number,
    marked?: boolean
  ) => {
    const targetResp = responses.find((r) => r.id === respId);
    if (!targetResp) return;
    const currentAns = targetResp.answers[qId] ?? {};
    const updatedResp: AdmissionTestResponse = {
      ...targetResp,
      answers: {
        ...targetResp.answers,
        [qId]: {
          ...currentAns,
          manualPoints: Math.max(0, points),
          marked: marked !== undefined ? marked : currentAns.marked,
        },
      },
    };
    setResponses((prev) =>
      prev.map((r) => (r.id === respId ? updatedResp : r))
    );
    void fetch("/api/admission-test-responses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ response: updatedResp }),
    });
  };

  const handleSubmitExamResult = async (resp: AdmissionTestResponse) => {
    setSubmittingResultId(resp.id);
    try {
      const totalScore = computeResponseTotal(resp);
      const computedGpa = computeExamGpa(totalScore, resp.totalPossiblePoints);
      const appliedProgram =
        applicantProgramsByEmail[resp.applicantEmail.toLowerCase()];
      const minGpaRequired = appliedProgram
        ? courseMinGpaByName[appliedProgram.toLowerCase()] ?? 2.2
        : undefined;
      const qualified =
        minGpaRequired !== undefined
          ? computedGpa >= minGpaRequired
          : resp.totalPossiblePoints > 0
            ? (totalScore / resp.totalPossiblePoints) * 100 >=
              activeTest.passingPercentage
            : false;

      const resultPayload: ExamResult = {
        id: `res_${resp.id}`,
        responseId: resp.id,
        testId: resp.testId,
        applicantId: resp.applicantId,
        applicantName: resp.applicantName,
        applicantEmail: resp.applicantEmail,
        appliedProgram,
        totalScore,
        totalPossiblePoints: resp.totalPossiblePoints,
        computedGpa,
        minGpaRequired,
        qualified,
        status: "Released",
        releasedAt: new Date().toISOString(),
      };

      const res = await fetch("/api/exam-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ result: resultPayload }),
      });
      if (res.ok) {
        setReleasedResultsByResponseId((prev) => ({
          ...prev,
          [resp.id]: resultPayload,
        }));
        setSaveNotice(`Result submitted for ${resp.applicantName}.`);
        setTimeout(() => setSaveNotice(""), 2500);
      }
    } finally {
      setSubmittingResultId(null);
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

  if (!hydrated) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="rounded-2xl bg-white border border-[#132337]/10 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="h-3 w-32 rounded bg-[#132337]/10" />
              <div className="h-7 w-64 rounded bg-[#132337]/15" />
            </div>
            <div className="flex gap-2">
              <div className="h-9 w-40 rounded-lg bg-[#132337]/10" />
              <div className="h-9 w-24 rounded-lg bg-[#132337]/15" />
            </div>
          </div>
          <div className="flex gap-2 pt-2 border-t border-[#132337]/10">
            <div className="h-8 w-28 rounded-lg bg-[#132337]/15" />
            <div className="h-8 w-28 rounded-lg bg-[#132337]/10" />
            <div className="h-8 w-24 rounded-lg bg-[#132337]/10" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-9 space-y-4">
            <div className="rounded-2xl bg-white border border-[#132337]/10 p-6 space-y-3">
              <div className="h-4 w-24 rounded bg-[#132337]/10" />
              <div className="h-7 w-80 rounded bg-[#132337]/15" />
              <div className="h-14 w-full rounded-xl bg-[#f4f6f9]" />
            </div>
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="rounded-2xl bg-white border border-[#132337]/10 p-6 space-y-3"
              >
                <div className="h-4 w-28 rounded bg-[#132337]/10" />
                <div className="h-5 w-3/4 rounded bg-[#132337]/15" />
                <div className="h-10 w-full rounded-lg bg-[#f4f6f9]" />
              </div>
            ))}
          </div>
          <div className="lg:col-span-3 space-y-4">
            <div className="rounded-2xl bg-white border border-[#132337]/10 p-4 space-y-2.5">
              <div className="h-3 w-24 rounded bg-[#132337]/10" />
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-9 w-full rounded-xl bg-[#f4f6f9]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {publishModalMode && (
        <PublishModal
          mode={publishModalMode}
          publishedTest={publishedSnapshot}
          draftTest={activeTest}
          busy={savingPublication}
          error={publicationError}
          onClose={() => { if (!savingPublication) setPublishModalMode(null); }}
          onConfirmPublish={() => void savePublication("published")}
          onConfirmUnpublish={() => void savePublication("draft")}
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
                onClick={() => {
                  setDeleteConfirmInput("");
                  setShowDeleteModal(true);
                }}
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
        {hydrated && missedDeadline && <p className="mt-2 text-xs font-semibold text-red-800">{MISSED_COURSE_DEADLINE}</p>}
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
            {(() => {
              const examDurationSecs = getTestDurationSeconds(activeTest);
              const totalSectionSecs = getTotalSectionsDurationSeconds(
                activeTest.questions
              );
              const { minutes: examMins, seconds: examSecs } =
                splitDurationSeconds(examDurationSecs);
              return (
                <div className="rounded-2xl bg-white border border-[#132337]/10 p-4 shadow-sm space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#132337]/65">
                      Exam Timer
                    </p>
                    {examDurationSecs > 0 && (
                      <span className="rounded-full bg-[#132337] px-2 py-0.5 text-[10px] font-bold text-[#d4a037]">
                        {formatDurationShort(examDurationSecs)}
                      </span>
                    )}
                  </div>

                  {!showTimerEditor ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (examDurationSecs === 0) {
                          updateActiveTest((t) =>
                            applyExamDuration(t, Math.max(30 * 60, totalSectionSecs))
                          );
                        }
                        setShowTimerEditor(true);
                      }}
                      className="w-full rounded-xl border border-[#132337]/20 bg-[#f4f6f9] px-3 py-2.5 text-xs font-semibold text-[#132337] hover:border-[#d4a037] hover:bg-[#d4a037]/15 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span>⏱</span>
                      <span>
                        {examDurationSecs > 0
                          ? `Edit Timer (${formatDurationShort(examDurationSecs)})`
                          : "+ Add Timer"}
                      </span>
                    </button>
                  ) : (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-3 gap-1.5">
                        {[15, 30, 45, 60, 90, 120].map((mins) => {
                          const disabled = mins * 60 < totalSectionSecs;
                          return (
                            <button
                              key={mins}
                              type="button"
                              disabled={disabled}
                              onClick={() =>
                                updateActiveTest((t) =>
                                  applyExamDuration(t, mins * 60)
                                )
                              }
                              className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors ${
                                disabled
                                  ? "bg-[#f4f6f9] text-[#132337]/30 cursor-not-allowed"
                                  : examMins === mins && examSecs === 0
                                    ? "bg-[#132337] text-[#d4a037] cursor-pointer"
                                    : "bg-[#f4f6f9] text-[#132337] hover:bg-[#d4a037]/20 cursor-pointer"
                              }`}
                            >
                              {mins}m
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-[#132337]/60">
                          Custom Duration
                        </label>
                        <div className="mt-1 grid grid-cols-2 gap-1.5">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={300}
                              value={examMins}
                              onChange={(e) => {
                                const nextMins = Math.min(
                                  300,
                                  Math.max(0, Math.floor(Number(e.target.value) || 0))
                                );
                                updateActiveTest((t) =>
                                  applyExamDuration(t, nextMins * 60 + examSecs)
                                );
                              }}
                              className="w-full rounded-lg border border-[#132337]/20 px-2 py-1.5 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none"
                            />
                            <span className="text-[11px] font-medium text-[#132337]/60">
                              m
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={59}
                              value={examSecs}
                              onChange={(e) => {
                                const nextSecs = Math.min(
                                  59,
                                  Math.max(0, Math.floor(Number(e.target.value) || 0))
                                );
                                updateActiveTest((t) =>
                                  applyExamDuration(t, examMins * 60 + nextSecs)
                                );
                              }}
                              className="w-full rounded-lg border border-[#132337]/20 px-2 py-1.5 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none"
                            />
                            <span className="text-[11px] font-medium text-[#132337]/60">
                              s
                            </span>
                          </div>
                        </div>
                        {totalSectionSecs > 0 && (
                          <p className="mt-1 text-[10px] text-[#132337]/60">
                            Min: <strong>{formatDurationShort(totalSectionSecs)}</strong> (sum of sections)
                          </p>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            updateActiveTest((t) => applyExamDuration(t, 0));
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
              );
            })()}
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

          {/* Auto-Submit Results Date */}
          <div className="rounded-2xl bg-white border border-[#132337]/10 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#d4a037]">
                Scheduled Result Release
              </p>
              <h3 className="font-serif text-lg font-semibold text-[#132337]">
                Auto-Submit Results Date
              </h3>
              <p className="text-xs text-[#132337]/65 mt-0.5">
                Set a date &amp; time when all examinee results for this test
                will automatically be submitted and released.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="datetime-local"
                value={(() => {
                  if (!activeTest.autoReleaseResultsAt) return "";
                  const d = new Date(activeTest.autoReleaseResultsAt);
                  if (Number.isNaN(d.getTime())) return "";
                  const pad = (n: number) => String(n).padStart(2, "0");
                  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                })()}
                onChange={(e) => {
                  const val = e.target.value;
                  updateActiveTest((t) => ({
                    ...t,
                    autoReleaseResultsAt: val
                      ? new Date(val).toISOString()
                      : undefined,
                  }));
                }}
                className="rounded-lg border border-[#132337]/20 bg-[#f4f6f9] px-3 py-2 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:bg-white focus:outline-none"
              />
              {defaultAutoReleaseAt && (
                <button
                  type="button"
                  onClick={() =>
                    updateActiveTest((t) => ({
                      ...t,
                      autoReleaseResultsAt: defaultAutoReleaseAt,
                    }))
                  }
                  className="rounded-lg border border-[#132337]/20 px-3 py-2 text-xs font-semibold text-[#132337]/80 hover:bg-[#f4f6f9] cursor-pointer"
                >
                  Return to Default
                </button>
              )}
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
              {/* Submissions List */}
              <div className="rounded-2xl bg-white border border-[#132337]/10 p-4 space-y-2 max-h-[600px] overflow-y-auto">
                <p className="text-xs font-bold uppercase tracking-wider text-[#132337]/60 px-2 pb-1 sticky top-0 bg-white">
                  Examinee Submissions
                </p>
                {testResponses.map((r) => {
                  const total = computeResponseTotal(r);
                  const pct =
                    r.totalPossiblePoints > 0
                      ? Math.round((total / r.totalPossiblePoints) * 100)
                      : 0;
                  const isSelected = selectedResponse?.id === r.id;
                  const released = Boolean(releasedResultsByResponseId[r.id]);
                  return (
                    <div
                      key={r.id}
                      onClick={() => setSelectedResponseId(r.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          setSelectedResponseId(r.id);
                        }
                      }}
                      className={`w-full text-left rounded-xl p-3 border transition-colors cursor-pointer space-y-2 ${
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
                      <p className="text-xs text-[#132337]/60 flex items-center justify-between gap-2">
                        <span className="truncate">{r.applicantEmail}</span>
                        <span className="shrink-0 font-semibold text-[#132337]/75">
                          GPA {computeExamGpa(total, r.totalPossiblePoints).toFixed(2)}
                        </span>
                      </p>
                      <div className="pt-1 flex justify-end">
                        {released ? (
                          <span className="inline-block rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold">
                            Result Submitted
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={submittingResultId === r.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleSubmitExamResult(r);
                            }}
                            className="rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                          >
                            {submittingResultId === r.id
                              ? "Submitting..."
                              : "Submit Result"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Selected Response Inspector */}
              {selectedResponse && (() => {
                const totalEarned = computeResponseTotal(selectedResponse);
                const computedGpa = computeExamGpa(
                  totalEarned,
                  selectedResponse.totalPossiblePoints
                );
                const appliedProgram =
                  applicantProgramsByEmail[
                    selectedResponse.applicantEmail.toLowerCase()
                  ];

                return (
                <div className="lg:col-span-2 rounded-2xl bg-white border border-[#132337]/10 p-6 space-y-4 max-h-[600px] overflow-y-auto">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#132337]/10">
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-[#132337]">
                        {selectedResponse.applicantName}
                      </h3>
                      <p className="text-xs text-[#132337]/65">
                        {selectedResponse.applicantEmail} • Submitted{" "}
                        {new Date(selectedResponse.submittedAt).toLocaleString()}
                      </p>
                      {appliedProgram && (
                        <p className="text-xs text-[#132337]/80 mt-0.5">
                          Applied Program: <strong>{appliedProgram}</strong>
                        </p>
                      )}
                    </div>
                    <div className="text-right space-y-1">
                      <span className="text-xs text-[#132337]/60">
                        Total Score &amp; GPA
                      </span>
                      <p className="font-serif text-2xl font-bold text-[#132337]">
                        {totalEarned} /{" "}
                        {selectedResponse.totalPossiblePoints}
                      </p>
                      <p className="text-xs font-bold text-[#9c6e12]">
                        GPA {computedGpa.toFixed(2)} / 4.00
                      </p>
                      <div className="pt-1">
                        {releasedResultsByResponseId[selectedResponse.id] ? (
                          <span className="inline-block rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1 text-xs font-semibold">
                            Result Submitted
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={
                              submittingResultId === selectedResponse.id
                            }
                            onClick={() =>
                              void handleSubmitExamResult(selectedResponse)
                            }
                            className="rounded-md bg-[#132337] hover:bg-[#0c1826] disabled:opacity-50 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            {submittingResultId === selectedResponse.id
                              ? "Submitting..."
                              : "Submit Result"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {activeTest.questions
                      .filter((q) => q.type !== "section_break")
                      .map((q, idx) => {
                        const ans = selectedResponse.answers[q.id];
                        const evalResult = evaluateResponseQuestion(q, ans);
                        const selectedLabels = (ans?.selectedOptionIds ?? [])
                          .map(
                            (id) =>
                              q.options.find((o) => o.id === id)?.text ?? id
                          )
                          .join(", ");

                        const cardStyle =
                          evalResult.status === "correct"
                            ? "border-emerald-300 bg-emerald-50/70"
                            : evalResult.status === "incorrect"
                              ? "border-red-300 bg-red-50/70"
                              : (ans?.manualPoints ?? 0) > 0
                                ? "border-emerald-300 bg-emerald-50/50"
                                : "border-amber-300 bg-amber-50/60";

                        return (
                          <div
                            key={q.id}
                            className={`rounded-xl border p-4 space-y-2 ${cardStyle}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold uppercase tracking-wider text-[#132337]/65">
                                Item {idx + 1} ({q.points} pts)
                              </span>
                              {evalResult.status === "correct" ? (
                                <span className="rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                  ✓ Correct (+{evalResult.earned} pts)
                                </span>
                              ) : evalResult.status === "incorrect" ? (
                                <span className="rounded-full bg-red-600 text-white px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                  ✕ Incorrect (0 / {q.points} pts)
                                </span>
                              ) : (
                                <span className="rounded-full bg-amber-500 text-[#0c1826] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                                  Manual Review ({evalResult.earned} / {q.points} pts)
                                </span>
                              )}
                            </div>
                            <MarkdownMath
                              content={q.title}
                              className="text-sm font-medium"
                            />
                            <div className="rounded-lg bg-white p-3 border border-[#132337]/10 text-xs sm:text-sm space-y-1">
                              <div>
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
                              {evalResult.status === "incorrect" &&
                                evalResult.expectedLabel && (
                                  <div className="text-xs text-emerald-800 pt-1 border-t border-[#132337]/10">
                                    <span className="font-semibold">
                                      Correct Answer:{" "}
                                    </span>
                                    <MarkdownMath
                                      content={evalResult.expectedLabel}
                                      className="inline-block"
                                    />
                                  </div>
                                )}
                            </div>

                            {needsManualGrading(q) && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <label className="text-xs font-semibold text-[#132337]">
                                  Manual Score (no answer key / essay • max {q.points} pts):
                                </label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min={0}
                                    max={q.points}
                                    value={ans?.manualPoints ?? 0}
                                    onChange={(e) =>
                                      updateManualPoints(
                                        selectedResponse.id,
                                        q.id,
                                        Math.min(
                                          q.points,
                                          Math.max(0, Number(e.target.value) || 0)
                                        )
                                      )
                                    }
                                    className="w-20 rounded-md border border-[#132337]/20 bg-white px-2.5 py-1 text-xs font-semibold"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateManualPoints(
                                        selectedResponse.id,
                                        q.id,
                                        Math.min(
                                          q.points,
                                          Math.max(0, ans?.manualPoints ?? 0)
                                        ),
                                        !ans?.marked
                                      )
                                    }
                                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                                      ans?.marked
                                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                        : "bg-[#132337] text-white hover:bg-[#0c1826]"
                                    }`}
                                  >
                                    {ans?.marked ? "Marked" : "Mark"}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
                );
              })()}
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
                Time Limit (Minutes &amp; Seconds, 0 = Untimed)
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={300}
                    value={activeTest.timeLimitMinutes}
                    onChange={(e) => {
                      const nextMins = Math.max(
                        0,
                        Math.min(300, Math.floor(Number(e.target.value) || 0))
                      );
                      const nextSecs = activeTest.timeLimitSeconds ?? 0;
                      updateActiveTest((t) =>
                        applyExamDuration(t, nextMins * 60 + nextSecs)
                      );
                    }}
                    className="w-full rounded-lg border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#d4a037] focus:outline-none"
                  />
                  <span className="text-xs font-medium text-[#132337]/60">
                    min
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={activeTest.timeLimitSeconds ?? 0}
                    onChange={(e) => {
                      const nextSecs = Math.max(
                        0,
                        Math.min(59, Math.floor(Number(e.target.value) || 0))
                      );
                      updateActiveTest((t) =>
                        applyExamDuration(
                          t,
                          activeTest.timeLimitMinutes * 60 + nextSecs
                        )
                      );
                    }}
                    className="w-full rounded-lg border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#d4a037] focus:outline-none"
                  />
                  <span className="text-xs font-medium text-[#132337]/60">
                    sec
                  </span>
                </div>
              </div>
              {getTotalSectionsDurationSeconds(activeTest.questions) > 0 && (
                <p className="mt-1 text-[11px] text-[#132337]/60">
                  Minimum when timed:{" "}
                  <strong>
                    {formatDurationShort(
                      getTotalSectionsDurationSeconds(activeTest.questions)
                    )}
                  </strong>{" "}
                  (sum of section timers)
                </p>
              )}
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

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-[#132337]/15 space-y-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-red-600">
                Confirm Deletion
              </p>
              <h3 className="mt-1 font-serif text-xl font-semibold text-[#132337]">
                Delete Admission Form?
              </h3>
              <p className="mt-1.5 text-xs text-[#132337]/70">
                You are about to permanently delete{" "}
                <strong className="text-[#132337]">{activeTest.title}</strong>.
                Type <code className="rounded bg-red-50 px-1.5 py-0.5 font-mono text-red-700 font-semibold">confirm</code>{" "}
                below (case-sensitive) to enable deletion.
              </p>
            </div>
            <input
              type="text"
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder='Type "confirm" to delete'
              autoFocus
              className="w-full rounded-lg border border-[#132337]/20 bg-[#f4f6f9] px-3 py-2 text-sm text-[#132337] focus:bg-white focus:border-red-500 focus:outline-none"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteConfirmInput("");
                }}
                className="rounded-lg border border-[#132337]/20 px-4 py-2 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmInput !== "confirm"}
                onClick={() => {
                  if (deleteConfirmInput !== "confirm") return;
                  handleDeleteTest();
                  setShowDeleteModal(false);
                  setDeleteConfirmInput("");
                }}
                className="rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: LIVE INTERACTIVE PREVIEW */}
      {subTab === "preview" && (
        <TestPreviewRunner
          test={activeTest}
          onSubmitResponse={(resp) => {
            const facCtx = getFacultySessionContext();
            const scopedResp: AdmissionTestResponse = {
              ...resp,
              forCourseFaculty: facCtx.isCourseFaculty,
              facultyEmail: facCtx.facultyEmail || undefined,
            };
            setResponses((prev) => [scopedResp, ...prev]);
            void fetch("/api/admission-test-responses", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ response: scopedResp }),
            });
          }}
          onExitPreview={() => setSubTab("questions")}
        />
      )}
    </div>
  );
}
