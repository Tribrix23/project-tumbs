export const CLASS_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const CLASS_TIME_ZONE = "Philippine Time (UTC+8)";
export const APPROVED_COURSE_REVIEW = "Verified & Approved";

export type ClassRoom = { id: string; code: string; name: string; building: string; capacity: number };
export type ClassMeeting = { day: number; start: string; end: string };
export type ClassSchedulePlan = {
  room_ids: string[];
  seat_limit: number;
  meetings: ClassMeeting[];
  assignments: Record<string, string>;
  updated_at: string;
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
