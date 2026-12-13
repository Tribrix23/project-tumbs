import { getSupabaseAdmin } from "@/lib/supabase-admin";

type DocumentsJson = {
  idPhoto?: { url?: string } | null;
} | null;

type FamilyInfoJson = {
  guardianFullName?: string;
  guardianName?: string;
  guardianContact?: string;
  motherFirstName?: string;
  motherMiddleName?: string;
  motherLastName?: string;
  motherName?: string;
  motherContact?: string;
  fatherFirstName?: string;
  fatherMiddleName?: string;
  fatherLastName?: string;
  fatherName?: string;
  fatherContact?: string;
} | null;

type AddressInfoJson = {
  currentAddress?: unknown;
  permanentAddress?: unknown;
} | null;

function formatAddress(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === "string") return raw.trim() || null;
  if (typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const orderedKeys = [
    "street",
    "houseNo",
    "subdivision",
    "barangay",
    "city",
    "municipality",
    "province",
    "region",
    "zipCode",
    "country",
  ];
  const parts: string[] = [];
  for (const key of orderedKeys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) {
      parts.push(val.trim());
    }
  }
  if (parts.length > 0) return parts.join(", ");
  for (const val of Object.values(obj)) {
    if (typeof val === "string" && val.trim()) {
      parts.push(val.trim());
    }
  }
  return parts.length > 0 ? parts.join(", ") : null;
}

export type ResolvedStudentProfile = {
  id: string;
  studentNumber: string;
  applicantId: string | null;
  credentialId: string | null;
  email: string;
  fullName: string;
  courseId: string | null;
  courseName: string | null;
  collegeName: string | null;
  photoUrl: string | null;
  studentContact: string | null;
  studentAddress: string | null;
  guardianName: string | null;
  guardianContact: string | null;
  mustChangePassword: boolean;
};

export async function resolveStudentProfile(row: {
  id: string;
  student_number: string;
  applicant_id?: string | null;
  credential_id?: string | null;
  email: string;
  full_name: string;
  course_id?: string | null;
  must_change_password?: boolean | null;
}): Promise<ResolvedStudentProfile> {
  const supabase = getSupabaseAdmin();
  let resolvedName = row.full_name;
  let applicantId = row.applicant_id ?? null;
  let photoUrl: string | null = null;
  let courseName: string | null = null;
  let collegeName: string | null = null;
  let studentContact: string | null = null;
  let studentAddress: string | null = null;
  let guardianName: string | null = null;
  let guardianContact: string | null = null;

  if (row.course_id) {
    const { data: course } = await supabase
      .from("courses")
      .select("name, college")
      .eq("id", row.course_id)
      .maybeSingle();
    if (course) {
      courseName = course.name ?? null;
      collegeName = course.college ?? null;
    }
  }

  let credRow: {
    applicant_id?: string | null;
    documents?: unknown;
    family_info?: unknown;
    address_info?: unknown;
  } | null = null;

  if (row.credential_id) {
    const { data } = await supabase
      .from("applicant_credentials")
      .select("applicant_id, documents, family_info, address_info")
      .eq("id", row.credential_id)
      .maybeSingle();
    credRow = data;
  } else if (applicantId) {
    const { data } = await supabase
      .from("applicant_credentials")
      .select("applicant_id, documents, family_info, address_info")
      .eq("applicant_id", applicantId)
      .maybeSingle();
    credRow = data;
  }

  if (credRow) {
    if (!applicantId && credRow.applicant_id) applicantId = credRow.applicant_id;
    const docs = credRow.documents as DocumentsJson;
    if (typeof docs?.idPhoto?.url === "string" && docs.idPhoto.url) {
      photoUrl = docs.idPhoto.url;
    }
    const family = credRow.family_info as FamilyInfoJson;
    if (family) {
      const motherFull = [family.motherFirstName, family.motherMiddleName, family.motherLastName]
        .filter(Boolean)
        .join(" ")
        .trim();
      const fatherFull = [family.fatherFirstName, family.fatherMiddleName, family.fatherLastName]
        .filter(Boolean)
        .join(" ")
        .trim();
      guardianName =
        (family.guardianFullName?.trim() ||
          family.guardianName?.trim() ||
          motherFull ||
          family.motherName?.trim() ||
          fatherFull ||
          family.fatherName?.trim()) ??
        null;
      guardianContact =
        (family.guardianContact?.trim() || family.motherContact?.trim() || family.fatherContact?.trim()) ?? null;
    }
    const addrInfo = credRow.address_info as AddressInfoJson;
    if (addrInfo) {
      studentAddress = formatAddress(addrInfo.currentAddress) ?? formatAddress(addrInfo.permanentAddress);
    }
  }

  if (applicantId) {
    const { data: applicant } = await supabase
      .from("applicants")
      .select("first_name, middle_name, last_name, mobile, current_address, permanent_address, chosen_course, program")
      .eq("id", applicantId)
      .maybeSingle();
    if (applicant) {
      const nameFromApplicant = [applicant.first_name, applicant.middle_name, applicant.last_name]
        .filter(Boolean)
        .join(" ")
        .trim();
      if (nameFromApplicant) resolvedName = nameFromApplicant;
      if (typeof applicant.mobile === "string" && applicant.mobile.trim()) {
        studentContact = applicant.mobile.trim();
      }
      if (!studentAddress) {
        studentAddress =
          formatAddress(applicant.current_address) ?? formatAddress(applicant.permanent_address);
      }

      const fallbackCourse = (applicant.chosen_course || applicant.program || null) as string | null;
      if (!courseName && fallbackCourse) {
        courseName = fallbackCourse;
      }
      if (!collegeName && courseName) {
        const { data: matchedCourse } = await supabase
          .from("courses")
          .select("name, college")
          .ilike("name", courseName)
          .maybeSingle();
        if (matchedCourse) {
          courseName = matchedCourse.name ?? courseName;
          collegeName = matchedCourse.college ?? null;
        }
      }
    }
  }

  return {
    id: row.id,
    studentNumber: row.student_number,
    applicantId,
    credentialId: row.credential_id ?? null,
    email: row.email,
    fullName: resolvedName,
    courseId: row.course_id ?? null,
    courseName,
    collegeName,
    photoUrl,
    studentContact,
    studentAddress,
    guardianName,
    guardianContact,
    mustChangePassword: Boolean(row.must_change_password),
  };
}
