import type { SupabaseClient } from "@supabase/supabase-js";

export const CLASS_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const CLASS_TIME_ZONE = "Philippine Time (UTC+8)";
export const APPROVED_COURSE_REVIEW = "Verified & Approved";

export type ClassRoom = { id: string; code: string; name: string; building: string; capacity: number };
export type ClassMeeting = { day: number; start: string; end: string };
export type ClassSchedulePlan = {
  room_ids: string[];
  seat_limit: number;
  assignments: Record<string, string>;
};
export type ClassApplicant = { id: string; name: string; accepted: boolean };
export type ClassScheduleData = {
  course: string | null;
  rooms: ClassRoom[];
  plan: ClassSchedulePlan | null;
  applicants: ClassApplicant[];
  scheduleUnavailable?: string;
};

export function roomCapacity(rooms: ClassRoom[], roomIds: string[]) {
  return rooms.reduce((total, room) => total + (roomIds.includes(room.id) ? room.capacity : 0), 0);
}

// Approval flags alone are insufficient: a submitted credential row must exist.
// Test accounts stay out even if an older seed marked them approved.
export function approvedCourseApplicants(supabase: SupabaseClient, courseName?: string) {
  const query = supabase.from("applicants")
    .select("id,first_name,middle_name,last_name,chosen_course,applicant_credentials!inner(applicant_id)")
    .eq("is_active", true).eq("credentials_submitted", true)
    .eq("course_review_status", APPROVED_COURSE_REVIEW).neq("status", "Disqualified")
    .eq("applicant_credentials.status", "Submitted")
    .not("applicant_credentials.metadata", "cs", '{"synthetic":true}')
    .not("id", "like", "MOCK-%").not("email", "like", "bscs.mock.%@example.test");
  return courseName ? query.eq("chosen_course", courseName) : query;
}
