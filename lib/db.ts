export interface HardcodedUser {
  id: string;
  email: string;
  password: string;
  firstName: string;
  middleName: string;
  lastName: string;
  mobile: string;
  dob: string;
  intake: string;
  program: string;
}

export interface HardcodedFaculty {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  title: string;
  department: string;
}

export interface ExamMonth {
  year: number;
  monthIndex: number;
  label: string;
  daysInMonth: number;
  startDayOfWeek: number;
  availableDays: number[];
  dateSessions?: Record<number, ExamSessionConfig>;
}

export interface ExamSessionConfig {
  morningEnabled: boolean;
  morningTime: string;
  afternoonEnabled: boolean;
  afternoonTime: string;
}

export const DEFAULT_EXAM_SESSIONS: ExamSessionConfig = {
  morningEnabled: true,
  morningTime: "8:00 AM – 11:00 AM",
  afternoonEnabled: true,
  afternoonTime: "1:00 PM – 4:00 PM",
};

export const DEFAULT_EXAM_MONTHS: ExamMonth[] = [
  {
    year: 2027,
    monthIndex: 3,
    label: "April 2027",
    daysInMonth: 30,
    startDayOfWeek: 4,
    availableDays: [10, 17, 24],
  },
  {
    year: 2027,
    monthIndex: 4,
    label: "May 2027",
    daysInMonth: 31,
    startDayOfWeek: 6,
    availableDays: [8, 15, 22],
  },
  {
    year: 2027,
    monthIndex: 5,
    label: "June 2027",
    daysInMonth: 30,
    startDayOfWeek: 2,
    availableDays: [5, 12, 19],
  },
  {
    year: 2027,
    monthIndex: 6,
    label: "July 2027",
    daysInMonth: 31,
    startDayOfWeek: 4,
    availableDays: [3, 10, 17],
  },
];

export const COLLEGE_COURSES = [
  "BS Computer Science",
  "BS Information Technology",
  "BS Computer Engineering & Robotics",
  "BS Data Science & Artificial Intelligence",
  "BS Cybersecurity",
  "BS Software Engineering",
  "BS Business Administration",
  "BS Accountancy",
  "BS Innovation & Entrepreneurship",
  "BS Civil Engineering",
  "BS Architecture",
  "BS Nursing",
  "BS Psychology",
  "AB Communication",
] as const;

export const HARDCODED_APPLICANTS: HardcodedUser[] = [
  {
    id: "JDJS-2027-00104",
    email: "applicant@jdjs.edu",
    password: "JDJS2027!Login",
    firstName: "John David",
    middleName: "L.",
    lastName: "Perez",
    mobile: "0917 123 4567",
    dob: "2008-05-14",
    intake: "AY 2027–2028 Term 1",
    program: "BS Computer Science",
  },
];

export const HARDCODED_FACULTY: HardcodedFaculty[] = [
  {
    email: "admin@jdjs.edu",
    password: "JDJSFaculty2027!",
    firstName: "Elena",
    lastName: "Santos",
    title: "Dr. Elena M. Santos",
    department: "Office of Admissions & Testing",
  },
];

export function authenticateApplicant(
  email: string,
  password: string
): HardcodedUser | null {
  const normalized = email.trim().toLowerCase();
  return (
    HARDCODED_APPLICANTS.find(
      (user) =>
        user.email.toLowerCase() === normalized && user.password === password
    ) ?? null
  );
}

export function authenticateFaculty(
  email: string,
  password: string
): HardcodedFaculty | null {
  const normalized = email.trim().toLowerCase();
  return (
    HARDCODED_FACULTY.find(
      (fac) =>
        fac.email.toLowerCase() === normalized && fac.password === password
    ) ?? null
  );
}
