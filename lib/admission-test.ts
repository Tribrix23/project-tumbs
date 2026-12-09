export type QuestionType =
  | "multiple_choice"
  | "checkboxes"
  | "dropdown"
  | "short_answer"
  | "paragraph"
  | "linear_scale"
  | "true_false"
  | "section_break";

export interface AttachedLink {
  id: string;
  label: string;
  url: string;
}

export interface AttachedImage {
  url: string; // Data URL or external URL
  caption?: string;
  alt?: string;
}

export interface QuestionOption {
  id: string;
  text: string; // Supports Markdown & LaTeX
}

export interface TestQuestion {
  id: string;
  type: QuestionType;
  title: string; // Supports Markdown & LaTeX
  description?: string; // Supports Markdown & LaTeX (optional helper/passage)
  required: boolean;
  points: number;
  options: QuestionOption[];
  correctOptionIds: string[]; // For MC, checkboxes, dropdown, true_false
  correctTextAnswer?: string; // For short_answer auto-grading
  scaleMin?: number;
  scaleMax?: number;
  scaleMinLabel?: string;
  scaleMaxLabel?: string;
  image?: AttachedImage;
  links: AttachedLink[];
  explanation?: string; // Supports Markdown & LaTeX
  shuffleOptions?: boolean;
  sectionTimeLimitMinutes?: number; // Optional per-section timer minutes for section_break
  sectionTimeLimitSeconds?: number; // Optional per-section timer extra seconds (0-59)
}

export interface AdmissionTest {
  id: string;
  title: string;
  description: string; // Supports Markdown & LaTeX
  subject: string;
  status: "draft" | "published";
  timeLimitMinutes: number; // 0 = untimed (combined with timeLimitSeconds)
  timeLimitSeconds?: number; // Extra seconds (0-59)
  passingPercentage: number;
  shuffleQuestions: boolean;
  shuffleOptions?: boolean;
  autoGrade?: boolean;
  showScoreImmediately: boolean;
  allowBackNavigation?: boolean;
  showProgressBar?: boolean;
  customStatusBadge?: string;
  customConfirmationMessage?: string;
  autoReleaseResultsAt?: string;
  createdBy?: string;
  forCourseFaculty?: boolean;
  courseId?: string;
  updatedAt: string;
  questions: TestQuestion[];
}

export interface QuestionResponseValue {
  selectedOptionIds?: string[];
  textAnswer?: string;
  scaleValue?: number;
  manualPoints?: number;
  marked?: boolean;
}

export interface AdmissionTestResponse {
  id: string;
  testId: string;
  applicantId?: string;
  applicantName: string;
  applicantEmail: string;
  submittedAt: string;
  durationSeconds: number;
  answers: Record<string, QuestionResponseValue>;
  autoScore: number;
  totalPossiblePoints: number;
  forCourseFaculty?: boolean;
  facultyEmail?: string;
}

export interface ExamDisqualification {
  id: string;
  testId: string;
  applicantId?: string;
  applicantName: string;
  applicantEmail: string;
  reason: string;
  warningsCount: number;
  answers: Record<string, QuestionResponseValue>;
  durationSeconds: number;
  disqualifiedAt: string;
}

export interface ExamResult {
  id: string;
  responseId: string;
  testId: string;
  applicantId?: string;
  applicantName: string;
  applicantEmail: string;
  appliedProgram?: string;
  totalScore: number;
  totalPossiblePoints: number;
  computedGpa: number;
  minGpaRequired?: number;
  qualified: boolean;
  status: string;
  releasedAt: string;
}

export const ADMISSION_TESTS_STORAGE_KEY = "jdjs_admission_tests";
export const ADMISSION_RESPONSES_STORAGE_KEY = "jdjs_admission_test_responses";

export function createId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

export function getTestDurationSeconds(
  test?: Pick<AdmissionTest, "timeLimitMinutes" | "timeLimitSeconds"> | null
): number {
  if (!test) return 0;
  return Math.max(
    0,
    Math.round((test.timeLimitMinutes || 0) * 60) +
      Math.max(0, Math.min(59, Math.round(test.timeLimitSeconds || 0)))
  );
}

export function getSectionDurationSeconds(
  q?: Pick<
    TestQuestion,
    "sectionTimeLimitMinutes" | "sectionTimeLimitSeconds"
  > | null
): number {
  if (!q) return 0;
  return Math.max(
    0,
    Math.round((q.sectionTimeLimitMinutes || 0) * 60) +
      Math.max(0, Math.min(59, Math.round(q.sectionTimeLimitSeconds || 0)))
  );
}

export function getTotalSectionsDurationSeconds(
  questions: TestQuestion[]
): number {
  return questions.reduce(
    (sum, q) =>
      q.type === "section_break" ? sum + getSectionDurationSeconds(q) : sum,
    0
  );
}

