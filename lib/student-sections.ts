export type StudentSection = { id: string; name: string; yearLevel: number; capacity: number; roomId: string | null; studentIds: string[] };
export type SectionStudent = { id: string; name: string };
export type SectionRoom = { id: string; name: string; code: string; capacity: number };
export type SectionPeriod = { id: string; academic_year: string; term: string; status: string };
export type SectionData = {
  course: { id: string; name: string };
  periods: SectionPeriod[];
  rooms: SectionRoom[];
  students: SectionStudent[];
  periodId: string | null;
  sections: StudentSection[];
  revision: number;
  setupRequired?: boolean;
};
export const SECTION_LIMIT = 200;
export const SECTION_CAPACITY_LIMIT = 500;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function validateSections(value: unknown, students?: SectionStudent[], rooms?: SectionRoom[]): string | null {
  if (!Array.isArray(value) || value.length > SECTION_LIMIT) return "A term can contain at most 200 sections.";
  const ids = new Set<string>(), names = new Set<string>(), assigned = new Set<string>();
  const eligible = students && new Set(students.map(student => student.id));
  for (const section of value) {
    if (!section || typeof section !== "object" || typeof section.id !== "string" || !uuid.test(section.id) || ids.has(section.id.toLowerCase())) return "Each section needs a unique valid ID.";
    ids.add(section.id.toLowerCase());
    if (typeof section.name !== "string" || !section.name.trim() || section.name !== section.name.trim() || section.name.length > 60 || /[\x00-\x1f]/.test(section.name) || names.has(section.name.toLowerCase())) return "Use distinct section names of up to 60 characters.";
    names.add(section.name.toLowerCase());
    if (!Number.isInteger(section.yearLevel) || section.yearLevel < 1 || section.yearLevel > 6 || !Number.isInteger(section.capacity) || section.capacity < 1 || section.capacity > SECTION_CAPACITY_LIMIT) return "Choose a year level from 1–6 and a capacity from 1–500.";
    if (section.roomId !== null && (typeof section.roomId !== "string" || !uuid.test(section.roomId))) return "Choose a valid room, or leave it unassigned.";
    if (section.roomId && rooms) {
      const room = rooms.find(room => room.id === section.roomId);
      if (!room || section.capacity > room.capacity) return "A section’s capacity cannot exceed its active room’s capacity.";
    }
    if (!Array.isArray(section.studentIds) || section.studentIds.length > section.capacity) return "A section cannot exceed its capacity.";
    if (section.studentIds.length && section.yearLevel !== 1) return "The admissions roster contains incoming first-year students only.";
    for (const id of section.studentIds) {
      if (typeof id !== "string" || !id.trim() || id.length > 150 || assigned.has(id) || (eligible && !eligible.has(id))) return "Assign each eligible accepted student to only one section per term.";
      assigned.add(id);
    }
  }
  return null;
}

function letters(index: number): string {
  let label = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) label = String.fromCharCode(65 + (n - 1) % 26) + label;
  return label;
}

export function generateSections(existing: StudentSection[], students: SectionStudent[], capacity: number, prefix: string, makeId: () => string): StudentSection[] {
  const problem = validateSections(existing, students);
  if (problem) throw new Error(problem);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > SECTION_CAPACITY_LIMIT) throw new Error("Enter a whole-number capacity from 1–500.");
  if (!/^[A-Za-z0-9][A-Za-z0-9 -]{0,24}$/.test(prefix.trim())) throw new Error("Use a short section prefix containing letters, numbers, spaces, or hyphens.");
  const sections = existing.map(section => ({ ...section, studentIds: [...section.studentIds] }));
  const assigned = new Set(sections.flatMap(section => section.studentIds));
  const remaining = [...new Set(students.map(student => student.id))].filter(id => !assigned.has(id)).sort();
  const names = new Set(sections.map(section => section.name.toLowerCase()));
  let sequence = 0;
  const freeSeats = sections.filter(section => section.yearLevel === 1).reduce((count, section) => count + section.capacity - section.studentIds.length, 0);
  const required = Math.ceil(Math.max(0, remaining.length - freeSeats) / capacity);
  if (sections.length + required > SECTION_LIMIT) throw new Error("This preview would exceed 200 sections. Increase the capacity or reduce the roster.");
  for (let i = 0; i < required; i++) {
    let name: string;
    do { name = `${prefix.trim()}-1${letters(sequence++)}`; } while (names.has(name.toLowerCase()));
    names.add(name.toLowerCase());
    sections.push({ id: makeId(), name, yearLevel: 1, capacity, roomId: null, studentIds: [] });
  }
  for (const id of remaining) {
    const choices = sections.filter(section => section.yearLevel === 1 && section.studentIds.length < section.capacity);
    choices.sort((a, b) => a.studentIds.length - b.studentIds.length || a.name.localeCompare(b.name));
    if (!choices[0]) throw new Error("There are not enough section seats.");
    choices[0].studentIds.push(id);
  }
  return sections;
}
