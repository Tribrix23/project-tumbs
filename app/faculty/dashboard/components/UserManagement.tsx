"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { PasswordInput } from "@/app/components/PasswordInput";
import { PasswordChangeReviews } from "./PasswordChangeReviews";
import { CONNECTED_SITES, isConnectedSite, type AccountDirectory, type AccountListEntry, type ConnectedSite } from "@/lib/connected-site-admins";

const directories: { id: AccountDirectory; label: string; column: string; description: string }[] = [
  { id: "faculty", label: "Faculty", column: "Role", description: "Faculty and administrator accounts in the university portal." },
  { id: "applicants", label: "Non-faculty", column: "Program", description: "Applicant accounts in the admissions portal." },
  { id: "sites", label: "Connected site admins", column: "Website", description: "Create and manage a separate administrator account for each connected website." },
];
const endpoint = "/api/faculty/user-management";
const control = "w-full rounded-lg border border-[#132337]/20 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]";
const secondary = "shrink-0 cursor-pointer rounded-lg border border-[#132337]/20 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] disabled:cursor-default disabled:opacity-45";
const primary = "shrink-0 cursor-pointer rounded-lg bg-[#132337] px-4 py-2 text-sm font-semibold text-white hover:bg-[#233e58] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186] disabled:cursor-default disabled:opacity-50";
type DirectoryResult = { records: AccountListEntry[]; total: number; pageSize: number };
type Loaded = { key: string; result?: DirectoryResult; error?: string };
type Program = { id: string; name: string; college: string | null };

