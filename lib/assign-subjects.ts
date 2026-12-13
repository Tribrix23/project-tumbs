export type ProfessorRecord = {
  id: string;
  full_name: string;
  standing: string;
  department: string;
  course_id: string | null;
  max_units: number;
  email: string | null;
  assigned_units: number;
};

export type SubjectAssignmentRecord = {
  id: string;
  course_id: string;
  period_id: string;
  professor_id: string;
  subject_code: string;
  subject_title: string;
  units: number;
  year_level: number;
  section_name: string;
  days: string;
  start_time: string;
  end_time: string;
  room: string;
  created_at: string;
  updated_at: string;
  professor: {
    id: string;
    full_name: string;
    standing: string;
    department: string;
    max_units: number;
  } | null;
};

export type AssignSubjectsPeriod = {
  id: string;
  academic_year: string;
  term: string;
  status: string;
};

export type AssignSubjectsData = {
  course: { id: string; name: string; college: string | null };
  periods: AssignSubjectsPeriod[];
  periodId: string | null;
  professors: ProfessorRecord[];
  assignments: SubjectAssignmentRecord[];
  sections: string[];
  setupRequired?: boolean;
};

export const SUBJECT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export type SubjectAssignmentInput = {
  professorId: string;
  subjectCode: string;
  subjectTitle: string;
  units: number;
  yearLevel: number;
  sectionName: string;
  days: string;
  startTime: string;
  endTime: string;
  room: string;
};

const uuidRegex = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseDays(value: string): string[] {
  return value
    .split(",")
    .map((day) => day.trim())
    .filter(Boolean);
}

export function validateSubjectAssignmentInput(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "Send valid subject assignment details.";
  }

  const input = value as Record<string, unknown>;

  if (typeof input.professorId !== "string" || !uuidRegex.test(input.professorId)) {
    return "Select a professor from the department list.";
  }

  const code = typeof input.subjectCode === "string" ? input.subjectCode.trim() : "";
  if (!code || code.length > 40) {
    return "Enter a subject code (1–40 characters).";
  }

  const title = typeof input.subjectTitle === "string" ? input.subjectTitle.trim() : "";
  if (!title || title.length > 200) {
    return "Enter a subject title (1–200 characters).";
  }

  const units = Number(input.units);
  if (!Number.isFinite(units) || units <= 0 || units > 12) {
    return "Units must be greater than 0 and at most 12.";
  }

  const yearLevel = Number(input.yearLevel);
  if (!Number.isInteger(yearLevel) || yearLevel < 1 || yearLevel > 6) {
    return "Year level must be between 1 and 6.";
  }

  if (typeof input.sectionName !== "string" || input.sectionName.length > 60) {
    return "Section name must be at most 60 characters.";
  }

  if (typeof input.room !== "string" || input.room.length > 80) {
    return "Room must be at most 80 characters.";
  }

  const days = typeof input.days === "string" ? input.days.trim() : "";
  const startTime = typeof input.startTime === "string" ? input.startTime.trim() : "";
  const endTime = typeof input.endTime === "string" ? input.endTime.trim() : "";

  if (days || startTime || endTime) {
    const dayList = parseDays(days);
    if (
      !dayList.length ||
      new Set(dayList).size !== dayList.length ||
      dayList.some((day) => !(SUBJECT_DAYS as readonly string[]).includes(day))
    ) {
      return "Days must be comma-separated values from Mon, Tue, Wed, Thu, Fri, Sat, Sun.";
    }
    if ((startTime && !timeRegex.test(startTime)) || (endTime && !timeRegex.test(endTime))) {
      return "Enter valid start and end times (HH:MM).";
    }
    if ((startTime && !endTime) || (!startTime && endTime)) {
      return "Provide both start time and end time, or leave both blank.";
    }
    if (startTime && endTime && startTime >= endTime) {
      return "End time must be later than start time.";
    }
  }

  return null;
}
