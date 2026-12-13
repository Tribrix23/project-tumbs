"use client";

import { useEffect, useState } from "react";

type UploadedDoc = {
  fileName: string;
  url: string;
  uploadedAt?: string;
};

type EntranceDocRecord = {
  xray_doc: UploadedDoc | null;
  med_cert_doc: UploadedDoc | null;
  has_scholarship: boolean;
  scholarship_name: string;
  scholarship_doc: UploadedDoc | null;
  submitted_at?: string;
  updated_at?: string;
};

export function EntranceDocumentsForm({
  applicantId,
  applicantEmail,
}: {
  applicantId: string;
  applicantEmail: string;
}) {
  const [saved, setSaved] = useState<EntranceDocRecord | null>(null);
  const [deadlineAt, setDeadlineAt] = useState<string | null>(null);
  const [isPastDeadline, setIsPastDeadline] = useState(false);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);

  const [xrayFile, setXrayFile] = useState<File | null>(null);
  const [medCertFile, setMedCertFile] = useState<File | null>(null);
  const [hasScholarship, setHasScholarship] = useState(false);
  const [scholarshipName, setScholarshipName] = useState("");
  const [scholarshipFile, setScholarshipFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const params = new URLSearchParams();
        if (applicantId) params.set("applicantId", applicantId);
        if (applicantEmail) params.set("applicantEmail", applicantEmail);
        const res = await fetch(`/api/portal/entrance-documents?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load entrance documents.");
        if (controller.signal.aborted) return;
        setSetupRequired(Boolean(data.setupRequired));
        const nextDeadline = typeof data.deadlineAt === "string" ? data.deadlineAt : null;
        setDeadlineAt(nextDeadline);
        setIsPastDeadline(!!nextDeadline && Date.now() > new Date(nextDeadline).getTime());
        if (data.document) {
          const doc = data.document as EntranceDocRecord;
          setSaved(doc);
          setHasScholarship(Boolean(doc.has_scholarship));
          setScholarshipName(doc.scholarship_name ?? "");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Could not load entrance documents.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [applicantId, applicantEmail]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setNotice("");

    if (!xrayFile && !saved?.xray_doc) {
      setError("Please upload your X-Ray result.");
      return;
    }
    if (!medCertFile && !saved?.med_cert_doc) {
      setError("Please upload your Medical Certificate (Med Cert).");
      return;
    }
    if (hasScholarship && !scholarshipName.trim()) {
      setError("Please enter the name of your scholarship.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("applicantId", applicantId);
      formData.append("applicantEmail", applicantEmail);
      formData.append("hasScholarship", String(hasScholarship));
      formData.append("scholarshipName", scholarshipName.trim());
      if (xrayFile) formData.append("xrayFile", xrayFile);
      if (medCertFile) formData.append("medCertFile", medCertFile);
      if (hasScholarship && scholarshipFile) formData.append("scholarshipFile", scholarshipFile);

      const res = await fetch("/api/portal/entrance-documents", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not upload entrance documents.");

      setSaved(data.document as EntranceDocRecord);
      setXrayFile(null);
      setMedCertFile(null);
      setScholarshipFile(null);
      setNotice("Entrance documents saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload entrance documents.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 border-t border-[#132337]/10 pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#132337]">
            Medical &amp; Scholarship Requirements Upload
          </h3>
          <p className="mt-1 text-xs text-[#132337]/70">
            Upload your X-Ray and Medical Certificate (PDF or image, max 10 MB each). Optionally declare any scholarship below.
          </p>
        </div>
        {deadlineAt && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isPastDeadline ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"
            }`}
          >
            Deadline: {new Date(deadlineAt).toLocaleString("en-PH")}
          </span>
        )}
      </div>

      {isPastDeadline && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs sm:text-sm text-red-800">
          The submission deadline for entrance documents has passed.
        </p>
      )}

      {setupRequired && (
        <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          Entrance document storage requires administrator setup (migration 039).
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs sm:text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs sm:text-sm text-emerald-900">
          {notice}
        </p>
      )}

      {loading ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
          <div className="h-14 rounded-xl bg-slate-100" />
        </div>
      ) : (
        <fieldset disabled={isPastDeadline || submitting || setupRequired} className="space-y-5 disabled:opacity-60">
          <div className="grid gap-4 sm:grid-cols-2">
            {/* X-Ray Upload */}
            <div className="rounded-xl border border-[#132337]/15 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="entrance-xray" className="text-xs sm:text-sm font-semibold text-[#132337]">
                  X-Ray Result <span className="text-red-600">*</span>
                </label>
                {saved?.xray_doc && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Uploaded
                  </span>
                )}
              </div>
              <input
                id="entrance-xray"
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setXrayFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-[#132337]/80 file:mr-3 file:rounded-lg file:border-0 file:bg-[#132337] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0c1826] cursor-pointer"
              />
              {xrayFile ? (
                <p className="text-[11px] text-[#132337]/75 truncate">Selected: {xrayFile.name}</p>
              ) : saved?.xray_doc ? (
                <p className="text-[11px] text-[#132337]/75 truncate">
                  Current:{" "}
                  <a
                    href={saved.xray_doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-medium text-[#132337]"
                  >
                    {saved.xray_doc.fileName}
                  </a>
                </p>
              ) : (
                <p className="text-[11px] text-[#132337]/55">No file uploaded yet.</p>
              )}
            </div>

            {/* Medical Certificate Upload */}
            <div className="rounded-xl border border-[#132337]/15 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="entrance-medcert" className="text-xs sm:text-sm font-semibold text-[#132337]">
                  Medical Certificate (Med Cert) <span className="text-red-600">*</span>
                </label>
                {saved?.med_cert_doc && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Uploaded
                  </span>
                )}
              </div>
              <input
                id="entrance-medcert"
                type="file"
                accept=".pdf,image/*"
                onChange={(e) => setMedCertFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-[#132337]/80 file:mr-3 file:rounded-lg file:border-0 file:bg-[#132337] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0c1826] cursor-pointer"
              />
              {medCertFile ? (
                <p className="text-[11px] text-[#132337]/75 truncate">Selected: {medCertFile.name}</p>
              ) : saved?.med_cert_doc ? (
                <p className="text-[11px] text-[#132337]/75 truncate">
                  Current:{" "}
                  <a
                    href={saved.med_cert_doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-medium text-[#132337]"
                  >
                    {saved.med_cert_doc.fileName}
                  </a>
                </p>
              ) : (
                <p className="text-[11px] text-[#132337]/55">No file uploaded yet.</p>
              )}
            </div>
          </div>

          {/* Optional Scholarship */}
          <div className="rounded-xl border border-[#132337]/15 bg-[#f4f6f9]/60 p-4 space-y-3">
            <label className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#132337] cursor-pointer">
              <input
                type="checkbox"
                checked={hasScholarship}
                onChange={(e) => setHasScholarship(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#132337]"
              />
              I have a scholarship (optional)
            </label>

            {hasScholarship && (
              <div className="grid gap-4 sm:grid-cols-2 pt-1">
                <label className="grid gap-1 text-xs sm:text-sm font-medium text-[#132337]">
                  <span>
                    What is your scholarship? <span className="text-red-600">*</span>
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    placeholder="e.g. DOST-SEI, CHED UniFAST, Academic Merit"
                    value={scholarshipName}
                    onChange={(e) => setScholarshipName(e.target.value)}
                    className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#132337] focus:outline-none"
                  />
                </label>

                <div className="grid gap-1 text-xs sm:text-sm font-medium text-[#132337]">
                  <label htmlFor="entrance-scholarship-doc">Scholarship Document (optional)</label>
                  <input
                    id="entrance-scholarship-doc"
                    type="file"
                    accept=".pdf,image/*"
                    onChange={(e) => setScholarshipFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-[#132337]/80 file:mr-3 file:rounded-lg file:border-0 file:bg-[#132337] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0c1826] cursor-pointer"
                  />
                  {scholarshipFile ? (
                    <p className="text-[11px] text-[#132337]/75 truncate">
                      Selected: {scholarshipFile.name}
                    </p>
                  ) : saved?.scholarship_doc ? (
                    <p className="text-[11px] text-[#132337]/75 truncate">
                      Current:{" "}
                      <a
                        href={saved.scholarship_doc.url}
                        target="_blank"
                        rel="noreferrer"
                        className="underline font-medium text-[#132337]"
                      >
                        {saved.scholarship_doc.fileName}
                      </a>
                    </p>
                  ) : null}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#132337]/60">
              {isPastDeadline
                ? "Submission is closed because the deadline has passed."
                : saved?.updated_at
                  ? `Last saved ${new Date(saved.updated_at).toLocaleString("en-PH")}`
                  : "Submit your X-Ray and Medical Certificate to complete clearance."}
            </p>
            <button
              type="submit"
              disabled={submitting || setupRequired || isPastDeadline}
              className="rounded-lg bg-[#132337] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#0c1826] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {isPastDeadline
                ? "Submission Closed"
                : submitting
                  ? "Uploading…"
                  : saved
                    ? "Update Entrance Documents"
                    : "Submit Entrance Documents"}
            </button>
          </div>
        </fieldset>
      )}
    </form>
  );
}
