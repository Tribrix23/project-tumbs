"use client";

import { useEffect, useState, type FormEvent } from "react";
import { generateSections, validateSections, type SectionData, type StudentSection } from "@/lib/student-sections";

const endpoint = "/api/faculty/student-sections";
const field = "mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[#d4a037] disabled:bg-slate-100";
const secondary = "min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50";
const primary = "min-h-11 rounded-lg bg-[#132337] px-4 py-2 text-sm font-semibold text-white hover:bg-[#244a70] disabled:opacity-50";

export function StudentSections() {
  const [data, setData] = useState<SectionData>();
  const [sections, setSections] = useState<StudentSection[]>([]);
  const [saved, setSaved] = useState("[]");
  const [period, setPeriod] = useState("");
  const [reload, setReload] = useState(0);
  const [mode, setMode] = useState<"manual" | "auto" | null>(null);
  const [name, setName] = useState("");
  const [year, setYear] = useState(1);
  const [capacity, setCapacity] = useState("40");
  const [room, setRoom] = useState("");
  const [prefix, setPrefix] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint + (period ? `?periodId=${encodeURIComponent(period)}` : ""), { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not load student sections.");
        if (controller.signal.aborted) return;
        const result = payload as SectionData;
        setData(result); setSections(result.sections); setSaved(JSON.stringify(result.sections));
        setPrefix(result.course.id.replace(/^CRS-/i, "").slice(0, 20));
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load student sections."); }
    }
    void load();
    return () => controller.abort();
  }, [period, reload]);

  const dirty = JSON.stringify(sections) !== saved;
  const activePeriod = data?.periods.find(item => item.id === data.periodId);
  const readOnly = !data?.periodId || activePeriod?.status === "Closed" || busy;
  const assigned = new Set(sections.flatMap(section => section.studentIds));
  const students = data?.students ?? [];
  const remaining = students.filter(student => !assigned.has(student.id));
  const issue = validateSections(sections, students, data?.rooms);
  const studentNames = new Map(students.map(student => [student.id, student.name]));

  function update(next: StudentSection[]) { setSections(next); setNotice(""); setError(""); }
  function changeTerm(value: string) {
    if (dirty && !window.confirm("Discard the unsaved section changes and switch terms?")) return;
    setData(undefined); setError(""); setNotice(""); setMode(null); setPeriod(value);
  }
  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || readOnly) return;
    try {
      if (mode === "auto") {
        const next = generateSections(sections, students, Number(capacity), prefix, () => crypto.randomUUID());
        const created = next.length - sections.length;
        const newlyAssigned = next.reduce((total, section) => total + section.studentIds.length, 0) - assigned.size;
        update(next);
        setNotice(`${created} new section${created === 1 ? "" : "s"} and ${newlyAssigned} new assignment${newlyAssigned === 1 ? "" : "s"} prepared. Review below, then save.`);
      } else {
        const next = [...sections, { id: crypto.randomUUID(), name: name.trim(), yearLevel: year, capacity: Number(capacity), roomId: room || null, studentIds: [] }];
        const problem = validateSections(next, students, data.rooms);
        if (problem) throw new Error(problem);
        update(next); setName(""); setNotice("Section added to your draft. Assign students below, then save.");
      }
      setMode(null);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not prepare sections."); }
  }
  async function save() {
    if (!data || readOnly || issue || !dirty) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ periodId: data.periodId, revision: data.revision, sections }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save student sections.");
      setData({ ...data, sections, revision: result.revision }); setSaved(JSON.stringify(sections)); setNotice("Student sections and assignments saved.");
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save student sections."); }
    finally { setBusy(false); }
  }

  return <section aria-labelledby="student-sections-heading" className="rounded-2xl border border-[#132337]/12 bg-white p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h2 id="student-sections-heading" className="font-serif text-2xl font-semibold">Student Sections</h2><p className="mt-1 text-sm text-slate-600">{data?.course.name ?? "Manage your course’s sections and student assignments."}</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={!data || readOnly} aria-expanded={mode === "manual"} onClick={() => { setMode(mode === "manual" ? null : "manual"); setError(""); }}>Add section</button><button type="button" className={primary} disabled={!data || readOnly || !remaining.length} aria-expanded={mode === "auto"} onClick={() => { setMode(mode === "auto" ? null : "auto"); setError(""); }}>Auto-create sections</button></div>
    </div>
    {error && <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}<button className="ml-3 underline" type="button" disabled={busy} onClick={() => { if (!dirty || window.confirm("Reload and discard unsaved changes?")) { setError(""); setData(undefined); setReload(value => value + 1); } }}>Reload</button></div>}
    {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    {!data && !error && <p role="status" className="mt-6 text-sm text-slate-600">Loading academic terms and accepted students…</p>}
    {data && <>
      <div className="mt-5 flex flex-wrap items-end gap-4 border-t border-slate-200 pt-5">
        <label className="min-w-0 flex-1 text-sm font-medium">Academic term<select className={field} value={data.periodId ?? ""} disabled={busy} onChange={event => changeTerm(event.target.value)}><option value="" disabled>Select an academic term</option>{data.periods.map(item => <option key={item.id} value={item.id}>{item.academic_year} · {item.term} ({item.status})</option>)}</select></label>
        <div className="flex flex-wrap gap-4 py-2 text-sm text-slate-600"><span><strong className="text-[#132337]">{sections.length}</strong> sections</span><span><strong className="text-[#132337]">{students.filter(student => assigned.has(student.id)).length}</strong> assigned</span><span><strong className="text-[#132337]">{remaining.length}</strong> unassigned</span></div>
      </div>
      {!data.periods.length && <p className="mt-4 text-sm text-amber-900">Add an academic term in School Management before creating sections.</p>}
      {activePeriod?.status === "Closed" && <p className="mt-4 text-sm text-amber-900">This term is closed. Its sections are read-only.</p>}
      {data.setupRequired && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Section storage is not configured yet. You can prepare a draft, but saving requires the Student Sections database setup.</p>}
      {mode && <form onSubmit={preview} className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="font-semibold">{mode === "auto" ? "Preview automatic sectioning" : "Add a section manually"}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-600">{mode === "auto" ? `Group ${remaining.length} unassigned accepted incoming students into first-year sections. Existing assignments are preserved; available seats are filled before adding sections. New sections have no room until you choose one.` : "Create a named section with a seat limit. A room is optional; assigning a room does not reserve it or create a timetable."}</p>
        <fieldset disabled={readOnly} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">{mode === "auto" ? "Section prefix" : "Section name"}<input className={field} required maxLength={mode === "auto" ? 25 : 60} placeholder={mode === "auto" ? "BSCS" : "e.g. BSCS-1A"} value={mode === "auto" ? prefix : name} onChange={event => mode === "auto" ? setPrefix(event.target.value) : setName(event.target.value)} /></label>
          {mode === "manual" && <label className="text-sm font-medium">Year level<select className={field} value={year} onChange={event => setYear(Number(event.target.value))}>{[1, 2, 3, 4, 5, 6].map(value => <option key={value} value={value}>Year {value}</option>)}</select></label>}
          <label className="text-sm font-medium">{mode === "auto" ? "New section capacity" : "Section capacity"}<input className={field} required type="number" min={1} max={500} step={1} value={capacity} onChange={event => setCapacity(event.target.value)} /></label>
          {mode === "manual" && <label className="text-sm font-medium">Room (optional)<select className={field} value={room} onChange={event => setRoom(event.target.value)}><option value="">No room assigned</option>{data.rooms.map(item => <option key={item.id} value={item.id}>{item.code} · {item.capacity} seats</option>)}</select></label>}
        </fieldset>
        <div className="mt-4 flex flex-wrap gap-2"><button type="submit" className={primary} disabled={readOnly}>{mode === "auto" ? "Generate preview" : "Add to draft"}</button><button type="button" className={secondary} onClick={() => setMode(null)}>Cancel</button></div>
      </form>}
      {issue && <p role="alert" className="mt-4 text-sm text-red-800">{issue} Remove unavailable students or update section details before saving.</p>}
      {!sections.length ? <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center"><h3 className="font-semibold">No sections for this term</h3><p className="mt-2 text-sm text-slate-600">Add your first section manually, or generate a preview from the accepted student count.</p></div> : <div className="mt-6 grid gap-4 lg:grid-cols-2">{sections.map(section => <article key={section.id} className="min-w-0 rounded-xl border border-slate-200 p-4">
        <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{section.name}<span className="mt-1 block text-xs font-normal text-slate-600">Year {section.yearLevel} · {section.studentIds.length}/{section.capacity} students</span></h3><button type="button" className="min-h-11 px-2 text-xs font-semibold text-red-800 disabled:opacity-40" disabled={readOnly || !!section.studentIds.length} title={section.studentIds.length ? "Unassign students before removing this section" : undefined} onClick={() => update(sections.filter(item => item.id !== section.id))}>Remove</button></div>
        <fieldset disabled={readOnly} className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Capacity<input className={field} type="number" min={Math.max(1, section.studentIds.length)} max={500} step={1} value={section.capacity} onChange={event => update(sections.map(item => item.id === section.id ? { ...item, capacity: Number(event.target.value) } : item))} /></label><label className="text-xs font-medium">Room<select className={field} value={section.roomId ?? ""} onChange={event => update(sections.map(item => item.id === section.id ? { ...item, roomId: event.target.value || null } : item))}><option value="">No room assigned</option>{data.rooms.map(item => <option key={item.id} value={item.id}>{item.code} · {item.capacity} seats</option>)}</select></label></fieldset>
        <details className="mt-3 text-sm"><summary className="min-h-9 cursor-pointer py-2 text-slate-600">View {section.studentIds.length} assigned students</summary><ul className="max-h-48 overflow-auto">{section.studentIds.map(id => <li key={id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2"><span className={!studentNames.has(id) ? "text-red-800" : ""}>{studentNames.get(id) ?? `${id} · no longer eligible`}</span><button type="button" className="min-h-10 shrink-0 px-2 text-xs underline" disabled={readOnly} onClick={() => update(sections.map(item => item.id === section.id ? { ...item, studentIds: item.studentIds.filter(student => student !== id) } : item))}>Unassign</button></li>)}</ul></details>
      </article>)}</div>}
      <div className="mt-6 border-t border-slate-200 pt-5"><h3 className="font-semibold">Assign approved students</h3><p className="mt-1 text-sm leading-6 text-slate-600">Students whose course application is Verified &amp; Approved appear here. This admissions roster contains incoming first-year students; higher-year sections can be created empty.</p><input type="search" aria-label="Search approved students" className={`${field} mt-3 max-w-md`} placeholder="Search by student name or ID" value={search} onChange={event => setSearch(event.target.value)} />
        <ul className="mt-3 max-h-80 divide-y divide-slate-100 overflow-auto">{students.filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase())).map(student => {
          const current = sections.find(section => section.studentIds.includes(student.id));
          return <li key={student.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center"><span className="min-w-0 flex-1 text-sm font-medium">{student.name}<span className="block text-xs font-normal text-slate-500">{student.id}</span></span><select className={`${field} sm:max-w-56`} disabled={readOnly} aria-label={`Section for ${student.name}`} value={current?.id ?? ""} onChange={event => update(sections.map(section => ({ ...section, studentIds: section.id === event.target.value ? [...section.studentIds.filter(id => id !== student.id), student.id] : section.studentIds.filter(id => id !== student.id) })))}><option value="">Unassigned</option>{sections.filter(section => section.yearLevel === 1).map(section => <option key={section.id} value={section.id} disabled={section.id !== current?.id && section.studentIds.length >= section.capacity}>{section.name} · {section.studentIds.length}/{section.capacity}</option>)}</select></li>;
        })}</ul>
        {!students.length && <p className="mt-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">No accepted students with approved documents in this course yet. You can still create empty sections manually.</p>}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5"><p className="text-sm text-slate-600">{dirty ? "Unsaved changes · review your sections before saving." : "Your section plan is up to date."}</p><div className="flex gap-2"><button type="button" className={secondary} disabled={busy || !dirty} onClick={() => { setSections(data.sections); setNotice(""); setError(""); }}>Discard changes</button><button type="button" className={primary} disabled={readOnly || !!issue || !dirty || data.setupRequired} onClick={() => void save()}>{busy ? "Saving…" : "Save sections"}</button></div></div>
    </>}
  </section>;
}
