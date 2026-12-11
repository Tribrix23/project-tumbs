"use client";

import { useEffect, useState } from "react";
import { CLASS_DAYS, CLASS_TIME_ZONE, type ClassMeeting } from "@/lib/class-schedule";

type View = { accepted: false } | {
  accepted: true;
  course: string;
  schedule: { meetings: ClassMeeting[]; room: { code: string; name: string; building: string } } | null;
};

function timeLabel(value: string) {
  const [hour, minute] = value.split(":");
  const number = Number(hour);
  return `${number % 12 || 12}:${minute} ${number < 12 ? "AM" : "PM"}`;
}

export function ClassSchedule() {
  const [view, setView] = useState<View>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/portal/class-schedule", { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Could not load your schedule.");
        if (!controller.signal.aborted) setView(payload as View);
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load your schedule.");
      }
    }
    void load();
    return () => controller.abort();
  }, [retry]);

  return (
    <section className="mx-auto max-w-5xl rounded-2xl border border-[#132337]/12 bg-white p-5 sm:p-7" aria-labelledby="student-class-schedule">
      <h2 id="student-class-schedule" className="font-serif text-2xl font-semibold">Class Schedule</h2>
      {error ? <div role="alert" className="mt-4 space-y-2 text-sm text-slate-700">
        <p>{error}</p>
        <button type="button" className="font-semibold underline" onClick={() => { setError(""); setRetry((attempt) => attempt + 1); }}>Retry</button>
      </div> : !view ? <p className="mt-4 text-sm text-slate-600" role="status">Loading your schedule…</p>
        : !view.accepted ? <p className="mt-4 text-sm text-slate-600">Your class schedule will appear after your program accepts you and assigns you a room.</p>
        : <>
          <p className="mt-1 text-sm text-slate-600">Accepted into {view.course}</p>
          {!view.schedule ? <p className="mt-4 text-sm text-slate-600">Your room and weekly schedule are pending.</p> : (
            <div className="mt-5">
              <div className="rounded-lg bg-slate-50 p-4">
                <h3 className="font-semibold">{view.schedule.room.code} · {view.schedule.room.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{view.schedule.room.building}</p>
              </div>
              {view.schedule.meetings.length ? <>
                <p className="mt-4 text-xs text-slate-600">{CLASS_TIME_ZONE}</p>
                <ul className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {[...view.schedule.meetings].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start)).map((meeting) => (
                    <li key={`${meeting.day}-${meeting.start}`} className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm">
                      <span className="font-medium">{CLASS_DAYS[meeting.day - 1]}</span>
                      <span>{timeLabel(meeting.start)} – {timeLabel(meeting.end)}</span>
                    </li>
                  ))}
                </ul>
              </> : <p className="mt-4 text-sm text-slate-600">Class meeting times are pending.</p>}
            </div>
          )}
        </>}
    </section>
  );
}
