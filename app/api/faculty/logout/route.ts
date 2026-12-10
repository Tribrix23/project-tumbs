import { NextResponse } from "next/server";
import { clearFacultySession } from "@/lib/faculty-session";

export function POST() {
  const response = NextResponse.json({ ok: true });
  clearFacultySession(response);
  return response;
}
