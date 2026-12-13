export type StudentSection = { id: string; name: string; yearLevel: number; capacity: number; roomId: string | null; studentIds: string[] };
export type SectionStudent = { id: string; name: string };
export type SectionPeriod = { id: string; academic_year: string; term: string; status: string };
export type SectionData = {
  course: { id: string; name: string };
  periods: SectionPeriod[];
  students: SectionStudent[];
  periodId: string | null;
  sections: StudentSection[];
  revision: number;
  requirementDeadline?: string | null;
  setupRequired?: boolean;
};
export const SECTION_LIMIT = 200;
export const SECTION_CAPACITY_LIMIT = 500;
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function validateSections(value: unknown, students?: SectionStudent[]): string | null {
  if (!Array.isArray(value) || value.length > SECTION_LIMIT) return "A term can contain at most 200 sections.";
  const ids = new Set<string>(), names = new Set<string>(), assigned = new Set<string>();
  const eligible = students && new Set(students.map(student => student.id));
  for (const section of value) {
    if (!section || typeof section !== "object" || typeof section.id !== "string" || !uuid.test(section.id) || ids.has(section.id.toLowerCase())) return "Each section needs a unique valid ID.";
    ids.add(section.id.toLowerCase());
    if (typeof section.name !== "string" || !section.name.trim() || section.name !== section.name.trim() || section.name.length > 60 || /[\x00-\x1f]/.test(section.name) || names.has(section.name.toLowerCase())) return "Use distinct section names of up to 60 characters.";
    names.add(section.name.toLowerCase());
    if (!Number.isInteger(section.yearLevel) || section.yearLevel < 1 || section.yearLevel > 6 || !Number.isInteger(section.capacity) || section.capacity < 1 || section.capacity > SECTION_CAPACITY_LIMIT) return "Choose a year level from 1–6 and a capacity from 1–500.";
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

export function removeSectionAndRedistribute(existing: StudentSection[], sectionId: string, students: SectionStudent[], expandCapacity = true): StudentSection[] {
  const problem = validateSections(existing, students);
  if (problem) throw new Error(problem);
  const removed = existing.find(section => section.id === sectionId);
  if (!removed) throw new Error("That section no longer exists. Reload the section plan.");
  const next = existing.filter(section => section.id !== sectionId).map(section => ({ ...section, studentIds: [...section.studentIds] }));
  const destinations = next.filter(section => section.yearLevel === removed.yearLevel);
  if (removed.studentIds.length && !destinations.length) throw new Error("Create another section for this year level before removing the populated section.");
  const available = destinations.reduce((sum, section) => sum + (expandCapacity ? SECTION_CAPACITY_LIMIT : section.capacity) - section.studentIds.length, 0);
  if (removed.studentIds.length > available) throw new Error("The remaining sections do not have enough capacity. Increase their capacities before removing this section.");
  for (const studentId of removed.studentIds) {
    let choices = destinations.filter(section => section.studentIds.length < section.capacity);
    if (!choices.length) {
      choices = destinations.filter(section => section.capacity < SECTION_CAPACITY_LIMIT);
      choices.sort((a, b) => a.capacity - b.capacity || a.name.localeCompare(b.name));
      choices[0].capacity += 1;
    }
    choices.sort((a, b) => a.studentIds.length - b.studentIds.length || a.name.localeCompare(b.name));
    choices[0].studentIds.push(studentId);
  }
  const issue = validateSections(next, students);
  if (issue) throw new Error(issue);
  return next;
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
