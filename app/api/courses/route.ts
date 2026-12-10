import { NextResponse } from "next/server";
import { loadCourseCatalog } from "@/lib/course-catalog";

export async function GET() {
  try {
    const courses = await loadCourseCatalog();
    return NextResponse.json(
      { courses },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load courses.",
      },
      { status: 500 }
    );
  }
}
