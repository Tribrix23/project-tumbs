"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { useRouter } from "next/navigation";
import { institutionalCalendarEvents } from "@/lib/school-calendar";
import { SchoolCalendar, SchoolCalendarSkeleton } from "./SchoolCalendar";
import { InstitutionalPolicies } from "./InstitutionalPolicies";
import { BUILDING_PHOTO_LIMIT, BUILDING_PHOTO_TYPES } from "@/lib/building-photos";
import {
  clearSchoolCatalogCache, readSchoolCatalogCache, writeSchoolCatalogCache, type DirectoryResponse,
} from "@/lib/school-catalog-cache";
import {
  getDirectory, SCHOOL_RESOURCES,
  type SchoolField, type SchoolOptions, type SchoolRecord, type SchoolResource,
} from "@/lib/school-management";

const GROUPS = [
  { label: "Institution", items: ["profile", "policies"] },
  { label: "Academic structure", items: ["colleges", "programs", "periods", "calendar"] },
  { label: "Campus operations", items: ["buildings", "rooms"] },
] as const;

type SchoolDirectory = (typeof GROUPS)[number]["items"][number];
function isSchoolDirectory(value: string): value is SchoolDirectory {
  return GROUPS.some(({ items }) => items.some((item) => item === value));
}

const panel = "min-w-0 rounded-xl border border-[#132337]/12 bg-white";
const control = "w-full rounded-lg border border-[#132337]/20 bg-white px-3 py-2 text-sm text-[#132337] focus-visible:outline-2 focus-visible:outline-[#376186] disabled:bg-slate-100 disabled:text-slate-600";
const primary = "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[#132337] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#233e58] disabled:cursor-default disabled:opacity-60";
const secondary = "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#132337]/20 bg-white px-4 py-2.5 text-sm font-semibold text-[#132337] hover:bg-slate-50 disabled:opacity-60";

const NEW_COLLEGE = "__jdjs_new_college__";
type Draft = { recordId?: string; createCollege?: boolean; values: Record<string, string>; photo?: File };

function BuildingPhoto({ record }: { record: SchoolRecord }) {
  const [failed, setFailed] = useState(false);
  const url = typeof record.photo_url === "string" ? record.photo_url : null;
  if (!url || failed) {
    return <div className="grid aspect-[3/2] w-24 shrink-0 place-items-center rounded-lg bg-slate-100 text-xs text-slate-600">
      {failed ? "Unavailable" : "No photo"}
    </div>;
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block w-24 shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]"
      aria-label={`Open ${record.photo_is_concept ? "concept image" : "photo"} of ${record.name} in a new tab`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- R2 URLs are delivered directly from the configured bucket. */}
      <img src={url} alt="" loading="lazy" decoding="async" width={96} height={64} onError={() => setFailed(true)}
        className="aspect-[3/2] w-full rounded-lg bg-slate-100 object-cover" />
    </a>
  );
}

function makeDraft(fields: readonly SchoolField[], record?: SchoolRecord): Draft {
  return {
    recordId: typeof record?.id === "string" ? record.id : undefined,
    values: Object.fromEntries(fields.map((field) => [
      field.key, record ? String(record[field.key] ?? "") : field.initial ?? "",
    ])),
  };
}

