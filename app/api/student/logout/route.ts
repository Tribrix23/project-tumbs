import { NextResponse } from "next/server";
import { clearStudentSession } from "@/lib/student-session";

export async function POST() {
  const response = NextResponse.json({ success: true }, { headers: { "Cache-Control": "private, no-store" } });
  clearStudentSession(response);
  return response;
}