export function splitDurationSeconds(totalSeconds: number): {
  minutes: number;
  seconds: number;
} {
  const safe = Math.max(0, Math.round(totalSeconds));
  return {
    minutes: Math.floor(safe / 60),
    seconds: safe % 60,
  };
}

export function formatDurationShort(totalSeconds: number): string {
  const { minutes, seconds } = splitDurationSeconds(totalSeconds);
  if (minutes > 0 && seconds > 0) return `${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m`;
  if (seconds > 0) return `${seconds}s`;
  return "0m";
}

export function formatDurationLong(totalSeconds: number): string {
  const { minutes, seconds } = splitDurationSeconds(totalSeconds);
  const parts: string[] = [];
  if (minutes > 0) {
    parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  }
  if (seconds > 0) {
    parts.push(`${seconds} ${seconds === 1 ? "second" : "seconds"}`);
  }
  return parts.length > 0 ? parts.join(" ") : "0 minutes";
}

export interface CourseGpaRequirement {
  id: string;
  name: string;
  minGpa: number; // 4.00 scale
  isBoardCourse: boolean;
}

export const COURSE_GPA_REQUIREMENTS: CourseGpaRequirement[] = [
  { id: "CRS-BSCpE", name: "BS Computer Engineering & Robotics", minGpa: 3.5, isBoardCourse: false },
  { id: "CRS-BSDSAI", name: "BS Data Science & Artificial Intelligence", minGpa: 3.4, isBoardCourse: false },
  { id: "CRS-BSA", name: "BS Accountancy", minGpa: 3.3, isBoardCourse: true },
  { id: "CRS-BSCE", name: "BS Civil Engineering", minGpa: 3.2, isBoardCourse: true },
  { id: "CRS-BSN", name: "BS Nursing", minGpa: 3.2, isBoardCourse: true },
  { id: "CRS-BSARCH", name: "BS Architecture", minGpa: 3.1, isBoardCourse: true },
  { id: "CRS-BSSE", name: "BS Software Engineering", minGpa: 2.9, isBoardCourse: false },
  { id: "CRS-BSCS", name: "BS Computer Science", minGpa: 2.8, isBoardCourse: false },
  { id: "CRS-BSCYS", name: "BS Cybersecurity", minGpa: 2.8, isBoardCourse: false },
  { id: "CRS-BSP", name: "BS Psychology", minGpa: 2.8, isBoardCourse: true },
  { id: "CRS-BSIT", name: "BS Information Technology", minGpa: 2.2, isBoardCourse: false },
  { id: "CRS-BSBA", name: "BS Business Administration", minGpa: 2.2, isBoardCourse: false },
  { id: "CRS-BSIE", name: "BS Innovation & Entrepreneurship", minGpa: 2.2, isBoardCourse: false },
  { id: "CRS-ABCOMM", name: "AB Communication", minGpa: 2.0, isBoardCourse: false },
];

export function computeExamGpa(earnedPoints: number, totalPossiblePoints: number): number {
  if (totalPossiblePoints <= 0) return 0;
  const ratio = Math.max(0, Math.min(1, earnedPoints / totalPossiblePoints));
  return Number((ratio * 4.0).toFixed(2));
}

export function computeAutoReleaseDateFromMonths(
  examMonths?: Array<{
    label?: string;
    year?: number;
    availableDays?: number[];
  }> | null
): string | undefined {
  if (!Array.isArray(examMonths) || examMonths.length === 0) return undefined;
  let latestMs = -Infinity;
  for (const m of examMonths) {
    const monthName = (m.label ?? "").split(" ")[0];
    const year = m.year;
    if (!monthName || !year || !Array.isArray(m.availableDays)) continue;
    for (const day of m.availableDays) {
      const parsed = new Date(`${monthName} ${day}, ${year} 09:00:00`);
      const ms = parsed.getTime();
      if (Number.isFinite(ms) && ms > latestMs) {
        latestMs = ms;
      }
    }
  }
  if (!Number.isFinite(latestMs)) return undefined;
  return new Date(latestMs + 30 * 24 * 60 * 60 * 1000).toISOString();
}