function DirectorySkeleton({ profile }: { profile: boolean }) {
  return (
    <div role="status" className="mt-4 min-h-0 overflow-hidden">
      <span className="sr-only">Loading school records…</span>
      <div aria-hidden="true" className="motion-safe:animate-pulse">
        {profile ? (
          <div className="grid gap-5 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="space-y-2 border-b border-slate-100 py-3">
                <div className="h-2.5 w-20 rounded bg-slate-200" />
                <div className="h-3.5 w-3/4 rounded bg-slate-200" />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="h-9 w-full max-w-xs rounded-lg bg-slate-100" />
            <div className="overflow-hidden rounded-lg border border-slate-200">
              <div className="h-10 bg-slate-100" />
              {Array.from({ length: 5 }, (_, index) => (
                <div key={index} className="grid grid-cols-[2fr_1fr_1fr] items-center gap-5 border-t border-slate-100 px-4 py-4">
                  <div className="h-3 w-4/5 rounded bg-slate-200" />
                  <div className="h-3 w-1/2 rounded bg-slate-200" />
                  <div className="h-3 w-2/3 rounded bg-slate-200" />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function showValue(field: SchoolField | undefined, value: SchoolRecord[string], options: SchoolOptions) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") {
    if (field?.label === "Catalog visibility") return value ? "Published" : "Hidden";
    return value ? "Active" : "Inactive";
  }
  if (field?.reference) return options[field.reference]?.find((option) => option.value === value)?.label ?? String(value);
  return String(value);
}

function DirectoryWorkspace({
  account,
  resource,
  initialCollege,
  startCollegeDraft,
  onViewPrograms,
  onAddCollege,
}: {
  account: string;
  resource: SchoolResource;
  initialCollege: string;
  startCollegeDraft: boolean;
  onViewPrograms: (college: string) => void;
  onAddCollege: () => void;
}) {
  const router = useRouter();
  const config = getDirectory(resource);
  const isProfile = resource === "profile";
  const isCalendar = resource === "calendar";
  const isBuildings = resource === "buildings";
  const endpoint = `/api/faculty/school-management?resource=${resource}`;
  const [data, setData] = useState<DirectoryResponse | null>(() => readSchoolCatalogCache(account, resource));
  const [loadError, setLoadError] = useState("");
  const [needsPeriodSetup, setNeedsPeriodSetup] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [collegeFilter, setCollegeFilter] = useState(initialCollege);
  const [draft, setDraft] = useState<Draft | null>(() =>
    startCollegeDraft ? { ...makeDraft(config.fields), createCollege: true } : null
  );
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const formTitle = useRef<HTMLHeadingElement>(null);
  const saveRequest = useRef<AbortController | null>(null);

  function reauthenticate() {
    sessionStorage.removeItem("jdjs_faculty");
    clearSchoolCatalogCache();
    router.replace("/faculty/login");
  }

  useEffect(() => {
    const controller = new AbortController();
    if (attempt > 0 || !readSchoolCatalogCache(account, resource)) void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        const json = await response.json();
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 403) clearSchoolCatalogCache();
        if (response.status === 401) setNeedsLogin(true);
        setNeedsPeriodSetup(json.code === "ACADEMIC_PERIODS_SETUP_REQUIRED");
        if (!response.ok) throw new Error(json.error ?? "Unable to load school records.");
        const next = json as DirectoryResponse;
        writeSchoolCatalogCache(account, resource, next);
        setData(next);
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Unable to load school records.");
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    })();
    return () => {
      controller.abort();
      saveRequest.current?.abort();
    };
  }, [account, attempt, endpoint, resource]);

  function openEditor(record?: SchoolRecord) {
    const next = makeDraft(config.fields, record);
    if (resource === "programs" && !record) {
      next.values.college = collegeFilter;
      next.createCollege = !data?.options.colleges?.length;
    }
    setNotice("");
    setSaveError("");
    setDraft(next);
    requestAnimationFrame(() => formTitle.current?.focus());
  }

  function setValue(field: SchoolField, value: string) {
    setDraft((current) => current && {
      ...current,
      values: { ...current.values, [field.key]: value },
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    const controller = new AbortController();
    saveRequest.current = controller;
    setSaving(true);
    setSaveError("");
    try {
      const { photo, ...values } = draft;
      const payload = JSON.stringify(values);
      const form = photo ? new FormData() : null;
      if (form && photo) {
        form.set("record", payload);
        form.set("photo", photo);
      }
      const response = await fetch(endpoint, {
        method: "POST",
        headers: form ? undefined : { "Content-Type": "application/json" },
        body: form ?? payload,
        signal: controller.signal,
      });
      const json = await response.json();
      if (controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403) clearSchoolCatalogCache();
      if (response.status === 401) setNeedsLogin(true);
      if (!response.ok) throw new Error(json.error ?? "Unable to save this record.");
      const saved = json.record as SchoolRecord;
      if (data) {
        const next = {
          ...data,
          records: [...data.records.filter(({ id }) => id !== saved.id), saved]
          .sort((a, b) => String(a[config.orderBy]).localeCompare(String(b[config.orderBy]))),
        };
        if (resource === "programs") {
          if (typeof saved.college === "string") {
            const college = saved.college.trim();
            saved.college = college;
            const colleges = data.options.colleges ?? [];
            if (college && !colleges.some(({ value }) => value === college)) {
              next.options = {
                ...data.options,
                colleges: [...colleges, { value: college, label: college }].sort((a, b) => a.label.localeCompare(b.label)),
              };
            }
            if (!draft.recordId && collegeFilter) setCollegeFilter(college);
          }
          clearSchoolCatalogCache();
          writeSchoolCatalogCache(account, resource, next);
        }
        setData(next);
      }
      setDraft(null);
      setNotice(draft.recordId || isProfile ? "Changes saved." : "Record added.");
    } catch (error) {
      if (!controller.signal.aborted) setSaveError(error instanceof Error ? error.message : "Unable to save this record.");
    } finally {
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  const options = data?.options ?? {};
  const loading = !data && !loadError;
  const calendar = data?.calendar;
  const profile = data?.records[0];
  const search = query.trim().toLowerCase();
  const records = data?.records.filter((record) =>
    (!collegeFilter || resource !== "programs" || record.college === collegeFilter) &&
    config.columns.some((key) => showValue(config.fields.find((field) => field.key === key), record[key], options).toLowerCase().includes(search))
  ) ?? [];

  return (
    <section className={`${panel} flex max-h-full min-h-0 flex-col overflow-hidden p-4 sm:p-6 ${isCalendar ? "h-full" : ""}`}
      aria-labelledby="school-directory-title" aria-busy={loading}>
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-[#132337]/10 pb-4">
        <div>
          <h2 id="school-directory-title" className="font-serif text-2xl font-semibold">{config.label}</h2>
          <p className="mt-1 max-w-prose text-sm leading-6 text-slate-600">{config.description}</p>
        </div>
        {data && !config.readOnly && !isCalendar && !draft && !needsLogin && (
          <button type="button" className={primary} onClick={() => openEditor(isProfile ? profile : undefined)}>
            {isProfile ? (profile ? "Edit profile" : "Set up profile") : `Add ${config.singular}`}
          </button>
        )}
        {data && resource === "colleges" && !needsLogin && (
          <button type="button" className={primary} onClick={onAddCollege}>Add college</button>
        )}
        {isCalendar && calendar?.institutional === "available" && !draft && !needsLogin && (
          <button type="button" className={primary} onClick={() => openEditor()}>Add institutional date</button>
        )}
      </div>

      {loading && (isCalendar ? <SchoolCalendarSkeleton /> : <DirectorySkeleton profile={isProfile} />)}
      {loadError && (
        <div className={`mt-4 rounded-lg border p-4 text-sm ${needsPeriodSetup
          ? "border-slate-200 bg-slate-50 text-[#132337]"
          : "border-amber-200 bg-amber-50 text-amber-950"}`}>
          {needsPeriodSetup && <h3 className="mb-1 text-sm font-semibold">Set up Academic Periods</h3>}
          <p role="alert">{loadError}</p>
          {needsLogin
            ? <button type="button" onClick={reauthenticate} className={`${secondary} mt-3`}>Sign in again</button>
            : <button type="button" className={`${secondary} mt-3`} onClick={() => {
              setLoadError(""); setAttempt((count) => count + 1);
            }}>Retry</button>}
        </div>
      )}
      {notice && <p role="status" className="mt-4 shrink-0 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}

      {isCalendar && calendar && (
        <>
          {!draft && (calendar.institutional === "unavailable" || calendar.schedulesUnavailable) && (
            <div className="mt-3 shrink-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950">
              {calendar.schedulesUnavailable && <p>Admissions and Course Faculty dates are currently unavailable. Try refreshing.</p>}
              {calendar.institutional === "unavailable" && <p>Institutional entries are currently unavailable. Try refreshing.</p>}
            </div>
          )}
          <SchoolCalendar
            events={[...calendar.events, ...institutionalCalendarEvents(data?.records ?? [])]}
            hidden={Boolean(draft)}
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); setLoadError(""); setAttempt((count) => count + 1); }}
            onEdit={(id) => {
              const record = data?.records.find((item) => item.id === id);
              if (record) openEditor(record);
            }}
          />
        </>
      )}

      {draft && data && (
        <form onSubmit={save} className="mt-4 min-h-0 overflow-y-auto overscroll-contain rounded-xl border border-[#132337]/12 bg-[#f7f9fc] p-4 sm:p-5">
          <h3 tabIndex={-1} ref={formTitle} className="scroll-mt-24 text-base font-semibold focus:outline-none">
            {draft.recordId ? "Edit" : "Add"} {config.singular}
          </h3>
          <fieldset disabled={saving || needsLogin} className="mt-4 grid gap-4 sm:grid-cols-2">
            {config.fields.map((field) => {
              const { key, label, kind, required, placeholder } = field;
              const id = `school-field-${key}`;
              const value = draft.values[key];
              const readOnly = Boolean(draft.recordId && field.createOnly);
              const canAddCollege = resource === "programs" && key === "college" && !draft.recordId;
              const choices = kind === "boolean" ? [
                { value: "true", label: resource === "programs" ? "Published" : "Active" },
                { value: "false", label: resource === "programs" ? "Hidden" : "Inactive" },
              ] : kind === "choice"
                ? field.choices?.map((choice) => ({ value: choice, label: choice }))
                : field.reference ? options[field.reference] ?? [] : undefined;
              return (
                <div key={key} className={kind === "textarea" ? "sm:col-span-2" : ""}>
                  <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}{required && " *"}</label>
                  {choices ? (
                    <>
                      <select id={id} className={control}
                        value={canAddCollege && draft.createCollege ? NEW_COLLEGE : value}
                        required={required}
                        onChange={(event) => {
                          const selected = event.target.value;
                          if (canAddCollege) {
                            setDraft((current) => current && {
                              ...current,
                              createCollege: selected === NEW_COLLEGE,
                              values: { ...current.values, college: selected === NEW_COLLEGE ? "" : selected },
                            });
                          } else {
                            setValue(field, selected);
                          }
                        }}>
                        {!field.initial && <option value="">{required ? "Select an option" : "None"}</option>}
                        {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
                        {canAddCollege && <option value={NEW_COLLEGE}>Add a new college</option>}
                      </select>
                      {canAddCollege && draft.createCollege && (
                        <div className="mt-3">
                          <label htmlFor="school-new-college" className="mb-1.5 block text-sm font-medium">New college name *</label>
                          <input id="school-new-college" value={value} className={control} maxLength={160} required
                            onChange={(event) => setValue(field, event.target.value)} />
                          <p className="mt-1.5 text-xs text-slate-600">The college is saved when you add its first program.</p>
                        </div>
                      )}
                    </>
                  ) : kind === "textarea" ? (
                    <textarea id={id} className={control} rows={4} maxLength={4000} value={value} required={required} onChange={(event) => setValue(field, event.target.value)} />
                  ) : (
                    <input id={id} className={control} type={kind ?? "text"} value={value} required={required && !readOnly}
                      readOnly={readOnly} placeholder={placeholder} maxLength={kind === "email" || kind === "url" ? 254 : 160}
                      min={kind === "number" ? 0 : undefined} step={kind === "number" ? 1 : undefined}
                      onChange={(event) => setValue(field, event.target.value)} />
                  )}
                </div>
              );
            })}
            {isBuildings && (
              <div className="sm:col-span-2">
                <label htmlFor="school-building-photo" className="mb-1.5 block text-sm font-medium">Facility photo</label>
                <input id="school-building-photo" type="file" accept={BUILDING_PHOTO_TYPES}
                  aria-describedby="school-building-photo-hint"
                  className={`${control} file:mr-3 file:rounded-md file:border-0 file:bg-[#132337] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-white`}
                  onChange={(event) => {
                    const photo = event.currentTarget.files?.[0];
                    if (photo && photo.size > BUILDING_PHOTO_LIMIT) {
                      event.currentTarget.value = "";
                      setDraft((current) => current && { ...current, photo: undefined });
                      setSaveError("Choose a photo up to 4 MB.");
                      return;
                    }
                    setSaveError("");
                    setDraft((current) => current && { ...current, photo });
                  }} />
                <p id="school-building-photo-hint" className="mt-1.5 text-xs text-slate-600">
                  JPEG, PNG, or WebP up to 4 MB. Choosing a photo replaces the current image when you save.
                </p>
              </div>
            )}
          </fieldset>
          {saveError && <p role="alert" className="mt-4 text-sm text-red-800">{saveError}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" className={secondary} disabled={saving} onClick={() => { setDraft(null); setSaveError(""); }}>
              Cancel
            </button>
            {needsLogin
              ? <button type="button" onClick={reauthenticate} className={primary}>Sign in again</button>
              : <button type="submit" className={primary} disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>}
          </div>
        </form>
      )}

      {data && isProfile && !draft && (
        profile ? (
          <dl className="mt-5 grid min-h-0 gap-x-6 gap-y-5 overflow-y-auto overscroll-contain sm:grid-cols-2">
            {config.fields.map((field) => (
              <div key={field.key} className={field.kind === "textarea" ? "sm:col-span-2" : ""}>
                <dt className="text-xs font-medium text-slate-600">{field.label}</dt>
                <dd className="mt-1 whitespace-pre-wrap text-sm wrap-break-word">{showValue(field, profile[field.key], options)}</dd>
              </div>
            ))}
          </dl>
        ) : <p className="mt-5 text-sm text-slate-600">Add the school’s institutional and contact details to get started.</p>
      )}

      {data && !isProfile && !isCalendar && !draft && (
        <div className="mt-4 flex min-h-0 flex-col overflow-hidden">
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <label className="w-full max-w-xs">
              <span className="sr-only">Search {config.label.toLowerCase()}</span>
              <input type="search" className={`${control} appearance-none focus-visible:-outline-offset-2`} value={query} onChange={(event) => setQuery(event.target.value)}
                placeholder={`Search ${config.label.toLowerCase()}`} />
            </label>
            {resource === "programs" && (
              <select
                aria-label="Filter by college"
                className={`${control} max-w-xs`}
                value={collegeFilter}
                onChange={(event) => setCollegeFilter(event.target.value)}
              >
                <option value="">All colleges</option>
                {options.colleges?.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            )}
            <span className="text-xs text-slate-600">{records.length} {records.length === 1 ? "record" : "records"}</span>
          </div>
          {records.length > 0 ? (
            <div role="region" aria-label={`${config.label} table`} tabIndex={0}
              className="min-h-0 overflow-auto overscroll-contain rounded-lg border border-[#132337]/12 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]">
              <table className={`w-full text-left text-sm ${isBuildings ? "min-w-[44rem]" : "min-w-[30rem]"}`}>
                <thead className="sticky top-0 z-10 bg-[#eef2f6] text-xs text-slate-600">
                  <tr>
                    {config.columns.map((key) => (
                      <th key={key} scope="col" className="px-3 py-3 font-semibold">
                        {config.fields.find((field) => field.key === key)?.label ?? key}
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#132337]/10">
                  {records.map((record) => (
                    <tr key={String(record.id)}>
                      {config.columns.map((key, index) => {
                        const value = showValue(config.fields.find((field) => field.key === key), record[key], options);
                        return index === 0
                          ? <th key={key} scope="row" className="px-3 py-3 text-left font-semibold">
                              {isBuildings ? (
                                <div className="flex items-center gap-3">
                                  <BuildingPhoto key={String(record.photo_url)} record={record} />
                                  <div className="w-56">
                                    <p>{value}</p>
                                    {record.description && <p className="mt-1 text-xs font-normal leading-5 text-slate-600">{String(record.description)}</p>}
                                    {record.photo_is_concept === true && <p className="mt-1 text-xs font-normal text-slate-600">Concept image</p>}
                                  </div>
                                </div>
                              ) : value}
                            </th>
                          : <td key={key} className={`px-3 py-3 text-slate-700 ${["id", "code", "status", "is_active", "starts_on", "ends_on", "effective_on"].includes(key) ? "whitespace-nowrap" : ""}`}>{value}</td>;
                      })}
                      <td className="px-3 py-3 text-right">
                        {resource === "colleges" ? (
                          <button type="button" aria-label={`View programs in ${record.name}`}
                            onClick={() => onViewPrograms(String(record.name))}
                            className="cursor-pointer rounded-md px-2 py-1 font-semibold whitespace-nowrap text-[#244a70] hover:bg-slate-100">
                            View programs
                          </button>
                        ) : (
                        <button type="button" aria-label={resource === "periods"
                          ? `Edit ${record.academic_year} ${record.term}`
                          : `Edit ${record.name}`}
                            onClick={() => openEditor(record)} disabled={saving || needsLogin}
                            className="cursor-pointer rounded-md px-2 py-1 font-semibold text-[#244a70] hover:bg-slate-100 disabled:opacity-50">Edit</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-[#132337]/20 p-5 text-sm text-slate-600">
              {search || collegeFilter
                ? "No records match your filters."
                : resource === "colleges"
                  ? "No colleges are assigned to programs in the existing catalog."
                  : `No records yet. Add a ${config.singular} to get started.`}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function SchoolManagement({ account }: { account: string }) {
  const [selectedResource, setResource] = useState<SchoolDirectory>("colleges");
  const resource = isSchoolDirectory(selectedResource) ? selectedResource : "colleges";
  useVinView("School Management", { resource });
  const [programCollege, setProgramCollege] = useState("");
  const [startCollegeDraft, setStartCollegeDraft] = useState(false);

  function selectDirectory(directory: SchoolDirectory) {
    setProgramCollege("");
    setStartCollegeDraft(false);
    setResource(directory);
  }

  function viewPrograms(college: string) {
    setProgramCollege(college);
    setStartCollegeDraft(false);
    setResource("programs");
  }

  function addCollege() {
    setProgramCollege("");
    setStartCollegeDraft(true);
    setResource("programs");
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-4 overflow-hidden xl:grid xl:grid-cols-[12rem_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)] xl:items-start">
      <div className={`${panel} shrink-0 p-3 xl:hidden`}>
        <label htmlFor="school-directory" className="mb-1.5 block text-xs font-semibold text-slate-600">School Management directory</label>
        <select id="school-directory" className={control} value={resource} onChange={(event) => {
          const value = event.target.value;
          if (isSchoolDirectory(value)) selectDirectory(value);
        }}>
          {GROUPS.map(({ label, items }) => (
            <optgroup key={label} label={label}>
              {items.map((item) => <option key={item} value={item}>{SCHOOL_RESOURCES[item].label}</option>)}
            </optgroup>
          ))}
        </select>
      </div>

      <nav aria-label="School Management directories" className={`${panel} hidden max-h-full space-y-4 overflow-y-auto overscroll-contain p-3 xl:block`}>
        {GROUPS.map(({ label, items }) => (
          <div key={label}>
            <p className="mb-1.5 px-2 text-xs font-semibold text-slate-600">{label}</p>
            <ul className="space-y-0.5">
              {items.map((item) => (
                <li key={item}>
                  <button type="button" aria-current={resource === item ? "page" : undefined}
                    onClick={() => selectDirectory(item)}
                    className={`w-full cursor-pointer rounded-md px-2 py-2 text-left text-sm ${resource === item
                      ? "bg-[#eaf0f6] font-semibold text-[#132337]"
                      : "text-slate-700 hover:bg-slate-100"}`}>
                    {SCHOOL_RESOURCES[item].label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {resource === "policies" ? <InstitutionalPolicies key={account} /> : <DirectoryWorkspace key={resource} account={account} resource={resource}
        initialCollege={resource === "programs" ? programCollege : ""}
        startCollegeDraft={resource === "programs" && startCollegeDraft}
        onViewPrograms={viewPrograms} onAddCollege={addCollege} />}
    </div>
  );
}
