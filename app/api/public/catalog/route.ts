import { NextResponse } from "next/server";
import { loadCourseCatalog } from "@/lib/course-catalog";

// The published degree catalog is available to public pages on other origins.
const publicHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Cache-Control": "no-store",
};

export async function GET() {
  try {
    const courses = (await loadCourseCatalog())
      .map(({ id, name, college }) => ({ id, name, college: college?.trim() || null }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    const colleges = [...new Set(courses.flatMap(({ college }) => college ? [college] : []))]
      .sort((a, b) => a.localeCompare(b));

    return NextResponse.json({ colleges, courses }, { headers: publicHeaders });
  } catch {
    return NextResponse.json(
      { error: "The degree catalog is temporarily unavailable.", code: "CATALOG_UNAVAILABLE" },
      { status: 503, headers: publicHeaders },
    );
  }
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: { ...publicHeaders, "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS" },
  });
}
