import type { SchoolRecord } from "./school-management";

export type CalendarSource = "admissions" | "course" | "institutional";

export interface CalendarEvent {
  id: string;
  source: CalendarSource;
  title: string;
  start: string;
  end: string;
  detail?: string;
  recordId?: string;
}

export interface CalendarFeed {
  events: CalendarEvent[];
  institutional: "available" | "not-configured" | "unavailable";
  schedulesUnavailable: boolean;
}

export interface ExamCalendarRow {
  id: string;
  for_course_faculty: boolean;
  faculty_email: string | null;
  exam_months: unknown;
  exam_sessions: unknown;
  app_dates: unknown;
}

const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Singapore",
});

export function singaporeDate(date: Date) {
  const parts = dateFormatter.formatToParts(date);
  const part = (type: "year" | "month" | "day") => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function calendarDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value)) return null;
  if (value.length > 10) {
    const time = new Date(value);
    return Number.isFinite(time.getTime()) ? singaporeDate(time) : null;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function sessionDetail(value: unknown) {
  const session = asObject(value);
  return [
    session.morningEnabled === true && typeof session.morningTime === "string"
      ? `Morning · ${session.morningTime}` : null,
    session.afternoonEnabled === true && typeof session.afternoonTime === "string"
      ? `Afternoon · ${session.afternoonTime}` : null,
  ].filter(Boolean).join("  /  ");
}

const DEADLINES = [
  ["start", "Applications open"],
  ["end", "Applications close"],
  ["scholarshipDeadline", "Scholarship application deadline"],
  ["docsCutoff", "Document submission deadline"],
  ["requirementSubmissionDeadline", "Requirement submission deadline"],
  ["courseFacultyDeadline", "Course Faculty test submission deadline"],
] as const;

export function examCalendarEvents(
  schedules: ExamCalendarRow[],
  courses: { id: string; name: string }[]
): CalendarEvent[] {
  const courseNames = new Map(courses.map(({ id, name }) => [id.replace(/^CRS-/i, "").toLowerCase(), name]));
  const events = new Map<string, CalendarEvent>();

  for (const row of schedules) {
    if (!row.for_course_faculty && row.id !== "default") continue;
    const source = row.for_course_faculty ? "course" : "admissions";
    const email = row.faculty_email ?? row.id.split(":")[1] ?? "";
    const courseName = courseNames.get(email.trim().toLowerCase().split(".")[0]);
    const calendarName = source === "admissions" ? "Admissions" : courseName ?? "Course Faculty";

    if (Array.isArray(row.exam_months)) {
      for (const rawMonth of row.exam_months) {
        const month = asObject(rawMonth);
        const { year, monthIndex, availableDays } = month;
        if (typeof year !== "number" || !Number.isInteger(year) || year < 1900 || year > 9999 ||
          typeof monthIndex !== "number" || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11 ||
          !Array.isArray(availableDays)) continue;
        for (const day of availableDays) {
          if (typeof day !== "number" || !Number.isInteger(day) || day < 1 || day > 31) continue;
          const iso = calendarDate(`${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
          if (!iso) continue;
          const id = `${row.id}:exam:${iso}`;
          events.set(id, {
            id, source, start: iso, end: iso,
            title: source === "admissions" ? "Admissions entrance exam" : `${calendarName} entrance exam`,
            detail: sessionDetail(asObject(month.dateSessions)[day] ?? row.exam_sessions) || undefined,
          });
        }
      }
    }

    const dates = asObject(row.app_dates);
    for (const [key, label] of DEADLINES) {
      if (source === "course" && key === "courseFacultyDeadline") continue;
      const iso = calendarDate(dates[key]);
      if (!iso) continue;
      const id = `${row.id}:${key}`;
      events.set(id, { id, source, start: iso, end: iso, title: label, detail: calendarName });
    }
  }
  return [...events.values()];
}

export function academicPeriodEvents(periods: SchoolRecord[]): CalendarEvent[] {
  return periods.flatMap((period) => {
    const label = [period.academic_year, period.term].filter(Boolean).join(" · ");
    return ([["starts_on", "starts"], ["ends_on", "ends"]] as const).flatMap(([key, action]) => {
      const iso = calendarDate(period[key]);
      return iso ? [{
        id: `period:${period.id}:${key}`,
        source: "institutional",
        title: `${label} ${action}`,
        start: iso,
        end: iso,
      }] : [];
    });
  });
}

export function institutionalCalendarEvents(records: SchoolRecord[]): CalendarEvent[] {
  return records.flatMap((record) => {
    const start = calendarDate(record.starts_on);
    const end = calendarDate(record.ends_on);
    if (!start || !end || end < start || typeof record.id !== "string" || typeof record.name !== "string") return [];
    return [{
      id: `institutional:${record.id}`, source: "institutional", title: record.name,
      start, end, detail: [record.kind, record.notes].filter(Boolean).join(" · "),
      recordId: record.id,
    }];
  });
}
