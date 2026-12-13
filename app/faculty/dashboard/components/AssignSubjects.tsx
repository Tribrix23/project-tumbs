"use client";

import { useEffect, useMemo, useState } from "react";
import {
  SUBJECT_DAYS,
  parseDays,
  type AssignSubjectsData,
  type SubjectAssignmentRecord,
} from "@/lib/assign-subjects";

const field =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-offset-2 focus-visible:outline-[#d4a037] disabled:bg-slate-100";
const primary =
  "min-h-11 rounded-lg bg-[#132337] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244a70] active:scale-[0.98] disabled:opacity-50 cursor-pointer";
const secondary =
  "min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#132337] hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 cursor-pointer";

type DraftState = {
  id: string | null;
  subjectCode: string;
  subjectTitle: string;
  units: string;
  yearLevel: string;
  sectionName: string;
  professorId: string;
  days: string;
  startTime: string;
  endTime: string;
  room: string;
};

const emptyDraft = (professorId = ""): DraftState => ({
  id: null,
  subjectCode: "",
  subjectTitle: "",
  units: "3",
  yearLevel: "1",
  sectionName: "",
  professorId,
  days: "",
  startTime: "",
  endTime: "",
  room: "",
});

export function AssignSubjects() {
  const [data, setData] = useState<AssignSubjectsData>();
  const [period, setPeriod] = useState("");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<DraftState>(() => emptyDraft());
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const query = period ? `?periodId=${encodeURIComponent(period)}` : "";
        const response = await fetch(`/api/faculty/assign-subjects${query}`, {
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not load subject assignments.");
        if (controller.signal.aborted) return;
        const next = payload as AssignSubjectsData;
        setData(next);
        setDraft((current) => ({
          ...current,
          professorId:
            current.professorId && next.professors.some((p) => p.id === current.professorId)
              ? current.professorId
              : next.professors[0]?.id ?? "",
        }));
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load subject assignments.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [period, reload]);

  const activePeriod = data?.periods.find((p) => p.id === data.periodId) ?? null;
  const isClosed = activePeriod?.status === "Closed";
  const readOnly = busy || !data || !!data.setupRequired || isClosed;

  const selectedProfessor = useMemo(
    () => data?.professors.find((p) => p.id === draft.professorId) ?? null,
    [data?.professors, draft.professorId]
  );

  const visibleAssignments = useMemo(() => {
    const list = data?.assignments ?? [];
    const term = search.trim().toLowerCase();
    if (!term) return list;
    return list.filter(
      (item) =>
        item.subject_code.toLowerCase().includes(term) ||
        item.subject_title.toLowerCase().includes(term) ||
        item.section_name.toLowerCase().includes(term) ||
        (item.professor?.full_name.toLowerCase().includes(term) ?? false) ||
        (item.professor?.standing.toLowerCase().includes(term) ?? false)
    );
  }, [data?.assignments, search]);

  const totalAssignedUnits = useMemo(
    () => (data?.assignments ?? []).reduce((sum, item) => sum + Number(item.units || 0), 0),
    [data?.assignments]
  );

  function toggleDay(day: string) {
    const current = parseDays(draft.days);
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : SUBJECT_DAYS.filter((d) => current.includes(d) || d === day);
    setDraft((prev) => ({ ...prev, days: next.join(", ") }));
  }

  function startEdit(item: SubjectAssignmentRecord) {
    setError("");
    setNotice("");
    setDraft({
      id: item.id,
      subjectCode: item.subject_code,
      subjectTitle: item.subject_title,
      units: String(item.units),
      yearLevel: String(item.year_level),
      sectionName: item.section_name,
      professorId: item.professor_id,
      days: item.days,
      startTime: item.start_time,
      endTime: item.end_time,
      room: item.room,
    });
  }

  function resetDraft() {
    setDraft(emptyDraft(data?.professors[0]?.id ?? ""));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (readOnly || !data?.periodId) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const isEdit = !!draft.id;
      const response = await fetch("/api/faculty/assign-subjects", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: draft.id,
          periodId: data.periodId,
          professorId: draft.professorId,
          subjectCode: draft.subjectCode,
          subjectTitle: draft.subjectTitle,
          units: Number(draft.units),
          yearLevel: Number(draft.yearLevel),
          sectionName: draft.sectionName,
          days: draft.days,
          startTime: draft.startTime,
          endTime: draft.endTime,
          room: draft.room,
        }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not save subject assignment.");

      setNotice(isEdit ? "Subject assignment updated." : "Subject assigned to professor.");
      resetDraft();
      setReload((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save subject assignment.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: SubjectAssignmentRecord) {
    if (readOnly) return;
    if (!window.confirm(`Remove ${item.subject_code} (${item.subject_title})?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/faculty/assign-subjects?id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" }
      );
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not remove subject assignment.");
      if (draft.id === item.id) resetDraft();
      setNotice("Subject assignment removed.");
      setReload((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove subject assignment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="rounded-2xl border border-[#132337]/12 bg-white p-5 sm:p-6 space-y-6"
      aria-labelledby="assign-subjects-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="assign-subjects-heading" className="font-serif text-2xl font-semibold text-[#132337]">
            Assign Subjects
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Assign subjects, unit loads, schedules, and department professors for{" "}
            <span className="font-medium text-[#132337]">
              {data?.course.name ?? "your course"}
            </span>
            {data?.course.college ? ` · ${data.course.college}` : ""}.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="rounded-full bg-slate-100 px-3 py-1.5 font-medium text-[#132337]">
            {data?.assignments.length ?? 0} subjects · {totalAssignedUnits} total units
          </span>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
          <button
            type="button"
            className="ml-3 underline cursor-pointer"
            onClick={() => {
              setError("");
              setReload((v) => v + 1);
            }}
          >
            Reload
          </button>
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          {notice}
        </p>
      )}

      {data?.setupRequired && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Database setup is required for Assign Subjects. Ask your administrator to run{" "}
          <code className="font-mono text-xs">supabase/migrations/036_professors_and_subject_assignments.sql</code>{" "}
          in Supabase SQL Editor to create the <code className="font-mono text-xs">professors</code> and{" "}
          <code className="font-mono text-xs">subject_assignments</code> tables.
        </div>
      )}

      {isClosed && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          This academic term is closed. Subject assignments are read-only.
        </p>
      )}

      <div className="grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium text-[#132337]">
          Academic term
          <select
            className={field}
            value={data?.periodId ?? ""}
            disabled={busy || !data}
            onChange={(event) => {
              setError("");
              setNotice("");
              setPeriod(event.target.value);
            }}
          >
            <option value="" disabled>
              Select an academic term
            </option>
            {data?.periods.map((item) => (
              <option key={item.id} value={item.id}>
                {item.academic_year} · {item.term} ({item.status})
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-sm font-medium text-[#132337]">
          Search assigned subjects or professors
          <input
            type="text"
            className={field}
            placeholder="Filter by subject code, title, section, or professor…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      {!data && !error && (
        <p role="status" className="text-sm text-slate-600">
          Loading department professors and subject assignments…
        </p>
      )}

      {data && !data.setupRequired && (
        <>
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[#132337]">
                {draft.id ? "Edit Subject Assignment" : "Assign New Subject"}
              </h3>
              {draft.id && (
                <button type="button" className={secondary} onClick={resetDraft}>
                  Cancel Edit
                </button>
              )}
            </div>

            <fieldset disabled={readOnly} className="grid gap-4 disabled:opacity-60">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="grid gap-1 text-sm font-medium text-[#132337]">
                  Subject Code
                  <input
                    type="text"
                    required
                    maxLength={40}
                    placeholder="e.g. CS 101"
                    className={field}
                    value={draft.subjectCode}
                    onChange={(e) => setDraft((p) => ({ ...p, subjectCode: e.target.value }))}
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium text-[#132337] sm:col-span-2">
                  Subject Title
                  <input
                    type="text"
                    required
                    maxLength={200}
                    placeholder="e.g. Introduction to Computing"
                    className={field}
                    value={draft.subjectTitle}
                    onChange={(e) => setDraft((p) => ({ ...p, subjectTitle: e.target.value }))}
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium text-[#132337]">
                  Units
                  <input
                    type="number"
                    required
                    min={0.5}
                    max={12}
                    step={0.5}
                    className={field}
                    value={draft.units}
                    onChange={(e) => setDraft((p) => ({ ...p, units: e.target.value }))}
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <label className="grid gap-1 text-sm font-medium text-[#132337] sm:col-span-2">
                  Professor (Name · Standing · Unit Load)
                  <select
                    required
                    className={field}
                    value={draft.professorId}
                    onChange={(e) => setDraft((p) => ({ ...p, professorId: e.target.value }))}
                  >
                    <option value="" disabled>
                      Select a professor
                    </option>
                    {data.professors.map((prof) => (
                      <option key={prof.id} value={prof.id}>
                        {prof.full_name} — {prof.standing} ({prof.assigned_units}/{prof.max_units} units)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1 text-sm font-medium text-[#132337]">
                  Year Level
                  <select
                    className={field}
                    value={draft.yearLevel}
                    onChange={(e) => setDraft((p) => ({ ...p, yearLevel: e.target.value }))}
                  >
                    {[1, 2, 3, 4, 5, 6].map((yr) => (
                      <option key={yr} value={yr}>
                        Year {yr}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="grid gap-1 text-sm font-medium text-[#132337]">
                  Section (optional)
                  <input
                    type="text"
                    list="assign-subjects-sections"
                    maxLength={60}
                    placeholder="e.g. BSCS-1A"
                    className={field}
                    value={draft.sectionName}
                    onChange={(e) => setDraft((p) => ({ ...p, sectionName: e.target.value }))}
                  />
                  <datalist id="assign-subjects-sections">
                    {data.sections.map((sec) => (
                      <option key={sec} value={sec} />
                    ))}
                  </datalist>
                </label>
              </div>

              {selectedProfessor && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-700">
                  <span className="font-semibold text-[#132337]">{selectedProfessor.full_name}</span>
                  <span className="rounded bg-[#132337]/10 px-2 py-0.5 font-medium text-[#132337]">
                    {selectedProfessor.standing}
                  </span>
                  <span>{selectedProfessor.department}</span>
                  <span className="ml-auto font-medium">
                    Current load: {selectedProfessor.assigned_units} / {selectedProfessor.max_units} units
                  </span>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 items-end">
                <div className="grid gap-1 text-sm font-medium text-[#132337] sm:col-span-2">
                  <span>Schedule Days (optional)</span>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {SUBJECT_DAYS.map((day) => {
                      const active = parseDays(draft.days).includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDay(day)}
                          className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? "bg-[#132337] text-white"
                              : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="grid gap-1 text-sm font-medium text-[#132337]">
                  Start Time
                  <input
                    type="time"
                    className={field}
                    value={draft.startTime}
                    onChange={(e) => setDraft((p) => ({ ...p, startTime: e.target.value }))}
                  />
                </label>

                <label className="grid gap-1 text-sm font-medium text-[#132337]">
                  End Time
                  <input
                    type="time"
                    className={field}
                    value={draft.endTime}
                    onChange={(e) => setDraft((p) => ({ ...p, endTime: e.target.value }))}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-4">
                <label className="grid gap-1 text-sm font-medium text-[#132337] w-full sm:w-64">
                  Room (optional)
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="e.g. FCS-301"
                    className={field}
                    value={draft.room}
                    onChange={(e) => setDraft((p) => ({ ...p, room: e.target.value }))}
                  />
                </label>

                <button type="submit" className={primary} disabled={readOnly || !data.professors.length}>
                  {busy ? "Saving…" : draft.id ? "Save Changes" : "Assign Subject"}
                </button>
              </div>
            </fieldset>
          </form>

          {/* Assigned Subjects Table */}
          <div className="space-y-3">
            <h3 className="text-base font-semibold text-[#132337]">Assigned Subjects</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Units</th>
                    <th className="px-4 py-3">Year &amp; Section</th>
                    <th className="px-4 py-3">Schedule &amp; Room</th>
                    <th className="px-4 py-3">Assigned Professor</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleAssignments.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#132337]">{item.subject_code}</div>
                        <div className="text-xs text-slate-600">{item.subject_title}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#132337]">{item.units}</td>
                      <td className="px-4 py-3 text-slate-700">
                        Year {item.year_level}
                        {item.section_name ? ` · ${item.section_name}` : ""}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {item.days || item.start_time ? (
                          <div>
                            {item.days || "TBA"}
                            {item.start_time && item.end_time
                              ? ` · ${item.start_time}–${item.end_time}`
                              : ""}
                          </div>
                        ) : (
                          <span>Schedule TBA</span>
                        )}
                        {item.room && <div className="text-slate-500">Room: {item.room}</div>}
                      </td>
                      <td className="px-4 py-3">
                        {item.professor ? (
                          <div>
                            <div className="font-medium text-[#132337]">
                              {item.professor.full_name}{" "}
                              <span className="ml-1 rounded bg-[#132337]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#132337]">
                                {item.professor.standing}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">{item.professor.department}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">Professor unavailable</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => startEdit(item)}
                          className="text-xs font-semibold text-[#132337] underline disabled:opacity-40 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => void handleDelete(item)}
                          className="text-xs font-semibold text-red-700 underline disabled:opacity-40 cursor-pointer"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!visibleAssignments.length && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                        No subjects assigned for this term yet. Use the form above to assign a subject and professor.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Department Professors Directory */}
          <details className="rounded-xl border border-slate-200">
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#132337]">
              Department Professors Directory ({data.professors.length})
            </summary>
            <div className="border-t border-slate-200 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Professor Name</th>
                    <th className="px-4 py-2.5">Standing</th>
                    <th className="px-4 py-2.5">Department</th>
                    <th className="px-4 py-2.5">Unit Load</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.professors.map((prof) => (
                    <tr key={prof.id}>
                      <td className="px-4 py-2.5 font-medium text-[#132337]">{prof.full_name}</td>
                      <td className="px-4 py-2.5">
                        <span className="rounded bg-[#132337]/10 px-2 py-0.5 text-xs font-semibold text-[#132337]">
                          {prof.standing}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{prof.department}</td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {prof.assigned_units} / {prof.max_units} units
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
