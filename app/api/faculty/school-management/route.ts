import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { loadCourseCatalog } from "@/lib/course-catalog";
import { getFacultySession, isSuperAdministrator } from "@/lib/faculty-session";
import { academicPeriodEvents, examCalendarEvents, type CalendarFeed, type ExamCalendarRow } from "@/lib/school-calendar";
import { getDirectory, isSchoolResource, type SchoolField, type SchoolRecord, type SchoolResource, type SchoolValue } from "@/lib/school-management";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { buildingPhotoUrl, uploadBuildingPhoto } from "@/lib/r2";
import { isPolicyKey, POLICY_COLUMNS, POLICY_MAX_LENGTH, PUBLIC_POLICY_CACHE_TAG } from "@/lib/school-policy-documents";

const noStore = { "Cache-Control": "no-store" };
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const PROGRAM_CODE = /^CRS-[A-Z0-9][A-Z0-9-]{1,35}$/i;

function fail(message: string, status: number, code?: string) {
  return NextResponse.json({ error: message, code }, { status, headers: noStore });
}

async function checkAccess() {
  const user = await getFacultySession();
  if (!user) return fail("Sign in again as a Super Administrator to manage school records.", 401);
  if (!isSuperAdministrator(user.role) || user.must_change_password) {
    return fail("School Management requires an active Super Administrator account with a personal password.", 403);
  }
  return null;
}

function isMissingDirectory(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  return code === "42P01" || code === "42703" || code === "PGRST205" || code === "PGRST204";
}

function databaseFailure(error: unknown, resource: SchoolResource | null) {
  const code = (error as { code?: string } | null)?.code;
  if (isMissingDirectory(error)) {
    if (resource === "profile") {
      return fail("Run the School Profile SQL (029) in Supabase, then retry.", 503);
    }
    if (resource === "policies") {
      return fail("Run the Institutional Policies SQL in Supabase to save documents.", 503, "POLICY_SETUP_REQUIRED");
    }
    if (resource === "periods") {
      return fail("Run the Academic Periods SQL in Supabase, then retry to start adding terms.", 503, "ACADEMIC_PERIODS_SETUP_REQUIRED");
    }
    if (resource === "buildings") {
      return fail("Run the Buildings and Facilities SQL (025) in Supabase, then retry.", 503);
    }
    if (resource === "rooms") {
      return fail("Run the Rooms SQL (028) in Supabase, then retry.", 503);
    }
    return fail(resource === "programs" || resource === "colleges"
      ? "The existing degree catalog could not be loaded. Check the courses table in Supabase."
      : "Apply the School Management SQL migration in Supabase to enable this directory.", 503);
  }
  if (code === "23505") return fail("A record with that name, code, or combination already exists.", 409);
  if (code === "23503") return fail("The change conflicts with a linked record. Check the selected college, building, room, or academic period.", 409);
  if (code === "23514") return fail("Check the dates, status, and required relationships before saving.", 400);
  return fail("School records could not be accessed. Please try again.", 500);
}