export const DEFAULT_ADMISSION_TESTS: AdmissionTest[] = [
  {
    id: "jcat_2027_general",
    title: "AY 2027–2028 College Admission Test (JCAT)",
    description:
      "Official entrance examination covering **Quantitative Reasoning**, **Scientific Literacy**, and **Analytical Writing**. You may use `$...$` for inline math and `$$...$$` for display equations.",
    subject: "General Admissions",
    status: "published",
    timeLimitMinutes: 45,
    passingPercentage: 70,
    shuffleQuestions: false,
    shuffleOptions: false,
    autoGrade: true,
    showScoreImmediately: true,
    allowBackNavigation: true,
    showProgressBar: true,
    customConfirmationMessage:
      "Thank you for completing the JDJS College Admission Test. Your submission has been recorded.",
    updatedAt: "2026-12-06T12:00:00.000Z",
    questions: [
      {
        id: "sec_math",
        type: "section_break",
        title: "Section 1: Mathematics & Quantitative Reasoning",
        description:
          "Solve each problem carefully. Standard algebraic and calculus identities apply.",
        required: false,
        points: 0,
        options: [],
        correctOptionIds: [],
        links: [
          {
            id: "lnk_formula",
            label: "Official JCAT Mathematics Formula Sheet",
            url: "https://en.wikipedia.org/wiki/List_of_mathematical_identities",
          },
        ],
      },
      {
        id: "q_quad",
        type: "multiple_choice",
        title:
          "Find the sum of the roots of the quadratic equation $$2x^2 - 7x + 3 = 0$$",
        description:
          "Hint: For $ax^2 + bx + c = 0$, use Vieta's formula $r_1 + r_2 = -\\frac{b}{a}$.",
        required: true,
        points: 2,
        options: [
          { id: "opt_1", text: "$\\frac{7}{2}$" },
          { id: "opt_2", text: "$-\\frac{7}{2}$" },
          { id: "opt_3", text: "$\\frac{3}{2}$" },
          { id: "opt_4", text: "$7$" },
        ],
        correctOptionIds: ["opt_1"],
        links: [],
        explanation:
          "Using Vieta's formulas, the sum of the roots is $-\\frac{b}{a} = -\\frac{-7}{2} = \\frac{7}{2}$.",
      },
      {
        id: "q_integral",
        type: "checkboxes",
        title:
          "Which of the following statements are **true** regarding the function $f(x) = x^2 + 2x + 1$?",
        description: "Select **all** correct statements.",
        required: true,
        points: 3,
        options: [
          { id: "opt_a", text: "It factors as $(x + 1)^2$" },
          { id: "opt_b", text: "Its vertex is at $(-1, 0)$" },
          { id: "opt_c", text: "$\\int_0^1 f(x)\\,dx = \\frac{7}{3}$" },
          { id: "opt_d", text: "It has two distinct real roots" },
        ],
        correctOptionIds: ["opt_a", "opt_b", "opt_c"],
        links: [],
        explanation:
          "Since $f(x) = (x+1)^2$, it has a repeated root at $x=-1$ (vertex $(-1,0)$), and $\\int_0^1 (x^2+2x+1)\\,dx = \\left[\\frac{x^3}{3}+x^2+x\\right]_0^1 = \\frac{7}{3}$.",
      },
      {
        id: "q_short_calc",
        type: "short_answer",
        title:
          "Evaluate the limit: $$\\lim_{x \\to 0} \\frac{\\sin(3x)}{x}$$",
        description: "Enter a single integer.",
        required: true,
        points: 2,
        options: [],
        correctOptionIds: [],
        correctTextAnswer: "3",
        links: [],
        explanation:
          "Using $\\lim_{u \\to 0} \\frac{\\sin u}{u} = 1$, we rewrite as $3 \\cdot \\lim_{x \\to 0} \\frac{\\sin(3x)}{3x} = 3$.",
      },
      {
        id: "sec_essay",
        type: "section_break",
        title: "Section 2: Analytical Reading & Essay",
        description:
          "Review the attached reading reference and provide a concise, structured response.",
        required: false,
        points: 0,
        options: [],
        correctOptionIds: [],
        links: [],
      },
      {
        id: "q_essay",
        type: "paragraph",
        title:
          "In 150–250 words, explain how **data literacy** and ethical reasoning should guide the adoption of AI in Philippine higher education.",
        description:
          "Your response will be evaluated by the Admissions Committee for clarity, structure, and critical thinking.",
        required: true,
        points: 5,
        options: [],
        correctOptionIds: [],
        links: [
          {
            id: "lnk_unesco",
            label: "UNESCO AI in Education Guidance",
            url: "https://www.unesco.org/en/digital-education/artificial-intelligence",
          },
        ],
      },
    ],
  },
];

export const DEFAULT_ADMISSION_RESPONSES: AdmissionTestResponse[] = [
  {
    id: "resp_sample_1",
    testId: "jcat_2027_general",
    applicantName: "John David L. Perez",
    applicantEmail: "applicant@jdjs.edu",
    submittedAt: "2026-12-06T10:15:00.000Z",
    durationSeconds: 1120,
    answers: {
      q_quad: { selectedOptionIds: ["opt_1"] },
      q_integral: { selectedOptionIds: ["opt_a", "opt_b", "opt_c"] },
      q_short_calc: { textAnswer: "3" },
      q_essay: {
        textAnswer:
          "Data literacy empowers students and faculty to critically evaluate algorithmic outputs, understand bias in training datasets, and protect student privacy while using AI as an assistive learning tool.",
        manualPoints: 5,
      },
    },
    autoScore: 7,
    totalPossiblePoints: 12,
  },
];
