"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

type Review = { id: string; status: string; reason: string; createdAt: string; expiresAt: string; decisionReason: string | null; account?: { display_name: string; email: string } };
const endpoint = "/api/faculty/password-change-requests";
const button = "rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50";

export function PasswordChangeReviews({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ revision: number; rows?: Review[]; error?: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(endpoint, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not load requests.");
        if (!controller.signal.aborted) setResult({ revision, rows: data.requests });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ revision, error: error instanceof Error ? error.message : "Could not load requests." });
      }
    })();
    return () => controller.abort();
  }, [revision]);
  async function decide(event: FormEvent<HTMLFormElement>, row: Review) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const decision = submitter?.value;
    if (decision !== "approve" && decision !== "reject") return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, decision, reason: form.get("reason") }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not save decision.");
      setNotice(decision === "approve" ? "Approved for 15 minutes. The account owner must verify their email and choose the new password through the Club backend." : "Request rejected. The password was not changed.");
      setRevision((value) => value + 1);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save decision."); }
    finally { setBusy(false); }
  }
  const current = result?.revision === revision ? result : undefined;
  return <dialog ref={dialog} onCancel={(event) => { if (busy) event.preventDefault(); }} onClose={onClose}
    aria-labelledby="password-review-title" className="fixed inset-0 m-auto max-h-[85dvh] w-[min(52rem,94vw)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 text-[#132337] shadow-xl backdrop:bg-slate-950/40">
    <header className="mb-4 flex items-start justify-between gap-4">
      <div><h2 id="password-review-title" className="font-serif text-xl font-semibold">Club administrator password requests</h2>
        <p className="mt-1 text-sm text-slate-600">Latest 50 requests. Approval does not change the password; the owner must complete email verification. Pending requests expire after 24 hours.</p></div>
      <button type="button" className={button} disabled={busy} onClick={() => dialog.current?.close()}>Close</button>
    </header>
    <button type="button" className={button} disabled={busy} onClick={() => setRevision((value) => value + 1)}>Refresh requests</button>
    {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm">{notice}</p>}
    {(error || current?.error) && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm">{error || current?.error}</p>}
    {!current && <p role="status" className="mt-4">Loading requests…</p>}
    {current?.rows?.length === 0 && <p className="mt-4 text-sm">No password change requests yet.</p>}
    <ul className="mt-4 space-y-4">{current?.rows?.map((row) => <li key={row.id} className="rounded-lg border border-slate-200 p-4">
      <h3 className="font-semibold">{row.account?.display_name ?? "Club administrator"}</h3>
      <p className="text-sm text-slate-600">{row.account?.email}</p>
      <p className="mt-1 text-sm">Status: <strong>{row.status}</strong> · Submitted {new Date(row.createdAt).toLocaleString("en-PH", { timeZone: "Asia/Manila" })} PHT</p>
      <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm">Request reason: {row.reason}</p>
      {row.decisionReason && <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm">Decision reason: {row.decisionReason}</p>}
      {row.status === "pending" && <form onSubmit={(event) => void decide(event, row)} className="mt-3 space-y-2">
        <label className="block text-sm">Decision reason<textarea name="reason" required maxLength={1000} disabled={busy} className="mt-1 block w-full rounded-lg border border-slate-300 p-2" /></label>
        <div className="flex gap-2"><button name="decision" value="approve" type="submit" disabled={busy} className={`${button} bg-[#132337] text-white`}>Approve for 15 minutes</button>
          <button name="decision" value="reject" type="submit" disabled={busy} className={button}>Reject</button></div>
      </form>}
    </li>)}</ul>
  </dialog>;
}
