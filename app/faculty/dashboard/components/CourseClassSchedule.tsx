"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CLASS_DAYS, CLASS_TIME_ZONE, roomCapacity, type ClassApplicant, type ClassMeeting, type ClassScheduleData } from "@/lib/class-schedule";

const endpoint = "/api/faculty/class-schedule";
const panel = "rounded-2xl border border-[#132337]/12 bg-white p-5 sm:p-6";
const input = "h-10 min-w-0 w-full rounded-lg border border-[#132337]/20 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] disabled:bg-slate-100";
const secondary = "shrink-0 cursor-pointer rounded-lg border border-[#132337]/20 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50";
const emptyMeeting: ClassMeeting = { day: 1, start: "08:00", end: "09:30" };

export function CourseClassSchedule() {
  const [data, setData] = useState<ClassScheduleData>();
  const [selected, setSelected] = useState<string[]>([]);
  const [limit, setLimit] = useState("");
  const [meetings, setMeetings] = useState<ClassMeeting[]>([emptyMeeting]);
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [roomSearch, setRoomSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Could not load the class schedule.");
        if (controller.signal.aborted) return;
        const schedule = payload as ClassScheduleData;
        setData(schedule);
        setSelected(schedule.plan?.room_ids ?? []);
        setLimit(schedule.plan ? String(schedule.plan.seat_limit) : "");
        setMeetings(schedule.plan?.meetings ?? [emptyMeeting]);
        setAssignments(schedule.plan?.assignments ?? {});
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load the class schedule.");
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);

  const rooms = data?.rooms ?? [];
  const applicants = data?.applicants ?? [];
  const chosenRooms = rooms.filter((room) => selected.includes(room.id));
  const maxSeats = roomCapacity(rooms, selected);
  const seatLimit = Number(limit);
  const validLimit = Number.isInteger(seatLimit) && seatLimit > 0 && seatLimit <= maxSeats;
  const assigned = Object.entries(assignments);
  const acceptedIds = new Set(applicants.filter((applicant) => applicant.accepted).map((applicant) => applicant.id));
  const invalidAssignments = assigned.filter(([id, roomId]) => !acceptedIds.has(id) || !chosenRooms.some((room) => room.id === roomId));
  const counts = new Map<string, number>();
  for (const [, room] of assigned) counts.set(room, (counts.get(room) ?? 0) + 1);
  const roomsOverCapacity = chosenRooms.some((room) => (counts.get(room.id) ?? 0) > room.capacity);
  const rosterValid = assigned.length <= seatLimit && !invalidAssignments.length && !roomsOverCapacity;
  const roomsValid = chosenRooms.length === selected.length && validLimit;

  function toggleRoom(id: string, checked: boolean) {
    setSelected((current) => checked ? [...current, id] : current.filter((room) => room !== id));
    if (!checked) setAssignments((current) => Object.fromEntries(Object.entries(current).filter(([, room]) => room !== id)));
  }

  async function request(method: "POST" | "PUT", payload: object) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save the class schedule.");
      return true;
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not save the class schedule.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function accept(applicant: ClassApplicant) {
    if (!window.confirm(`Accept ${applicant.name} into ${data?.course}?`)) return;
    if (await request("POST", { applicantId: applicant.id })) {
      setData((current) => current && ({
        ...current,
        applicants: current.applicants.map((entry) => entry.id === applicant.id ? { ...entry, accepted: true } : entry),
      }));
      setNotice(`${applicant.name} accepted. You can now assign their room.`);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (data?.scheduleUnavailable || !roomsValid || !rosterValid || busy) return;
    if (await request("PUT", { roomIds: selected, seatLimit, meetings, assignments })) {
      setNotice("Class schedule saved and available to assigned students.");
    }
  }

  function updateMeeting(index: number, changes: Partial<ClassMeeting>) {
    setMeetings((entries) => entries.map((meeting, i) => i === index ? { ...meeting, ...changes } : meeting));
  }

  return (
    <section className={panel} aria-labelledby="class-schedule-heading">
      <h2 id="class-schedule-heading" className="font-serif text-2xl font-semibold">Room Capacity &amp; Schedule</h2>
      <p className="mt-1 text-sm text-slate-600">{data?.course ?? "Schedule classes for accepted students."}</p>
      {data?.scheduleUnavailable && <div role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
        <p>{data.scheduleUnavailable} You can still review room capacities below.</p>
        <button type="button" className="mt-2 cursor-pointer underline" onClick={() => setRevision((value) => value + 1)}>Reload</button>
      </div>}
      {notice && <p role="status" className="mt-4 text-sm font-medium text-emerald-800">{notice}</p>}
      {error && <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
        <p>{error}</p>
        {!data && <button type="button" className="mt-2 underline" onClick={() => { setError(""); setRevision((value) => value + 1); }}>Retry</button>}
      </div>}
      {!data && !error && <p role="status" className="mt-4 text-sm text-slate-600">Loading rooms and students…</p>}
      {data && <form onSubmit={save} onChange={() => setNotice("")} className="mt-5 space-y-6">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_18rem]">
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            <legend className="mb-2 font-semibold">1. Choose rooms</legend>
            <input type="search" aria-label="Search rooms" placeholder="Search by room, code, or building" value={roomSearch}
              onChange={(event) => setRoomSearch(event.target.value)} className={input} />
            <div role="region" aria-label="Available classrooms" tabIndex={0}
              className="max-h-60 overflow-auto overscroll-contain rounded-lg border border-slate-200 focus-visible:outline-2">
              {rooms.filter((room) => `${room.name} ${room.code} ${room.building}`.toLowerCase().includes(roomSearch.trim().toLowerCase())).map((room) => (
                <label key={room.id} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2.5 text-sm hover:bg-slate-50">
                  <input type="checkbox" className="size-4 shrink-0 accent-[#244a70]" checked={selected.includes(room.id)}
                    onChange={(event) => toggleRoom(room.id, event.target.checked)} />
                  <span className="min-w-0 flex-1">{room.name}<span className="block text-xs text-slate-600">{room.code} · {room.building}</span></span>
                  <span className="shrink-0 text-xs text-slate-600">{counts.get(room.id) ?? 0}/{room.capacity} seats</span>
                </label>
              ))}
              {!rooms.length && <p className="p-3 text-sm text-slate-600">School Management has no active rooms with seating capacity.</p>}
            </div>
          </fieldset>
          <fieldset disabled={!maxSeats || busy} className="min-w-0 rounded-lg bg-slate-50 px-4 pb-4">
            <legend className="font-semibold">2. Set the class size</legend>
            <p id="class-total" className="my-3 text-sm text-slate-600" aria-live="polite">{maxSeats} seats across {chosenRooms.length} selected rooms</p>
            <label htmlFor="class-seat-limit" className="text-sm font-medium">Seat limit</label>
            <input id="class-seat-limit" type="number" min={1} max={maxSeats || undefined} step={1} required className={`${input} mt-1`}
              value={limit} onChange={(event) => setLimit(event.target.value)} aria-describedby="class-total" />
            {limit && !validLimit && <p className="mt-2 text-sm text-red-800">The seat limit must be within the selected rooms’ capacity.</p>}
          </fieldset>
        </div>
        {chosenRooms.length < selected.length && <button type="button" className={secondary} disabled={busy} onClick={() => {
          setSelected(chosenRooms.map((room) => room.id));
          setAssignments(Object.fromEntries(assigned.filter(([, room]) => chosenRooms.some((choice) => choice.id === room))));
        }}>Remove unavailable rooms</button>}
        {!data.scheduleUnavailable && <>
        <fieldset disabled={busy} className="space-y-2 border-t border-slate-200 pt-2">
          <legend className="pr-2 font-semibold">3. Weekly class schedule</legend>
          <p className="text-xs text-slate-600">{CLASS_TIME_ZONE} · The selected rooms share these meeting times.</p>
          {meetings.map((meeting, index) => <div key={index} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <label className="col-span-2 grid gap-1 text-xs sm:col-span-1">Day
              <select aria-label={`Day for meeting ${index + 1}`} className={input} value={meeting.day}
                onChange={(event) => updateMeeting(index, { day: Number(event.target.value) })}>
                {CLASS_DAYS.map((day, dayIndex) => <option key={day} value={dayIndex + 1}>{day}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-xs">Start
              <input aria-label={`Start time for meeting ${index + 1}`} type="time" required className={input}
                value={meeting.start} onChange={(event) => updateMeeting(index, { start: event.target.value })} />
            </label>
            <label className="grid gap-1 text-xs">End
              <input aria-label={`End time for meeting ${index + 1}`} type="time" required className={input}
                value={meeting.end} onChange={(event) => updateMeeting(index, { end: event.target.value })} />
            </label>
            <button type="button" className={secondary} disabled={meetings.length === 1}
              aria-label={`Remove meeting ${index + 1}`}
              onClick={() => setMeetings((entries) => entries.filter((_, i) => i !== index))}>Remove</button>
          </div>)}
          <button type="button" className={secondary} onClick={() => setMeetings((entries) => [...entries, emptyMeeting])}>Add meeting</button>
        </fieldset>
        <fieldset disabled={busy} className="space-y-3 border-t border-slate-200 pt-2">
          <legend className="pr-2 font-semibold">4. Accept and assign students</legend>
          <p className="text-sm text-slate-600">{assigned.length} assigned · {applicants.filter((applicant) => applicant.accepted).length} accepted</p>
          <input type="search" aria-label="Search students" placeholder="Search students by name" className={input}
            value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} />
          <div role="region" aria-label="Program students" tabIndex={0} className="max-h-72 overflow-auto overscroll-contain rounded-lg border border-slate-200 focus-visible:outline-2">
            <ul className="divide-y divide-slate-200">
              {applicants.filter((applicant) => applicant.name.toLowerCase().includes(studentSearch.trim().toLowerCase())).map((applicant) => (
                <li key={applicant.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 font-medium">{applicant.name}
                    <span className="block text-xs font-normal text-slate-600">{applicant.accepted ? "Accepted" : "Documents approved"}</span>
                  </span>
                  {applicant.accepted ? (
                    <select aria-label={`Room for ${applicant.name}`} className={`${input} sm:max-w-64`} disabled={!validLimit}
                      value={assignments[applicant.id] ?? ""} onChange={(event) => {
                        const room = event.target.value;
                        setAssignments((current) => {
                          const next = { ...current };
                          if (room) next[applicant.id] = room;
                          else delete next[applicant.id];
                          return next;
                        });
                      }}>
                      <option value="">Unassigned</option>
                      {chosenRooms.map((room) => <option key={room.id} value={room.id}>{room.code} · {room.name}</option>)}
                    </select>
                  ) : <button type="button" className={secondary} onClick={() => void accept(applicant)}>Accept student</button>}
                </li>
              ))}
            </ul>
            {!applicants.length && <p className="p-3 text-sm text-slate-600">No applicants with approved documents for this program.</p>}
          </div>
          {invalidAssignments.length > 0 && <button type="button" className={secondary} onClick={() => {
            const invalidIds = new Set(invalidAssignments.map(([id]) => id));
            setAssignments(Object.fromEntries(assigned.filter(([id]) => !invalidIds.has(id))));
          }}>Clear unavailable assignments</button>}
          {!rosterValid && <p className="text-sm text-red-800">Check the seat limit and the number of students assigned to each room.</p>}
        </fieldset>
        <button type="submit" disabled={!roomsValid || !rosterValid || busy}
          className="rounded-lg bg-[#132337] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#244a70] disabled:opacity-50">
          {busy ? "Saving…" : "Save class schedule"}
        </button>
        </>}
      </form>}
    </section>
  );
}
