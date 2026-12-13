"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AcceptStudentsData, PassedStudentRecord } from "@/app/api/faculty/accept-students/route";

const field =
  "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-offset-2 focus-visible:outline-[#d4a037] disabled:bg-slate-100";
const primary =
  "min-h-10 rounded-lg bg-[#132337] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#244a70] active:scale-[0.98] disabled:opacity-50 cursor-pointer";
const secondary =
  "min-h-10 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#132337] hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 cursor-pointer";

export function AcceptStudents() {
  const [data, setData] = useState<AcceptStudentsData>();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "accepted">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [queuedIds, setQueuedIds] = useState<Set<string>>(() => new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const queueChainRef = useRef<Promise<void>>(Promise.resolve());
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/faculty/accept-students", {
          signal: controller.signal,
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not load passed students.");
        if (!controller.signal.aborted) {
          setData(payload as AcceptStudentsData);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load passed students.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [reload]);

  const counts = useMemo(() => {
    const list = data?.students ?? [];
    const accepted = list.filter((s) => s.accepted).length;
    return { total: list.length, accepted, pending: list.length - accepted };
  }, [data?.students]);

  const visibleStudents = useMemo(() => {
    const list = data?.students ?? [];
    const term = search.trim().toLowerCase();
    return list.filter((s) => {
      if (filter === "accepted" && !s.accepted) return false;
      if (filter === "pending" && s.accepted) return false;
      if (!term) return true;
      return (
        s.name.toLowerCase().includes(term) ||
        s.applicantId.toLowerCase().includes(term) ||
        s.email.toLowerCase().includes(term)
      );
    });
  }, [data?.students, filter, search]);

  const isFinalized = !!data?.finalized;

  function enqueueTask(ids: string[], task: () => Promise<void>) {
    setQueuedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
    queueChainRef.current = queueChainRef.current
      .then(task)
      .catch(() => {})
      .finally(() => {
        setQueuedIds((prev) => {
          const next = new Set(prev);
          for (const id of ids) next.delete(id);
          return next;
        });
      });
  }

  async function finalizeList() {
    if (busyId || queuedIds.size > 0 || data?.setupRequired || isFinalized) return;
    setBusyId("__finalize__");
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/faculty/accept-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "finalize" }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not submit final list.");
      setConfirmSubmit(false);
      const parts: string[] = [];
      if (typeof payload.notificationsCount === "number") {
        parts.push(`${payload.notificationsCount} portal notification${payload.notificationsCount === 1 ? "" : "s"} sent`);
      }
      if (typeof payload.emailsQueued === "number" && payload.emailsQueued > 0) {
        parts.push(`${payload.emailsQueued} email${payload.emailsQueued === 1 ? "" : "s"} queued`);
      }
      if (typeof payload.emailsSkipped === "number" && payload.emailsSkipped > 0) {
        parts.push(`${payload.emailsSkipped} example email${payload.emailsSkipped === 1 ? "" : "s"} skipped`);
      }
      setNotice(
        `Final accepted students list submitted and locked.${parts.length ? ` (${parts.join(", ")})` : ""}`
      );
      setReload((v) => v + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit final list.");
      setConfirmSubmit(false);
    } finally {
      setBusyId(null);
    }
  }

  function acceptStudents(applicantIds: string[], label: string) {
    if (!applicantIds.length || data?.setupRequired || isFinalized) return;
    const targetSet = new Set(applicantIds);
    setError("");
    setSelectedIds((prev) => {
      if (!prev.size) return prev;
      const next = new Set(prev);
      for (const id of applicantIds) next.delete(id);
      return next;
    });

    enqueueTask(applicantIds, async () => {
      try {
        const response = await fetch("/api/faculty/accept-students", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ applicantIds }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not accept student.");
        const nowIso = new Date().toISOString();
        setData((prev) =>
          prev
            ? {
                ...prev,
                students: prev.students.map((s) =>
                  targetSet.has(s.applicantId) ? { ...s, accepted: true, acceptedAt: nowIso } : s
                ),
              }
            : prev
        );
        setNotice(label);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not accept student.");
      }
    });
  }

  function removeAcceptance(student: PassedStudentRecord) {
    if (data?.setupRequired || isFinalized) return;
    setError("");
    enqueueTask([student.applicantId], async () => {
      try {
        const response = await fetch(
          `/api/faculty/accept-students?applicantId=${encodeURIComponent(student.applicantId)}`,
          { method: "DELETE" }
        );
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Could not remove acceptance.");
        setData((prev) =>
          prev
            ? {
                ...prev,
                students: prev.students.map((s) =>
                  s.applicantId === student.applicantId ? { ...s, accepted: false, acceptedAt: null } : s
                ),
              }
            : prev
        );
        setNotice(`Removed acceptance for ${student.name}.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not remove acceptance.");
      }
    });
  }

  const visiblePendingIds = useMemo(
    () => visibleStudents.filter((s) => !s.accepted && !queuedIds.has(s.applicantId)).map((s) => s.applicantId),
    [visibleStudents, queuedIds]
  );

  const allVisiblePendingSelected =
    visiblePendingIds.length > 0 && visiblePendingIds.every((id) => selectedIds.has(id));

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisiblePendingSelected) {
        for (const id of visiblePendingIds) next.delete(id);
      } else {
        for (const id of visiblePendingIds) next.add(id);
      }
      return next;
    });
  }

  const selectedList = useMemo(() => Array.from(selectedIds), [selectedIds]);

  const pendingIds = useMemo(
    () => (data?.students ?? []).filter((s) => !s.accepted).map((s) => s.applicantId),
    [data?.students]
  );

  return (
    <section
      className="flex flex-col rounded-2xl border border-[#132337]/12 bg-white p-5 sm:p-6 h-[calc(100vh-8.5rem)] min-h-[460px]"
      aria-labelledby="accept-students-heading"
    >
      <div className="shrink-0 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="accept-students-heading" className="font-serif text-2xl font-semibold text-[#132337]">
              Accept Students
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Passed admission exam applicants for{" "}
              <span className="font-medium text-[#132337]">{data?.course.name ?? "your course"}</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!data ? (
              <div className="h-8 w-52 animate-pulse rounded-full bg-slate-200" />
            ) : (
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-[#132337]">
                {counts.total} passed · {counts.accepted} accepted · {counts.pending} pending
              </span>
            )}
            {selectedList.length > 0 && !data?.setupRequired && !isFinalized && (
              <>
                <button
                  type="button"
                  className={primary}
                  onClick={() =>
                    acceptStudents(
                      selectedList,
                      `Accepted ${selectedList.length} selected student${selectedList.length === 1 ? "" : "s"}.`
                    )
                  }
                >
                  Accept Selected ({selectedList.length})
                </button>
                <button
                  type="button"
                  className={secondary}
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </button>
              </>
            )}
            {pendingIds.length > 0 && !data?.setupRequired && !isFinalized && (
              <button
                type="button"
                className={secondary}
                disabled={queuedIds.size > 0}
                onClick={() =>
                  acceptStudents(
                    pendingIds,
                    `Accepted ${pendingIds.length} passed student${pendingIds.length === 1 ? "" : "s"}.`
                  )
                }
              >
                {queuedIds.size > 0 ? `Processing (${queuedIds.size})…` : `Accept All Pending (${pendingIds.length})`}
              </button>
            )}
            {data && !data.setupRequired && !isFinalized && (
              <button
                type="button"
                className={primary}
                disabled={!!busyId || queuedIds.size > 0}
                onClick={() => setConfirmSubmit(true)}
              >
                Submit Final List
              </button>
            )}
            {isFinalized && (
              <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                Final List Submitted
              </span>
            )}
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
            Database setup is required for Accept Students. Run{" "}
            <code className="font-mono text-xs">supabase/migrations/037_course_class_acceptances_policies.sql</code>{" "}
            and{" "}
            <code className="font-mono text-xs">supabase/migrations/038_course_acceptance_submissions.sql</code>{" "}
            in Supabase SQL Editor.
          </div>
        )}

        {isFinalized && (
          <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
            <strong>Final list submitted</strong>
            {data?.finalizedAt ? ` on ${new Date(data.finalizedAt).toLocaleString("en-PH")}` : ""}. No further changes can be made.
          </div>
        )}

        <div className="grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <input
            type="text"
            aria-label="Search passed students"
            className={field}
            placeholder="Search by student name, ID, or email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["all", `All Passed (${counts.total})`],
                ["pending", `Pending (${counts.pending})`],
                ["accepted", `Accepted (${counts.accepted})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={filter === key ? primary : secondary}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 flex-1 min-h-0 overflow-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs uppercase tracking-wide text-slate-600 shadow-[0_1px_0_0_rgb(226,232,240)]">
            <tr>
              <th className="w-10 px-4 py-3">
                {!isFinalized && (
                  <input
                    type="checkbox"
                    aria-label="Select all visible pending students"
                    className="h-4 w-4 rounded border-slate-300 accent-[#132337] cursor-pointer"
                    checked={allVisiblePendingSelected}
                    disabled={!visiblePendingIds.length}
                    onChange={toggleSelectAllVisible}
                  />
                )}
              </th>
              <th className="px-4 py-3">Student</th>
              <th className="px-4 py-3">Exam Score &amp; GPA</th>
              <th className="px-4 py-3">Review Status</th>
              <th className="px-4 py-3">Acceptance</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {!data && !error ? (
              Array.from({ length: 8 }).map((_, idx) => (
                <tr key={`skeleton-${idx}`} className="animate-pulse">
                  <td className="px-4 py-3">
                    <div className="h-4 w-4 rounded bg-slate-200" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-44 rounded bg-slate-200" />
                    <div className="mt-1.5 h-3 w-56 rounded bg-slate-100" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-4 w-32 rounded bg-slate-200" />
                    <div className="mt-1.5 h-3 w-24 rounded bg-slate-100" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-5 w-28 rounded-full bg-slate-200" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="h-5 w-20 rounded-full bg-slate-200" />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="ml-auto h-9 w-20 rounded-lg bg-slate-200" />
                  </td>
                </tr>
              ))
            ) : (
              <>
                {visibleStudents.map((student) => {
                  const isQueued = queuedIds.has(student.applicantId);
                  const isChecked = selectedIds.has(student.applicantId);
                  return (
                  <tr key={student.applicantId} className={`hover:bg-slate-50/70 ${isChecked ? "bg-slate-50" : ""}`}>
                    <td className="px-4 py-3">
                      {!isFinalized && !student.accepted && (
                        <input
                          type="checkbox"
                          aria-label={`Select ${student.name}`}
                          className="h-4 w-4 rounded border-slate-300 accent-[#132337] cursor-pointer"
                          checked={isChecked}
                          disabled={isQueued}
                          onChange={() => toggleSelect(student.applicantId)}
                        />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#132337]">{student.name}</div>
                      <div className="text-xs text-slate-500">
                        {student.applicantId} · {student.email}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <div className="font-semibold text-[#132337]">
                        GPA {student.computedGpa.toFixed(2)}
                        {student.minGpaRequired !== null ? ` (min ${student.minGpaRequired.toFixed(2)})` : ""}
                      </div>
                      <div className="text-slate-500">
                        Score: {student.totalScore} / {student.totalPossiblePoints}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          student.courseReviewStatus === "Verified & Approved"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {student.courseReviewStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {student.accepted ? (
                        <div>
                          <span className="inline-flex rounded-full bg-[#132337]/10 px-2.5 py-0.5 text-xs font-semibold text-[#132337]">
                            Accepted
                          </span>
                          {student.acceptedAt && (
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              {new Date(student.acceptedAt).toLocaleDateString("en-PH")}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {student.accepted ? (
                        <button
                          type="button"
                          disabled={isQueued || !!data?.setupRequired || isFinalized}
                          onClick={() => removeAcceptance(student)}
                          className={secondary}
                        >
                          {isQueued ? "Removing…" : "Remove"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isQueued || !!data?.setupRequired || isFinalized}
                          onClick={() =>
                            acceptStudents([student.applicantId], `Accepted ${student.name}.`)
                          }
                          className={primary}
                        >
                          {isQueued ? "Queued…" : "Accept"}
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })}
                {!visibleStudents.length && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      No passed students match your current filter.
                    </td>
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>

      {confirmSubmit && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-submit-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <h3 id="confirm-submit-title" className="font-serif text-xl font-semibold text-[#132337]">
              Submit Final Accepted Students List?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Once submitted, the accepted students list will be final and{" "}
              <strong className="text-[#132337]">no changes can be made afterward</strong>. You will not be able to accept or remove students after submission.
            </p>
            <div className="rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-700 flex items-center justify-between">
              <span>Course: <strong>{data?.course.name}</strong></span>
              <span><strong>{counts.accepted}</strong> accepted · <strong>{counts.pending}</strong> pending</span>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                className={secondary}
                disabled={busyId === "__finalize__"}
                onClick={() => setConfirmSubmit(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={primary}
                disabled={busyId === "__finalize__"}
                onClick={() => void finalizeList()}
              >
                {busyId === "__finalize__" ? "Submitting…" : "Confirm & Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
