export type ClubEvent = {
  id: string;
  name: string;
  club_name: string | null;
  category: string | null;
  event_date: string | null;
  start_time: string | null;
  end_time: string | null;
  venue: string | null;
  target_participants: number | null;
  status: string | null;
  review_status: string | null;
};

export type ClubEventFeed = {
  events: ClubEvent[];
  totalEvents: number;
  upcomingDates: number;
  totalClubs: number;
  matches: number;
  pageSize: number;
};

export type ClubAnalytics = {
  eventCount: number;
  clubCount: number;
  participantTarget: number;
  eventsWithTarget: number;
  months: { month: string; count: number }[];
  undatedCount: number;
  reviews: { label: string; count: number }[];
  categories: { label: string; count: number }[];
};