async function listRows<T = SchoolRecord>(table: string, columns: string, sort: string): Promise<T[]> {
  const supabase = getSupabaseAdmin();
  const rows = [];
  const size = 250;
  for (let start = 0; ; start += size) {
    const query = supabase.from(table).select(columns).order(sort);
    if (sort !== "id") query.order("id");
    const { data, error } = await query.range(start, start + size - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows as unknown as T[];
  }
}

function directoryColumns(resource: SchoolResource) {
  const fields = getDirectory(resource).fields.map(({ key }) => key);
  return resource === "buildings"
    ? ["id", ...fields, "photo_key", "photo_is_concept"].join(",")
    : [...new Set(["id", ...fields])].join(",");
}

function buildingWithPhoto(record: SchoolRecord) {
  return { ...record, photo_url: buildingPhotoUrl(record.photo_key) };
}

async function calendarDirectory() {
  const config = getDirectory("calendar");
  const columns = ["id", ...config.fields.map(({ key }) => key)].join(",");
  const [schedules, courses, entries, periods] = await Promise.allSettled([
    listRows<ExamCalendarRow>("exam_settings", "id,for_course_faculty,faculty_email,exam_months,exam_sessions,app_dates", "id"),
    loadCourseCatalog(true),
    listRows(config.table, columns, config.orderBy),
    listRows("school_academic_periods", "id,academic_year,term,starts_on,ends_on", "starts_on"),
  ]);
  const academicPeriods = periods.status === "fulfilled" ? periods.value : [];
  const calendar: CalendarFeed = {
    events: [
      ...examCalendarEvents(
        schedules.status === "fulfilled" ? schedules.value : [],
        courses.status === "fulfilled" ? courses.value : []
      ),
      ...academicPeriodEvents(academicPeriods),
    ],
    institutional: entries.status === "fulfilled" ? "available"
      : isMissingDirectory(entries.reason) ? "not-configured" : "unavailable",
    schedulesUnavailable: schedules.status === "rejected",
  };
  return NextResponse.json({
    calendar,
    records: entries.status === "fulfilled" ? entries.value : [],
    options: {
      periods: academicPeriods.map((period) => ({
        value: period.id, label: `${period.academic_year} · ${period.term}`,
      })),
    },
  }, { headers: noStore });
}

function parseField(field: SchoolField, input: unknown): SchoolValue {
  if (typeof input !== "string" && input !== undefined && input !== null) {
    throw new Error(`${field.label} has an invalid value.`);
  }
  const value = typeof input === "string" ? input.trim() : "";
  if (!value) {
    if (field.required) throw new Error(`${field.label} is required.`);
    return null;
  }
  if (value.length > (field.kind === "textarea" ? 4000 : field.kind === "email" || field.kind === "url" ? 254 : 160)) {
    throw new Error(`${field.label} is too long.`);
  }

  switch (field.kind) {
    case "boolean":
      if (value !== "true" && value !== "false") throw new Error(`Choose a valid ${field.label.toLowerCase()}.`);
      return value === "true";
    case "number":
      if (!/^\d+$/.test(value) || Number(value) > 1000000) throw new Error(`${field.label} must be a whole number from 0 to 1,000,000.`);
      return Number(value);
    case "choice":
      if (!field.choices?.includes(value)) throw new Error(`Choose a valid ${field.label.toLowerCase()}.`);
      return value;
    case "email":
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new Error("Enter a valid email address.");
      return value.toLowerCase();
    case "url":
      if (!URL.canParse(value) || !["http:", "https:"].includes(new URL(value).protocol)) {
        throw new Error("Enter a valid website URL beginning with https:// or http://.");
      }
      return value;
    case "date": {
      const date = new Date(`${value}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new Error(`Enter a valid ${field.label.toLowerCase()}.`);
      }
      return value;
    }
    case "reference":
      if (field.reference !== "colleges" && !UUID.test(value)) throw new Error(`Choose a valid ${field.label.toLowerCase()}.`);
      return value;
    default:
      return value;
  }
}

function requestResource(req: Request) {
  const resource = new URL(req.url).searchParams.get("resource") ?? "";
  return isSchoolResource(resource) ? resource : null;
}

export async function GET(req: Request) {
  const resource = requestResource(req);
  try {
    const restricted = await checkAccess();
    if (restricted) return restricted;
    if (!resource) return fail("Choose a School Management directory.", 400);

    if (resource === "calendar") return await calendarDirectory();

    if (resource === "policies") {
      const { data, error } = await getSupabaseAdmin()
        .from("school_policy_documents").select(POLICY_COLUMNS).eq("id", "jdjs").maybeSingle();
      if (error && !isMissingDirectory(error)) throw error;
      return NextResponse.json({ documents: data ?? {}, storageReady: Boolean(data) }, { headers: noStore });
    }

    if (resource === "colleges" || resource === "programs") {
      const courses = (await loadCourseCatalog(true)).map((course) => ({
        ...course,
        college: course.college?.trim() || null,
      }));
      const rollups = new Map<string, { id: string; name: string; program_count: number; published_count: number }>();
      for (const course of courses) {
        if (!course.college) continue;
        const college = rollups.get(course.college) ?? {
          id: course.college, name: course.college, program_count: 0, published_count: 0,
        };
        college.program_count += 1;
        if (course.is_active) college.published_count += 1;
        rollups.set(course.college, college);
      }
      const colleges = [...rollups.values()].sort((a, b) => a.name.localeCompare(b.name));
      return NextResponse.json({
        records: resource === "colleges" ? colleges : courses.sort((a, b) => a.name.localeCompare(b.name)),
        options: { colleges: colleges.map(({ name }) => ({ label: name, value: name })) },
      }, { headers: noStore });
    }

    const config = getDirectory(resource);
    const references = new Set(config.fields.map((field) => field.reference));
    const columns = directoryColumns(resource);
    const [records, buildings, periods, rooms] = await Promise.all([
      listRows(config.table, columns, config.orderBy),
      references.has("buildings") ? listRows("school_buildings", "id,name", "name") : [],
      references.has("periods") ? listRows("school_academic_periods", "id,academic_year,term,starts_on", "starts_on") : [],
      references.has("rooms") ? listRows("school_rooms", "id,name,code", "name") : [],
    ]);
    return NextResponse.json({
      records: resource === "buildings" ? records.map(buildingWithPhoto) : records,
      options: {
        buildings: buildings.map((row) => ({ value: row.id, label: row.name })),
        periods: periods.map((row) => ({ value: row.id, label: `${row.academic_year} · ${row.term}` })),
        rooms: rooms.map((row) => ({ value: row.id, label: `${row.code} · ${row.name}` })),
      },
    }, { headers: noStore });
  } catch (error) {
    return databaseFailure(error, resource);
  }
}

function validRecordId(resource: SchoolResource, id: string) {
  if (resource === "profile") return id === "jdjs";
  if (resource === "programs") return id.trim().length > 0 && id.length <= 160;
  return UUID.test(id);
}

export async function POST(req: Request) {
  const resource = requestResource(req);
  try {
    const restricted = await checkAccess();
    if (restricted) return restricted;
    if (!resource) return fail("Choose a School Management directory.", 400);
    if (resource === "policies") {
      const body = await req.json().catch(() => null);
      if (!isPolicyKey(body?.document)) return fail("Choose a policy document.", 400);
      const markdown = typeof body.markdown === "string" ? body.markdown : "";
      if (!markdown.trim() || markdown.length > POLICY_MAX_LENGTH) {
        return fail(`Enter policy content between 1 and ${POLICY_MAX_LENGTH.toLocaleString("en-US")} characters.`, 400);
      }
      const { data, error } = await getSupabaseAdmin().from("school_policy_documents")
        .update({ [body.document]: markdown, updated_at: new Date().toISOString() })
        .eq("id", "jdjs").select("id").maybeSingle();
      if (error) throw error;
      if (!data) return fail("Run the Institutional Policies SQL in Supabase to save documents.", 503, "POLICY_SETUP_REQUIRED");
      if (body.document === "privacy_policy" || body.document === "terms_and_conditions") {
        revalidateTag(PUBLIC_POLICY_CACHE_TAG, { expire: 0 });
      }
      return NextResponse.json({ document: body.document, markdown }, { headers: noStore });
    }
    const config = getDirectory(resource);
    if (config.readOnly) return fail("Colleges are grouped from the existing degree catalog.", 405);

    const multipart = resource === "buildings" && req.headers.get("content-type")?.startsWith("multipart/form-data");
    let form: FormData | null = null;
    let body;
    try {
      if (multipart) form = await req.formData();
      body = form ? JSON.parse(String(form.get("record"))) : await req.json();
    } catch {
      return fail("Enter valid record details.", 400);
    }
    if (!body || typeof body !== "object" || !body.values || typeof body.values !== "object" || Array.isArray(body.values)) {
      return fail("Enter valid record details.", 400);
    }
    if (body.recordId !== undefined && (typeof body.recordId !== "string" || !validRecordId(resource, body.recordId))) {
      return fail("Invalid record identifier.", 400);
    }
    const recordId: string | undefined = resource === "profile" ? "jdjs" : body.recordId;
    const payload: Record<string, SchoolValue> = {};
    try {
      for (const field of config.fields) {
        if (resource === "buildings" && (field.key === "category" || field.key === "description") &&
            body.values[field.key] === undefined) continue;
        if (!recordId || !field.createOnly) payload[field.key] = parseField(field, body.values[field.key]);
      }
      if (resource === "programs" && !recordId && !PROGRAM_CODE.test(String(payload.id))) {
        throw new Error("Use a program code beginning with CRS-, such as CRS-BSIS.");
      }
      if ((resource === "periods" || resource === "calendar") && String(payload.starts_on) > String(payload.ends_on)) {
        throw new Error("The end date must be on or after the start date.");
      }
      if (resource === "periods") {
        const year = String(payload.academic_year).match(/^(?:AY\s+)?(\d{4})\s*[-–—/]\s*(\d{4})$/i);
        if (!year || Number(year[2]) !== Number(year[1]) + 1) {
          throw new Error("Enter two consecutive years, such as 2026–2027.");
        }
        payload.academic_year = `${year[1]}–${year[2]}`;
      }
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Check the record details.", 400);
    }

    const supabase = getSupabaseAdmin();
    const photo = form?.get("photo");
    if (photo instanceof File) {
      try {
        const key = await uploadBuildingPhoto(photo);
        if (!key) return fail("Choose a JPEG, PNG, or WebP photo up to 4 MB.", 400);
        payload.photo_key = key;
        payload.photo_is_concept = false;
      } catch {
        return fail("The photo could not be uploaded to R2. Try again.", 502);
      }
    }
    if (resource === "programs") {
      const normalize = (name: string) => name.trim().replace(/\s+/g, " ");
      const name = normalize(String(payload.college));
      const catalog = await loadCourseCatalog(true);
      const existing = catalog.find(({ college }) => college && normalize(college).toLowerCase() === name.toLowerCase());
      if (existing?.college) {
        payload.college = existing.college;
      } else if (!recordId && body.createCollege === true) {
        payload.college = name;
      } else {
        return fail("Choose a college from the existing degree catalog.", 400);
      }
    }

    const directory = supabase.from(config.table);
    const query = resource === "profile"
      ? directory.upsert({ ...payload, id: "jdjs" }, { onConflict: "id" })
      : recordId ? directory.update(payload).eq("id", recordId) : directory.insert(payload);
    const { data, error } = await query.select(directoryColumns(resource)).maybeSingle<SchoolRecord>();
    if (error) throw error;
    if (!data) return fail("This record no longer exists. Refresh the directory and try again.", 404);
    return NextResponse.json({ record: resource === "buildings" ? buildingWithPhoto(data) : data },
      { status: recordId ? 200 : 201, headers: noStore });
  } catch (error) {
    return databaseFailure(error, resource);
  }
}
