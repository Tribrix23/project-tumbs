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

/**
 * Temporary hardcoded applicant credentials for JDJS Hub Admissions login.
 * Replace with a real database / auth provider in production.
 */
export const HARDCODED_APPLICANTS: HardcodedUser[] = [
  {
    id: "JDJS-2027-00104",
    email: "applicant@jdjs.edu",
    password: "JDJS2027!Login",
    firstName: "Juan",
    middleName: "Santos",
    lastName: "Dela Cruz",
    mobile: "0917 123 4567",
    dob: "2008-05-14",
    intake: "AY 2027–2028 Term 1",
    program: "BS Computer Science",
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
