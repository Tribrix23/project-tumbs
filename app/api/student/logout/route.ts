import { NextResponse } from "next/server";
import { clearStudentSession } from "@/lib/student-session";

export async function POST() {
  const response = NextResponse.json({ success: true });
  clearStudentSession(response);
  return response;
}
