"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { generateSections, removeSectionAndRedistribute, validateSections, type SectionData, type StudentSection } from "@/lib/student-sections";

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
  const [prefix, setPrefix] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [deadlineInput, setDeadlineInput] = useState("");
  const [savedDeadlineInput, setSavedDeadlineInput] = useState("");
  const [savingDeadline, setSavingDeadline] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [removal, setRemoval] = useState<{ name: string; count: number; sections: StudentSection[]; ready: boolean } | null>(null);
  const removalDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (removal && !removalDialog.current?.open) removalDialog.current?.showModal();
    if (!removal) removalDialog.current?.close();
  }, [removal]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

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
        if (result.requirementDeadline) {
          const d = new Date(result.requirementDeadline);
          if (!Number.isNaN(d.getTime())) {
            const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            setDeadlineInput(local);
            setSavedDeadlineInput(local);
          }
        }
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
  const issue = validateSections(sections, students);
  const studentNames = new Map(students.map(student => [student.id, student.name]));

  function update(next: StudentSection[]) { setSections(next); setRemoval(null); setNotice(""); setError(""); }
  function reviewRemoval(section: StudentSection) {
    try {
      const next = removeSectionAndRedistribute(sections, section.id, students);
      setError(""); setNotice("");
      setRemoval({ name: section.name, count: section.studentIds.length, sections: next, ready: section.studentIds.length === 0 });
    } catch (error) { setError(error instanceof Error ? error.message : "Could not redistribute this section’s students."); }
  }
  function changeTerm(value: string) {
    if (dirty && !window.confirm("Discard the unsaved section changes and switch terms?")) return;
    setData(undefined); setError(""); setNotice(""); setMode(null); setRemoval(null); setPeriod(value);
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
        const next = [...sections, { id: crypto.randomUUID(), name: name.trim(), yearLevel: year, capacity: Number(capacity), roomId: null, studentIds: [] }];
        const problem = validateSections(next, students);
        if (problem) throw new Error(problem);
        update(next); setName(""); setNotice("Section added to your draft. Assign students below, then save.");
      }
      setMode(null);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not prepare sections."); }
  }
  async function saveDeadline() {
    if (!deadlineInput || savingDeadline) return;
    setSavingDeadline(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requirementDeadline: new Date(deadlineInput).toISOString() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save requirement deadline.");
      setData(prev => prev ? { ...prev, requirementDeadline: result.requirementDeadline } : prev);
      setSavedDeadlineInput(deadlineInput);
      setNotice("Entrance requirements submission deadline saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save requirement deadline.");
    } finally {
      setSavingDeadline(false);
    }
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
    <dialog ref={removalDialog} aria-labelledby="remove-section-title" onCancel={() => setRemoval(null)} onClick={event => { if (event.target === event.currentTarget) setRemoval(null); }} className="m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-0 text-[#132337] shadow-xl backdrop:bg-slate-950/50">
      {removal && <div className="p-6">
      <div className="flex items-center justify-between gap-4"><h3 id="remove-section-title" className="text-lg font-semibold">Remove {removal.name}?</h3><button type="button" className="min-h-11 min-w-11 rounded-lg hover:bg-slate-100" aria-label="Cancel section removal" onClick={() => setRemoval(null)}>✕</button></div>
      <p className="mt-2 text-sm text-slate-700">{removal.count} student{removal.count === 1 ? "" : "s"} will move to the remaining sections for the same year level. Capacity increases, if needed, are shown below.</p>
      <ul className="my-3 space-y-1 text-sm">{removal.sections.filter(section => {
        const previous = sections.find(item => item.id === section.id);
        return previous && (previous.studentIds.length !== section.studentIds.length || previous.capacity !== section.capacity);
      }).map(section => <li key={section.id}><strong>{section.name}</strong>: {section.studentIds.length} students · capacity {sections.find(item => item.id === section.id)?.capacity} → {section.capacity}</li>)}</ul>
      <div className="mt-5 flex justify-end gap-3">{removal.count > 0 && <button type="button" className={removal.ready ? primary : secondary} aria-pressed={removal.ready} disabled={readOnly} onClick={() => setRemoval({ ...removal, ready: true })}>Redistribute</button>}<button type="button" className="min-h-11 rounded-lg bg-red-700 px-5 py-2 text-sm font-semibold text-white hover:bg-red-800 active:scale-[0.98] disabled:opacity-40" disabled={readOnly || !removal.ready} onClick={() => {
        update(removal.sections); setNotice(`${removal.name} removed from the draft and its students redistributed. Save sections to apply the changes.`);
      }}>Remove</button></div>
      </div>}
    </dialog>
    {!data && !error && (
      <div role="status" aria-label="Loading academic terms and accepted students" className="mt-5 space-y-6 border-t border-slate-200 pt-5 animate-pulse">
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-4 w-28 rounded bg-slate-200" />
            <div className="h-11 w-full rounded-lg bg-slate-200" />
          </div>
          <div className="flex gap-4 py-2">
            <div className="h-5 w-20 rounded bg-slate-200" />
            <div className="h-5 w-20 rounded bg-slate-200" />
            <div className="h-5 w-24 rounded bg-slate-200" />
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 p-8">
          <div className="mx-auto h-5 w-44 rounded bg-slate-200" />
          <div className="mx-auto mt-3 h-4 w-80 max-w-full rounded bg-slate-100" />
        </div>
        <div className="border-t border-slate-200 pt-5 space-y-3">
          <div className="h-5 w-44 rounded bg-slate-200" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
          <div className="h-11 w-full max-w-md rounded-lg bg-slate-200" />
          <div className="divide-y divide-slate-100 pt-1">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={`skeleton-${idx}`} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <div className="h-4 w-48 rounded bg-slate-200" />
                  <div className="h-3 w-32 rounded bg-slate-100" />
                </div>
                <div className="h-11 w-full rounded-lg bg-slate-200 sm:max-w-56" />
              </div>
            ))}
          </div>
        </div>
      </div>
    )}
    {data && <>
      <div className="mt-5 flex flex-wrap items-end gap-4 border-t border-slate-200 pt-5">
        <label className="min-w-0 flex-1 text-sm font-medium">Academic term<select className={field} value={data.periodId ?? ""} disabled={busy} onChange={event => changeTerm(event.target.value)}><option value="" disabled>Select an academic term</option>{data.periods.map(item => <option key={item.id} value={item.id}>{item.academic_year} · {item.term} ({item.status})</option>)}</select></label>
        <div className="flex flex-wrap gap-4 py-2 text-sm text-slate-600"><span><strong className="text-[#132337]">{sections.length}</strong> sections</span><span><strong className="text-[#132337]">{students.filter(student => assigned.has(student.id)).length}</strong> assigned</span><span><strong className="text-[#132337]">{remaining.length}</strong> unassigned</span></div>
      </div>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#132337]">Entrance Requirements Submission Deadline</p>
          <p className="mt-0.5 text-xs text-slate-600">
            Deadline for accepted students to submit X-Ray and Medical Certificate (automatically set if not configured).
            {data.requirementDeadline && (
              <span className="ml-1 font-medium text-[#132337]">
                Current: {new Date(data.requirementDeadline).toLocaleString("en-PH")}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <input
            type="datetime-local"
            aria-label="Entrance requirements submission deadline"
            className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-[#d4a037]"
            value={deadlineInput}
            onChange={e => setDeadlineInput(e.target.value)}
          />
          <button
            type="button"
            className={primary}
            disabled={!deadlineInput || deadlineInput === savedDeadlineInput || savingDeadline}
            onClick={() => void saveDeadline()}
          >
            {savingDeadline ? "Saving…" : "Save Deadline"}
          </button>
        </div>
      </div>
      {!data.periods.length && <p className="mt-4 text-sm text-amber-900">Add an academic term in School Management before creating sections.</p>}
      {activePeriod?.status === "Closed" && <p className="mt-4 text-sm text-amber-900">This term is closed. Its sections are read-only.</p>}
      {data.setupRequired && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Section storage is not configured yet. You can prepare a draft, but saving requires the Student Sections database setup.</p>}
      {mode && <form onSubmit={preview} className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <h3 className="font-semibold">{mode === "auto" ? "Preview automatic sectioning" : "Add a section manually"}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-600">{mode === "auto" ? `Group ${remaining.length} unassigned accepted incoming students into first-year sections. Existing assignments are preserved; available seats are filled before adding sections.` : "Create a named section with a year level and student capacity."}</p>
        <fieldset disabled={readOnly} className={`mt-4 grid gap-4 sm:grid-cols-2 ${mode === "manual" ? "lg:grid-cols-3" : ""}`}>
          <label className="text-sm font-medium">{mode === "auto" ? "Section prefix" : "Section name"}<input className={field} required maxLength={mode === "auto" ? 25 : 60} placeholder={mode === "auto" ? "BSCS" : "e.g. BSCS-1A"} value={mode === "auto" ? prefix : name} onChange={event => mode === "auto" ? setPrefix(event.target.value) : setName(event.target.value)} /></label>
          {mode === "manual" && <label className="text-sm font-medium">Year level<select className={field} value={year} onChange={event => setYear(Number(event.target.value))}>{[1, 2, 3, 4, 5, 6].map(value => <option key={value} value={value}>Year {value}</option>)}</select></label>}
          <label className="text-sm font-medium">{mode === "auto" ? "New section capacity" : "Section capacity"}<input className={field} required type="number" min={1} max={500} step={1} value={capacity} onChange={event => setCapacity(event.target.value)} /></label>
        </fieldset>
        <div className="mt-4 flex flex-wrap gap-2"><button type="submit" className={primary} disabled={readOnly}>{mode === "auto" ? "Generate preview" : "Add to draft"}</button><button type="button" className={secondary} onClick={() => setMode(null)}>Cancel</button></div>
      </form>}
      {issue && <p role="alert" className="mt-4 text-sm text-red-800">{issue} Remove unavailable students or update section details before saving.</p>}
      {!sections.length ? <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-8 text-center"><h3 className="font-semibold">No sections for this term</h3><p className="mt-2 text-sm text-slate-600">Add your first section manually, or generate a preview from the accepted student count.</p></div> : <div className="mt-6 grid gap-4 lg:grid-cols-2">{sections.map(section => <article key={section.id} className="min-w-0 rounded-xl border border-slate-200 p-4">
        <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{section.name}<span className="mt-1 block text-xs font-normal text-slate-600">Year {section.yearLevel} · {section.studentIds.length}/{section.capacity} students</span></h3><button type="button" className="min-h-11 px-2 text-xs font-semibold text-red-800 disabled:opacity-40" disabled={readOnly} aria-label={`Remove ${section.name}`} onClick={() => reviewRemoval(section)}>Remove</button></div>
        <fieldset disabled={readOnly} className="mt-3"><label className="text-xs font-medium">Capacity<input className={field} type="number" min={Math.max(1, section.studentIds.length)} max={500} step={1} value={section.capacity} onChange={event => update(sections.map(item => item.id === section.id ? { ...item, capacity: Number(event.target.value) } : item))} /></label></fieldset>
        <details className="mt-3 text-sm"><summary className="min-h-9 cursor-pointer py-2 text-slate-600">View {section.studentIds.length} assigned students</summary><ul className="max-h-48 overflow-auto">{section.studentIds.map(id => <li key={id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2"><span className={!studentNames.has(id) ? "text-red-800" : ""}>{studentNames.get(id) ?? `${id} · no longer eligible`}</span><button type="button" className="min-h-10 shrink-0 px-2 text-xs underline" disabled={readOnly} onClick={() => update(sections.map(item => item.id === section.id ? { ...item, studentIds: item.studentIds.filter(student => student !== id) } : item))}>Unassign</button></li>)}</ul></details>
      </article>)}</div>}
      <div className="mt-6 border-t border-slate-200 pt-5"><h3 className="font-semibold">Assign accepted students</h3><p className="mt-1 text-sm leading-6 text-slate-600">Only accepted students who have submitted both their X-Ray and Medical Certificate appear here. This admissions roster contains incoming first-year students; higher-year sections can be created empty.</p><input type="search" aria-label="Search accepted students" className={`${field} mt-3 max-w-md`} placeholder="Search by student name or ID" value={search} onChange={event => setSearch(event.target.value)} />
        <ul className="mt-3 max-h-80 divide-y divide-slate-100 overflow-auto">{students.filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase())).map(student => {
          const current = sections.find(section => section.studentIds.includes(student.id));
          return <li key={student.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center"><span className="min-w-0 flex-1 text-sm font-medium">{student.name}<span className="block text-xs font-normal text-slate-500">{student.id}</span></span><select className={`${field} sm:max-w-56`} disabled={readOnly} aria-label={`Section for ${student.name}`} value={current?.id ?? ""} onChange={event => update(sections.map(section => ({ ...section, studentIds: section.id === event.target.value ? [...section.studentIds.filter(id => id !== student.id), student.id] : section.studentIds.filter(id => id !== student.id) })))}><option value="">Unassigned</option>{sections.filter(section => section.yearLevel === 1).map(section => <option key={section.id} value={section.id} disabled={section.id !== current?.id && section.studentIds.length >= section.capacity}>{section.name} · {section.studentIds.length}/{section.capacity}</option>)}</select></li>;
        })}</ul>
        {!students.length && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No eligible students yet. Only accepted students who have submitted both their <strong>X-Ray</strong> and <strong>Medical Certificate</strong> appear here.</p>}
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5"><p className="text-sm text-slate-600">{dirty ? "Unsaved changes · review your sections before saving." : "Your section plan is up to date."}</p><div className="flex gap-2"><button type="button" className={secondary} disabled={busy || !dirty} onClick={() => { setSections(data.sections); setNotice(""); setError(""); }}>Discard changes</button><button type="button" className={primary} disabled={readOnly || !!issue || !dirty || data.setupRequired} onClick={() => void save()}>{busy ? "Saving…" : "Save sections"}</button></div></div>
    </>}
  </section>;
}
