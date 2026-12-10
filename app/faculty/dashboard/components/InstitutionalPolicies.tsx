"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PolicyContent } from "@/app/components/PolicyContent";
import { hasPolicyDocumentLayout } from "@/app/components/policy-html";
import {
  isPolicyKey, POLICY_DOCUMENTS, POLICY_GROUPS, POLICY_MAX_LENGTH,
  type PolicyDocuments, type PolicyKey,
} from "@/lib/school-policy-documents";
import { POLICY_MARKDOWN } from "@/lib/school-policy-markdown";

const endpoint = "/api/faculty/school-management?resource=policies";
const button = "cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#376186] disabled:cursor-default disabled:opacity-50";
const modeButton = `${button} aria-pressed:border-[#9bacbd] aria-pressed:bg-[#eaf0f6] aria-pressed:hover:bg-[#eaf0f6]`;

type LoadState = { documents: PolicyDocuments; storageReady: boolean };
type Feedback = { key: PolicyKey; message: string; error?: boolean };

function PolicySkeleton() {
  return (
    <div aria-hidden="true" className="space-y-7 motion-safe:animate-pulse">
      <div className="h-8 w-2/3 max-w-72 rounded bg-slate-200 sm:h-9" />
      <div className="space-y-7 border-t border-slate-200 pt-7">
        {[0, 1, 2].map((section) => (
          <div key={section} className="space-y-3">
            <div className="mb-4 h-5 w-1/2 max-w-64 rounded bg-slate-200" />
            <div className="h-3 w-full rounded bg-slate-100" />
            <div className="h-3 w-11/12 rounded bg-slate-100" />
            <div className="h-3 w-2/3 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function InstitutionalPolicies() {
  const [selected, setSelected] = useState<PolicyKey>("university_policy");
  const [data, setData] = useState<LoadState | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [drafts, setDrafts] = useState<PolicyDocuments>({});
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load policies.");
        if (!controller.signal.aborted) setData(result);
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "Could not load policies.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  const active = POLICY_DOCUMENTS.find((document) => document.key === selected)!;
  const publicPage = "publicPage" in active ? active.publicPage : null;
  const savedText = data?.documents[selected];
  const draft = drafts[selected];
  const markdown = draft ?? savedText ?? POLICY_MARKDOWN[selected];
  const hasDocumentLayout = hasPolicyDocumentLayout(markdown);
  const status = feedback?.key === selected ? feedback : null;
  const loading = !data && !loadError;

  function select(key: PolicyKey) {
    setSelected(key);
    setEditing(false);
  }

  function retry() {
    setData(null);
    setLoadError("");
    setAttempt((value) => value + 1);
  }

  async function save() {
    if (saving || !data?.storageReady || !markdown.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: selected, markdown }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save the policy.");
      setData((current) => current && { ...current, documents: { ...current.documents, [selected]: markdown } });
      setDrafts((current) => current[selected] === draft ? { ...current, [selected]: null } : current);
      setFeedback({ key: selected, message: "Policy saved." });
    } catch (error) {
      setFeedback({
        key: selected,
        message: error instanceof Error ? error.message : "Could not save the policy.",
        error: true,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="institutional-policies-heading"
      className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-[#132337]/12 bg-white p-4 text-[#132337] sm:p-6">
      <header className="shrink-0 border-b border-slate-200 pb-4">
        <h2 id="institutional-policies-heading" className="font-serif text-2xl font-bold">Institutional Policies</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-600">Manage university and operational policies.</p>
      </header>
      <div className="mt-4 flex min-h-0 min-w-0 flex-1 flex-col gap-4 2xl:grid 2xl:grid-cols-[11rem_minmax(0,1fr)] 2xl:grid-rows-[minmax(0,1fr)]">
        <div className="min-h-0 shrink-0 2xl:overflow-y-auto 2xl:overscroll-contain">
          <label htmlFor="school-policy-document" className="mb-1 block text-xs font-semibold text-slate-600 2xl:hidden">Policy document</label>
          <select id="school-policy-document" value={selected} onChange={(event) => {
            if (isPolicyKey(event.target.value)) select(event.target.value);
          }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] 2xl:hidden">
            {POLICY_GROUPS.map(({ label, documents }) => (
              <optgroup key={label} label={label}>
                {documents.map((document) => <option key={document.key} value={document.key}>{document.title}</option>)}
              </optgroup>
            ))}
          </select>
          <nav aria-label="Policy documents" className="hidden space-y-4 2xl:block">
            {POLICY_GROUPS.map(({ label, documents }) => (
              <div key={label}>
                <p className="px-2 text-xs font-semibold text-slate-600">{label}</p>
                <ul className="mt-1.5 space-y-1">
                  {documents.map((document) => (
                    <li key={document.key}>
                      <button type="button" aria-current={selected === document.key ? "page" : undefined}
                        className="w-full cursor-pointer rounded-lg px-2 py-2 text-left text-sm hover:bg-slate-100 aria-[current=page]:bg-[#eaf0f6] aria-[current=page]:font-semibold"
                        onClick={() => select(document.key)}>{document.title}</button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600" role="status">
              {savedText ? "Saved document" : data ? (publicPage ? "Public page reference" : "Starter draft") : loadError ? "Saved version unavailable" : `Loading ${active.title}…`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {publicPage && <Link href={publicPage} className="px-2 text-sm font-semibold text-[#244a70] underline">View public page</Link>}
              <button type="button" aria-pressed={!editing} className={modeButton} onClick={() => setEditing(false)}>Preview</button>
              <button type="button" aria-pressed={editing} className={modeButton} disabled={!data} onClick={() => setEditing(true)}>Edit content</button>
            </div>
          </div>
          {status && <p role={status.error ? "alert" : "status"} className={`mb-3 shrink-0 rounded-lg px-3 py-2 text-sm ${status.error ? "bg-rose-50 text-rose-900" : "bg-emerald-50 text-emerald-900"}`}>{status.message}</p>}
          <div key={selected} role="region" aria-label="Policy content" aria-busy={loading} tabIndex={0}
            className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain rounded-xl [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]">
            {loadError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900">
                <p>{loadError}</p>
                <button type="button" className={button} onClick={retry}>Retry</button>
              </div>
            ) : data && editing ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                <label htmlFor="policy-markdown" className="block text-sm font-semibold">{active.title}</label>
                <p id="policy-format-hint" className="text-xs text-slate-600">Paste Markdown or HTML. Common Tailwind classes work in the preview.</p>
                <textarea id="policy-markdown" aria-describedby="policy-format-hint" spellCheck={false} value={markdown} maxLength={POLICY_MAX_LENGTH}
                  onChange={(event) => setDrafts((current) => ({ ...current, [selected]: event.target.value }))}
                  className="min-h-64 w-full resize-y rounded-lg border border-slate-300 bg-white p-3 font-mono text-sm leading-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]" />
                {data && !data.storageReady && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <p>Run the Institutional Policies SQL to enable saving.</p>
                    <button type="button" className={button} onClick={retry}>Check again</button>
                  </div>
                )}
                {publicPage && <p className="text-xs text-slate-600">Saving updates the public {active.title} page.</p>}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void save()} disabled={!data?.storageReady || saving || !markdown.trim() || markdown === savedText}
                    className="cursor-pointer rounded-lg bg-[#132337] px-4 py-2 text-sm font-semibold text-white hover:bg-[#233e58] disabled:cursor-default disabled:opacity-50">
                    {saving ? "Saving…" : "Save policy"}
                  </button>
                  {draft != null && <button type="button" className={button} disabled={saving} onClick={() => {
                    setDrafts((current) => ({ ...current, [selected]: null }));
                    setFeedback(null);
                  }}>Discard changes</button>}
                </div>
              </div>
            ) : (
              <div className={`mx-auto min-h-full min-w-0 max-w-4xl ${loading || !hasDocumentLayout
                ? "rounded-xl border border-slate-200 border-t-[6px] border-t-[#132337] bg-white p-4 sm:p-8" : ""}
                ${loading ? "h-full overflow-hidden" : ""}`}>
                {loading ? <PolicySkeleton /> : (
                  <>
                    {!hasDocumentLayout && <h3 className="font-serif text-2xl font-bold wrap-break-word sm:text-3xl">{active.title}</h3>}
                    <div className={`text-sm leading-7 wrap-break-word text-slate-700 ${hasDocumentLayout ? "" : "mt-4 border-t border-slate-200 pt-1"}`}>
                      <PolicyContent source={markdown} />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
