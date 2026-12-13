import { NextResponse } from "next/server";
import { clearApplicantScheduleSession, getApplicantScheduleIdentity } from "@/lib/applicant-schedule-session";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { approvedCourseApplicants, type ClassMeeting } from "@/lib/class-schedule";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const applicant = await getApplicantScheduleIdentity();
    if (!applicant) return NextResponse.json({ error: "Sign in again to view your class schedule." }, { status: 401, headers });
    if (applicant.disqualified) return NextResponse.json({ accepted: false }, { headers });
    const supabase = getSupabaseAdmin();
    const { data: approved, error: approvalError } = await approvedCourseApplicants(supabase).eq("id", applicant.id).maybeSingle();
    if (approvalError) throw approvalError;
    if (!approved?.chosen_course) return NextResponse.json({ accepted: false }, { headers });
    const { data: program, error: courseError } = await supabase.from("courses").select("id,name")
      .eq("name", approved.chosen_course).maybeSingle();
    if (courseError) throw courseError;
    if (!program) return NextResponse.json({ accepted: false }, { headers });
    const course = program.name;

    const { data: plan, error: planError } = await supabase.from("course_class_schedules")
      .select("meetings,assignments").eq("course_id", program.id).maybeSingle()
      .overrideTypes<{ meetings: ClassMeeting[]; assignments: Record<string, string> }, { merge: false }>();
    if (planError) throw planError;
    const roomId = plan && Object.hasOwn(plan.assignments, applicant.id) ? plan.assignments[applicant.id] : null;
    if (!roomId) return NextResponse.json({ accepted: true, course, schedule: null }, { headers });

    const { data: room, error: roomError } = await supabase.from("school_rooms")
      .select("code,name,school_buildings!inner(name,is_active)")
      .eq("id", roomId).eq("is_active", true).eq("school_buildings.is_active", true).maybeSingle()
      .overrideTypes<{ code: string; name: string; school_buildings: { name: string } }, { merge: false }>();
    if (roomError) throw roomError;
    const schedule = room && plan ? {
      meetings: plan.meetings,
      room: { code: room.code, name: room.name, building: room.school_buildings.name },
    } : null;
    return NextResponse.json({ accepted: true, course, schedule }, { headers });
  } catch {
    return NextResponse.json({ error: "Your class schedule is currently unavailable. Try again later." }, { status: 503, headers });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true }, { headers });
  clearApplicantScheduleSession(response);
  return response;
}
