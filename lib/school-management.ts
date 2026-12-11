export type SchoolValue = string | number | boolean | null;
export type SchoolRecord = Record<string, SchoolValue>;

type Reference = "colleges" | "buildings" | "periods" | "rooms";

export interface SchoolField {
  key: string;
  label: string;
  kind?: "text" | "textarea" | "email" | "url" | "date" | "number" | "choice" | "reference" | "boolean";
  required?: boolean;
  choices?: readonly string[];
  reference?: Reference;
  createOnly?: boolean;
  initial?: string;
  placeholder?: string;
}

interface Directory {
  label: string;
  singular: string;
  description: string;
  table: string;
  orderBy: string;
  columns: readonly string[];
  fields: readonly SchoolField[];
  readOnly?: boolean;
}

const activeField = { key: "is_active", label: "Status", kind: "boolean", required: true, initial: "true" } as const;
const collegeField = { key: "college", label: "College", kind: "reference", reference: "colleges" } as const;

export const SCHOOL_RESOURCES = {
  profile: {
    label: "School Profile", singular: "school profile", description: "Contact details for JDJS University’s single campus.",
    table: "school_profile", orderBy: "id", columns: ["name", "email", "phone"],
    fields: [
      { key: "name", label: "School name", required: true, initial: "JDJS University" },
      { key: "address", label: "Campus address", kind: "textarea" },
      { key: "email", label: "Contact email", kind: "email" },
      { key: "phone", label: "Contact phone" },
      { key: "website", label: "Website", kind: "url", placeholder: "https://example.edu" },
      { key: "institutional_details", label: "Institutional details", kind: "textarea" },
    ],
  },
  colleges: {
    label: "Colleges", singular: "college", description: "Browse the colleges listed in the university’s degree catalog and open their programs.",
    table: "courses", orderBy: "name", columns: ["name", "program_count", "published_count"], readOnly: true,
    fields: [
      { key: "name", label: "College" },
      { key: "program_count", label: "Programs" },
      { key: "published_count", label: "Published programs" },
    ],
  },
  programs: {
    label: "Programs", singular: "program", description: "Manage the degree catalog shared with the landing page. Existing program names and codes stay fixed because admissions records use them.",
    table: "courses", orderBy: "name", columns: ["name", "id", "college", "is_active"],
    fields: [
      { key: "id", label: "Program code", required: true, createOnly: true, placeholder: "CRS-BSIS" },
      { key: "name", label: "Program name", required: true, createOnly: true },
      { ...collegeField, required: true },
      { ...activeField, label: "Catalog visibility", initial: "false" },
    ],
  },
  buildings: {
    label: "Buildings", singular: "facility", description: "Manage buildings and outdoor facilities on the main campus.",
    table: "school_buildings", orderBy: "name", columns: ["name", "code", "category", "location", "is_active"],
    fields: [
      { key: "name", label: "Building name", required: true },
      { key: "code", label: "Building code", required: true },
      { key: "category", label: "Category", kind: "choice", choices: ["Academic", "Research", "Athletics", "Administration", "Student services", "Other"], required: true, initial: "Academic" },
      { key: "description", label: "Facility details", kind: "textarea" },
      { key: "location", label: "Campus location" }, activeField,
    ],
  },
  rooms: {
    label: "Rooms", singular: "room", description: "Maintain classrooms, laboratories, offices, and event venues by building.",
    table: "school_rooms", orderBy: "name", columns: ["name", "code", "building_id", "kind", "capacity", "is_active"],
    fields: [
      { key: "name", label: "Room name", required: true },
      { key: "code", label: "Room code", required: true },
      { key: "building_id", label: "Building", kind: "reference", reference: "buildings", required: true },
      { key: "kind", label: "Room type", kind: "choice", choices: ["Classroom", "Laboratory", "Office", "Event venue", "Other"], required: true },
      { key: "capacity", label: "Capacity", kind: "number" }, activeField,
    ],
  },
  periods: {
    label: "Academic Periods", singular: "academic period", description: "Manage academic years, term dates, and status. Term start and end dates appear in Calendar Dates.",
    table: "school_academic_periods", orderBy: "starts_on", columns: ["academic_year", "term", "starts_on", "ends_on", "status"],
    fields: [
      { key: "academic_year", label: "Academic year", required: true, placeholder: "2027–2028" },
      { key: "term", label: "Term", kind: "choice", choices: ["First semester", "Second semester", "Midyear"], required: true },
      { key: "starts_on", label: "Start date", kind: "date", required: true },
      { key: "ends_on", label: "End date", kind: "date", required: true },
      { key: "status", label: "Status", kind: "choice", choices: ["Planned", "Active", "Closed"], required: true, initial: "Planned" },
      { key: "calendar_notes", label: "Calendar notes", kind: "textarea" },
    ],
  },
  calendar: {
    label: "Calendar Dates", singular: "calendar date", description: "See Admissions, Course Faculty, and institutional dates on one calendar.",
    table: "school_calendar_dates", orderBy: "starts_on", columns: ["name", "kind", "starts_on", "ends_on", "period_id"],
    fields: [
      { key: "name", label: "Calendar entry", required: true },
      { key: "kind", label: "Entry type", kind: "choice", choices: ["Holiday", "Institutional event", "Deadline", "Other"], required: true },
      { key: "period_id", label: "Academic period", kind: "reference", reference: "periods" },
      { key: "starts_on", label: "Start date", kind: "date", required: true },
      { key: "ends_on", label: "End date", kind: "date", required: true },
      { key: "notes", label: "Notes", kind: "textarea" },
    ],
  },
  organizations: {
    label: "Organizations", singular: "organization", description: "Register student clubs and organizations and track their institutional recognition.",
    table: "school_organizations", orderBy: "name", columns: ["name", "kind", "status"],
    fields: [
      { key: "name", label: "Organization name", required: true },
      { key: "kind", label: "Organization type", kind: "choice", choices: ["Student club", "Student organization", "Student council"], required: true },
      { key: "contact_email", label: "Contact email", kind: "email" },
      { key: "status", label: "Recognition", kind: "choice", choices: ["Pending", "Recognized", "Inactive"], required: true, initial: "Pending" },
    ],
  },
  personnel: {
    label: "Personnel", singular: "personnel record", description: "Record school personnel and their assignments.",
    table: "school_personnel", orderBy: "name", columns: ["name", "email", "room_id", "assignment", "is_active"],
    fields: [
      { key: "name", label: "Full name", required: true },
      { key: "email", label: "Work email", kind: "email", required: true },
      { key: "room_id", label: "Assigned room", kind: "reference", reference: "rooms" },
      { key: "assignment", label: "Assignment", kind: "choice", choices: ["Department head", "Custodian", "Authorized personnel"], required: true },
      activeField,
    ],
  },
  policies: {
    label: "Institutional Policies", singular: "policy", description: "Review and edit the university’s operational and institutional policy documents.",
    table: "school_policy_documents", orderBy: "id", columns: [], fields: [],
  },
} satisfies Record<string, Directory>;

export type SchoolResource = keyof typeof SCHOOL_RESOURCES;
export type SchoolOptions = Partial<Record<Reference, { value: string; label: string }[]>>;

export function isSchoolResource(value: string): value is SchoolResource {
  return Object.hasOwn(SCHOOL_RESOURCES, value);
}

export function getDirectory(resource: SchoolResource): Directory {
  return SCHOOL_RESOURCES[resource];
}