function FacultyProgramField() {
  const [attempt, setAttempt] = useState(0);
  const [programs, setPrograms] = useState<Program[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadPrograms() {
      try {
        const response = await fetch("/api/courses", { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load programs.");
        const { courses } = (await response.json()) as { courses: Program[] };
        if (!controller.signal.aborted) setPrograms(courses);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void loadPrograms();
    return () => controller.abort();
  }, [attempt]);

  return (
    <div className="space-y-1 text-sm sm:col-span-2">
      <label htmlFor="faculty-program">Program</label>
      <select id="faculty-program" name="courseId" className={control} defaultValue="" required>
        <option value="">{failed ? "Programs unavailable" : !programs ? "Loading programs…" : programs.length ? "Choose a program" : "No active programs"}</option>
        {programs?.map(({ id, name, college }) => <option key={id} value={id}>{college ? `${name} · ${college}` : name}</option>)}
      </select>
      {failed && <button className={secondary} type="button" onClick={() => {
        setFailed(false);
        setAttempt((value) => value + 1);
      }}>Retry loading programs</button>}
    </div>
  );
}

export function UserManagement({ initialDirectory = "faculty", connectedSite }: {
  initialDirectory?: AccountDirectory;
  connectedSite?: ConnectedSite;
}) {
  const [directory, setDirectory] = useState<AccountDirectory>(connectedSite ? "sites" : initialDirectory);
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [site, setSite] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  useVinView("User Management", { directory, q: query, site, page: String(page) });
  const [loaded, setLoaded] = useState<Loaded>();
  const [formOpen, setFormOpen] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [mode, setMode] = useState<"create" | "reset">("create");
  const [editingAccount, setEditingAccount] = useState<AccountListEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const section = directories.find(({ id }) => id === directory)!;
  const isSites = directory === "sites";
  const isFaculty = directory === "faculty";
  const mutationUrl = isFaculty ? `${endpoint}?directory=faculty` : endpoint;
  const selectedSite = connectedSite ?? site;
  const params = new URLSearchParams({ directory, page: String(page) });
  if (query) params.set("q", query);
  if (isSites && selectedSite) params.set("site", selectedSite);
  const url = `${endpoint}?${params}`;
  const key = `${url}&revision=${revision}`;
  const current = loaded?.key === key ? loaded : undefined;
  const result = current?.result;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "Could not load accounts.");
        if (!controller.signal.aborted) setLoaded({ key, result: payload });
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoaded({ key, error: error instanceof Error ? error.message : "Could not load accounts." });
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [key, url]);

  function openDirectory(next: AccountDirectory) {
    setDirectory(next);
    setQuery("");
    setSearchInput("");
    setSite("");
    setPage(1);
    setFormOpen(false);
    setEditingAccount(null);
    setActionError("");
    setNotice("");
  }

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "").trim().toLowerCase();
    const targetSite = connectedSite ?? (mode === "reset" ? editingAccount?.role : String(values.get("site") ?? ""));
    const credentials = { email, name: values.get("name"), password: values.get("password") };
    const account = isFaculty
      ? { ...credentials, courseId: values.get("courseId") }
      : { ...credentials, mode, site: targetSite, id: editingAccount?.id };
    const failure = isFaculty ? "Could not create the faculty account." : "Could not save site access.";
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      const response = await fetch(mutationUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(account),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? failure);
      setFormOpen(false);
      if (mode === "create") {
        setSearchInput("");
        setQuery("");
        if (isSites) setSite("");
        setPage(1);
      }
      setRevision((value) => value + 1);
      setNotice(isFaculty
        ? "Faculty account created. The faculty member will set a new password at first sign-in."
        : mode === "reset"
          ? "Administrator password saved. Previous sessions must sign in again."
          : payload.emailSent
            ? "Site administrator account created. Credentials have been sent to the administrator's email."
            : payload.emailError
              ? `Site administrator account created, but the notification email could not be sent: ${payload.emailError}`
              : "Site administrator account created.");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : failure);
    } finally {
      setBusy(false);
    }
  }

  async function changeAccess(entry: AccountListEntry) {
    if (busy) return;
    if (isFaculty && (!entry.canDisable || !window.confirm(`Disable faculty sign-in for ${entry.name}?`))) return;
    const isActive = isSites && entry.status === "Inactive";
    const failure = isFaculty ? "Could not disable the faculty account." : "Could not update site access.";
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      const response = await fetch(mutationUrl, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id, isActive }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? failure);
      setRevision((value) => value + 1);
      setNotice(isFaculty ? "Faculty account disabled." : isActive ? "Site access enabled." : "Site access disabled.");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : failure);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#132337]/12 bg-white p-4 text-[#132337] sm:p-6">
      {reviewsOpen && <PasswordChangeReviews onClose={() => setReviewsOpen(false)} />}
      {!connectedSite && <nav aria-label="Account directories" className="flex shrink-0 flex-wrap gap-2 border-b border-slate-200 pb-4">
        {directories.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={id === directory} disabled={busy}
            className={`${secondary} aria-pressed:border-[#9aacbc] aria-pressed:bg-[#eaf0f6]`}
            onClick={() => openDirectory(id)}>{label}</button>
        ))}
      </nav>}
      <div className={`flex min-h-0 flex-1 flex-col ${connectedSite ? "" : "mt-4"}`}>
        <header className="mb-4 flex shrink-0 flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl font-bold">{connectedSite ? CONNECTED_SITES[connectedSite] : section.label}</h2>
            <p className="mt-1 text-sm text-slate-600">{connectedSite
              ? "An active assignment grants administrator access for this website."
              : section.description}</p>
          </div>
          {isSites && (!connectedSite || connectedSite === "clubs") && <button type="button" className={secondary} onClick={() => setReviewsOpen(true)}>Password change requests</button>}
          {(isSites || isFaculty) && result && !formOpen && (
            <button type="button" className={primary} disabled={busy}
              onClick={() => { setFormOpen(true); setMode("create"); setEditingAccount(null); setActionError(""); setNotice(""); }}>
              {isFaculty ? "Add faculty" : "Add site administrator"}
            </button>
          )}
        </header>
        {notice && <p role="status" className="mb-3 shrink-0 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
        {actionError && <p role="alert" className="mb-3 shrink-0 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">{actionError}</p>}
        {formOpen ? (
          <form onSubmit={saveAccount} className="min-h-0 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-slate-50 p-4">
            <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
              <legend className="mb-4 font-semibold">{isFaculty ? "Course faculty account" : mode === "reset" ? "Set administrator password" : "Create site administrator account"}</legend>
              {isSites && !connectedSite && <label className="space-y-1 text-sm">
                <span>Connected website</span>
                <select name="site" className={control} defaultValue={editingAccount?.role ?? site} disabled={mode === "reset"} required>
                  <option value="">Choose a website</option>
                  {Object.entries(CONNECTED_SITES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>}
              <label className="space-y-1 text-sm">
                <span>{isFaculty ? "Full name" : "Display name"}</span>
                <input name="name" className={control} defaultValue={editingAccount?.name ?? ""} autoComplete="off" maxLength={120} required />
              </label>
              <label className="space-y-1 text-sm">
                <span>Email</span>
                <input name="email" type="email" className={control} defaultValue={editingAccount?.email ?? ""} readOnly={isSites && mode === "reset"} autoComplete="off" maxLength={254} required />
              </label>
              {isFaculty && <FacultyProgramField />}
              <div className="w-full max-w-md space-y-1 text-sm sm:col-span-2">
                  <label htmlFor="managed-account-password-input" className="block">{isFaculty ? "Temporary password" : mode === "reset" ? "New password" : "Initial password"}</label>
                  <PasswordInput id="managed-account-password-input" name="password" className={control} autoComplete="new-password"
                    minLength={12} maxLength={72} aria-describedby="managed-account-password" required />
                  <span id="managed-account-password" className="block text-xs text-slate-600">At least 12 characters with uppercase, lowercase, a number, and a symbol.</span>
              </div>
              {isSites && <p className="text-sm text-slate-600 sm:col-span-2">This account and password apply only to the selected website.</p>}
            </fieldset>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" className={secondary} disabled={busy} onClick={() => { setFormOpen(false); setActionError(""); }}>Cancel</button>
              <button type="submit" className={primary} disabled={busy}>{busy ? "Saving…" : isFaculty ? "Create faculty account" : mode === "reset" ? "Save password" : "Create account"}</button>
            </div>
          </form>
        ) : (
          <>
            <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
              <form role="search" className="flex min-w-0 flex-1 gap-2 sm:max-w-sm" onSubmit={(event) => {
                event.preventDefault();
                setQuery(searchInput.trim());
                setPage(1);
              }}>
                <input aria-label="Search accounts" type="search" className={control} maxLength={100}
                  value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by name or email" />
                <button type="submit" className={secondary}>Search</button>
              </form>
              {isSites && !connectedSite && <select aria-label="Filter by website" className={`${control} sm:w-auto`} value={site}
                onChange={(event) => { setSite(event.target.value); setPage(1); }}>
                <option value="">All websites</option>
                {Object.entries(CONNECTED_SITES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>}
            </div>
            {!current ? (
              <div role="status" className="min-h-0 space-y-3 overflow-hidden rounded-lg border border-slate-200 p-3">
                <span className="sr-only">Loading accounts…</span>
                {[0, 1, 2, 3, 4].map((row) => <div key={row} aria-hidden="true" className="h-9 rounded-md bg-slate-100 motion-safe:animate-pulse" />)}
              </div>
            ) : current.error ? (
              <div role="alert" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">
                <p>{current.error}</p>
                <button type="button" className={`${secondary} mt-3`} onClick={() => setRevision((value) => value + 1)}>Retry</button>
              </div>
            ) : result && (
              <>
                {result.records.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">No accounts in this view.</p> : (
                  <div tabIndex={0} role="region" aria-label="Accounts table"
                    className="min-h-0 overflow-auto overscroll-contain rounded-lg border border-slate-200 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]">
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <thead className="sticky top-0 bg-[#eef2f6] text-xs text-slate-700">
                        <tr>
                          <th scope="col" className="px-3 py-3">Name and email</th>
                          {!connectedSite && <th scope="col" className="px-3 py-3">{section.column}</th>}
                          <th scope="col" className="px-3 py-3">Status</th>
                          {(isSites || isFaculty) && <th scope="col" className="px-3 py-3 text-right">Access</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {result.records.map((entry) => (
                          <tr key={entry.id}>
                            <th scope="row" className="px-3 py-3 text-left font-semibold">
                              {entry.name}
                              <span className="block text-xs font-normal text-slate-600 wrap-anywhere">{entry.email}</span>
                            </th>
                            {!connectedSite && <td className="px-3 py-3">{isSites && isConnectedSite(entry.role) ? CONNECTED_SITES[entry.role] : entry.role}</td>}
                            <td className="px-3 py-3">{entry.status}</td>
                            {isSites && <td className="px-3 py-3 text-right">
                              <button type="button" disabled={busy} className={`${secondary} mr-2`}
                                onClick={() => {
                                  if (entry.role === "clubs" && !entry.passwordRequired) { setReviewsOpen(true); return; }
                                  setEditingAccount(entry); setMode("reset"); setFormOpen(true); setActionError(""); setNotice("");
                                }}>
                                {entry.passwordRequired ? "Set password" : entry.role === "clubs" ? "Review requests" : "Reset password"}
                              </button>
                              <button type="button" disabled={busy} className={secondary}
                                aria-label={`${entry.status === "Inactive" ? "Enable" : "Disable"} site access for ${entry.name}`}
                                onClick={() => void changeAccess(entry)}>{entry.status === "Inactive" ? "Enable" : "Disable"}</button>
                            </td>}
                            {isFaculty && <td className="px-3 py-3 text-right">
                              {entry.canDisable ? (
                                <button type="button" disabled={busy} className={secondary}
                                  aria-label={`Disable faculty account for ${entry.name}`}
                                  onClick={() => void changeAccess(entry)}>Disable</button>
                              ) : "—"}
                            </td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">{result.total} accounts</p>
                  {(result.total > result.pageSize || page > 1) && (
                    <div className="flex items-center gap-2" aria-label="Account pages">
                      <button type="button" className={secondary} disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
                      <span className="text-xs text-slate-600">Page {page}</span>
                      <button type="button" className={secondary} disabled={page * result.pageSize >= result.total} onClick={() => setPage((value) => value + 1)}>Next</button>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
