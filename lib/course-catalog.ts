import { getSupabaseAdmin } from "@/lib/supabase-admin";

const CATALOG_COLUMNS = "id,name,college,minimum_gpa,is_board_course,is_active";

interface CourseCatalogRow {
  id: string;
  name: string;
  college: string | null;
  minimum_gpa: number;
  is_board_course: boolean;
  is_active: boolean;
}

export async function loadCourseCatalog(includeHidden = false) {
  const supabase = getSupabaseAdmin();
  const courses: CourseCatalogRow[] = [];
  const pageSize = 250;

  for (let offset = 0; ; offset += pageSize) {
    const query = supabase.from("courses").select(CATALOG_COLUMNS);
    const filtered = includeHidden ? query : query.eq("is_active", true);
    const { data, error } = await filtered
      .order("created_at")
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    courses.push(...(data ?? []));
    if (!data || data.length < pageSize) return courses;
  }
}
