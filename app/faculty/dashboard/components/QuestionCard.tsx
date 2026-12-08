"use client";

import { useState, type ChangeEvent } from "react";
import {
  createId,
  formatDurationShort,
  getSectionDurationSeconds,
  type AttachedLink,
  type QuestionType,
  type TestQuestion,
} from "@/lib/admission-test";
import { MarkdownMath, MarkdownMathEditor } from "./MarkdownMath";

const QUESTION_TYPE_LABELS: { value: QuestionType; label: string }[] = [
  { value: "multiple_choice", label: "Multiple Choice" },
  { value: "checkboxes", label: "Checkboxes (Multi-Select)" },
  { value: "dropdown", label: "Dropdown" },
  { value: "short_answer", label: "Short Answer" },
  { value: "paragraph", label: "Paragraph / Essay" },
  { value: "true_false", label: "True / False" },
  { value: "linear_scale", label: "Linear Scale" },
  { value: "section_break", label: "Section Header" },
];

export function QuestionCard({
  question,
  index,
  totalCount,
  isActive,
  onSelect,
  onDone,
  onChange,
  onDuplicate,
  onDelete,
  onMove,
}: {
  question: TestQuestion;
  index: number;
  totalCount: number;
  isActive: boolean;
  onSelect: () => void;
  onDone: () => void;
  onChange: (updated: TestQuestion) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: "up" | "down") => void;
}) {
  const [showImagePanel, setShowImagePanel] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [imageError, setImageError] = useState("");

  const [showLinkPanel, setShowLinkPanel] = useState(false);
  const [linkLabelInput, setLinkLabelInput] = useState("");
  const [linkUrlInput, setLinkUrlInput] = useState("");
  const [linkError, setLinkError] = useState("");

  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [showDescriptionEditor, setShowDescriptionEditor] = useState(
    Boolean(question.description?.trim())
  );

  const isSection = question.type === "section_break";
  const hasOptions =
    question.type === "multiple_choice" ||
    question.type === "checkboxes" ||
    question.type === "dropdown" ||
    question.type === "true_false";

  const handleTypeChange = (nextType: QuestionType) => {
    let nextOptions = question.options;
    let nextCorrect = question.correctOptionIds;

    if (nextType === "true_false") {
      nextOptions = [
        { id: createId("opt"), text: "True" },
        { id: createId("opt"), text: "False" },
      ];
      nextCorrect = [nextOptions[0].id];
    } else if (
      (nextType === "multiple_choice" ||
        nextType === "checkboxes" ||
        nextType === "dropdown") &&
      nextOptions.length === 0
    ) {
      nextOptions = [
        { id: createId("opt"), text: "Option 1" },
        { id: createId("opt"), text: "Option 2" },
      ];
      nextCorrect = [];
    } else if (nextType === "section_break") {
      nextOptions = [];
      nextCorrect = [];
    }

    onChange({
      ...question,
      type: nextType,
      options: nextOptions,
      correctOptionIds: nextCorrect,
      points: nextType === "section_break" ? 0 : question.points || 1,
      scaleMin:
        nextType === "linear_scale" ? question.scaleMin ?? 1 : question.scaleMin,
      scaleMax:
        nextType === "linear_scale" ? question.scaleMax ?? 5 : question.scaleMax,
    });
  };

  const handleImageFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setImageError("Please select a valid image file (PNG, JPG, GIF, WebP).");
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setImageError("Image must be under 2.5 MB for local storage.");
      return;
    }
    setImageError("");
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onChange({
          ...question,
          image: {
            url: reader.result,
            alt: file.name,
            caption: question.image?.caption ?? "",
          },
        });
        setShowImagePanel(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAttachImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed || !/^https?:\/\/.+/i.test(trimmed)) {
      setImageError("Enter a valid http:// or https:// image URL.");
      return;
    }
    setImageError("");
    onChange({
      ...question,
      image: {
        url: trimmed,
        alt: "Question figure",
        caption: question.image?.caption ?? "",
      },
    });
    setImageUrlInput("");
    setShowImagePanel(false);
  };

  const handleAddLink = () => {
    const url = linkUrlInput.trim();
    if (!url || !/^https?:\/\/.+/i.test(url)) {
      setLinkError("Enter a valid URL starting with http:// or https://");
      return;
    }
    const label = linkLabelInput.trim() || url;
    const newLink: AttachedLink = {
      id: createId("lnk"),
      label,
      url,
    };
    onChange({
      ...question,
      links: [...question.links, newLink],
    });
    setLinkLabelInput("");
    setLinkUrlInput("");
    setLinkError("");
    setShowLinkPanel(false);
  };

  const toggleCorrectOption = (optId: string) => {
    if (question.type === "checkboxes") {
      const exists = question.correctOptionIds.includes(optId);
      onChange({
        ...question,
        correctOptionIds: exists
          ? question.correctOptionIds.filter((id) => id !== optId)
          : [...question.correctOptionIds, optId],
      });
    } else {
      onChange({
        ...question,
        correctOptionIds: [optId],
      });
    }
  };

  const addOption = () => {
    onChange({
      ...question,
      options: [
        ...question.options,
        { id: createId("opt"), text: `Option ${question.options.length + 1}` },
      ],
    });
  };

  const updateOptionText = (optId: string, text: string) => {
    onChange({
      ...question,
      options: question.options.map((o) => (o.id === optId ? { ...o, text } : o)),
    });
  };

  const removeOption = (optId: string) => {
    onChange({
      ...question,
      options: question.options.filter((o) => o.id !== optId),
      correctOptionIds: question.correctOptionIds.filter((id) => id !== optId),
    });
  };

  return (
    <div
      data-question-card="true"
      onClick={() => {
        if (!isActive) onSelect();
      }}
      className={`group relative rounded-2xl bg-white transition-all border ${
        isActive
          ? "border-[#d4a037] ring-2 ring-[#d4a037]/20 shadow-md"
          : "border-[#132337]/10 shadow-xs hover:border-[#d4a037]/60 hover:shadow-sm cursor-pointer"
      }`}
    >
      {/* Left accent bar (Google Forms signature) */}
      <div
        className={`absolute left-0 top-3 bottom-3 w-1 rounded-r-full transition-colors ${
          isSection
            ? "bg-[#132337]"
            : isActive
            ? "bg-[#d4a037]"
            : "bg-transparent group-hover:bg-[#132337]/20"
        }`}
      />

      <div className="p-5 sm:p-6 pl-6 sm:pl-7">
        {/* Card Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                isSection
                  ? "bg-[#132337] text-[#d4a037]"
                  : "bg-[#f4f6f9] text-[#132337]/75"
              }`}
            >
              {isSection ? "Section" : `Item ${index + 1}`}
            </span>
            {!isSection ? (
              <span className="text-xs font-semibold text-[#b5831d]">
                {question.points} {question.points === 1 ? "pt" : "pts"}
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  getSectionDurationSeconds(question) > 0
                    ? "bg-[#d4a037]/20 text-[#8a6510]"
                    : "bg-[#f4f6f9] text-[#132337]/60"
                }`}
              >
                ⏱{" "}
                {getSectionDurationSeconds(question) > 0
                  ? `${formatDurationShort(getSectionDurationSeconds(question))} section timer`
                  : "Uses overall exam timer"}
              </span>
            )}
          </div>

          {isActive ? (
            <div
              className="flex flex-wrap items-center gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <select
                value={question.type}
                onChange={(e) =>
                  handleTypeChange(e.target.value as QuestionType)
                }
                className="rounded-lg border border-[#132337]/20 bg-[#f4f6f9] px-3 py-1.5 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none cursor-pointer"
              >
                {QUESTION_TYPE_LABELS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onDone}
                className="rounded-lg bg-[#132337] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
                title="Finish editing and preview"
              >
                ✓ Done
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="opacity-0 group-hover:opacity-100 transition-opacity rounded-full bg-[#d4a037]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9c6e12]">
                Click to edit
              </span>
              <span className="text-xs font-medium text-[#132337]/50">
                {
                  QUESTION_TYPE_LABELS.find((t) => t.value === question.type)
                    ?.label
                }
              </span>
            </div>
          )}
        </div>

        {/* Question Title & Description */}
        {isActive ? (
          <div className="space-y-3" onClick={(e) => e.stopPropagation()}>
            <MarkdownMathEditor
              label={isSection ? "Section Title" : "Question Prompt"}
              value={question.title}
              onChange={(title) => onChange({ ...question, title })}
              rows={isSection ? 2 : 3}
              placeholder={
                isSection
                  ? "Section title (e.g., Section 1: Quantitative Reasoning)"
                  : "Enter question prompt. Supports Markdown & LaTeX ($x^2$, $$\\frac{a}{b}$$)"
              }
            />

            {showDescriptionEditor ? (
              <div className="space-y-1">
                <MarkdownMathEditor
                  label="Description / Hint"
                  value={question.description ?? ""}
                  onChange={(description) =>
                    onChange({ ...question, description })
                  }
                  rows={2}
                  placeholder="Optional instructions, reading passage, or hint..."
                />
              </div>
            ) : null}

            {/* Attachment & Helper Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!showDescriptionEditor && (
                <button
                  type="button"
                  onClick={() => setShowDescriptionEditor(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#132337]/15 bg-[#f4f6f9] px-3 py-1.5 text-xs font-semibold text-[#132337] hover:border-[#d4a037] hover:bg-[#d4a037]/10 transition-colors cursor-pointer"
                >
                  <span>📝</span>
                  <span>Add Hint / Passage</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowImagePanel((p) => !p);
                  setShowLinkPanel(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  showImagePanel
                    ? "border-[#132337] bg-[#132337] text-white"
                    : "border-[#132337]/15 bg-[#f4f6f9] text-[#132337] hover:border-[#d4a037] hover:bg-[#d4a037]/10"
                }`}
              >
                <span>🖼</span>
                <span>{question.image ? "Change Image" : "Attach Image"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowLinkPanel((p) => !p);
                  setShowImagePanel(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  showLinkPanel
                    ? "border-[#132337] bg-[#132337] text-white"
                    : "border-[#132337]/15 bg-[#f4f6f9] text-[#132337] hover:border-[#d4a037] hover:bg-[#d4a037]/10"
                }`}
              >
                <span>🔗</span>
                <span>Attach Link</span>
              </button>
            </div>

            {/* Image Attachment Panel */}
            {showImagePanel && (
              <div className="rounded-xl border border-[#d4a037]/50 bg-[#f4f6f9] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#132337]">
                    Attach Image to Question
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowImagePanel(false)}
                    className="text-xs font-semibold text-[#132337]/60 hover:text-[#132337] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#132337]/30 bg-white p-3 text-center cursor-pointer hover:border-[#d4a037]">
                    <span className="text-xs font-semibold text-[#132337]">
                      Upload Image File
                    </span>
                    <span className="text-[11px] text-[#132337]/55 mt-0.5">
                      PNG, JPG, WebP (max 2.5 MB)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileUpload}
                      className="hidden"
                    />
                  </label>
                  <div className="flex flex-col justify-between gap-2 rounded-lg border border-[#132337]/15 bg-white p-3">
                    <span className="text-xs font-semibold text-[#132337]">
                      Or Paste Image URL
                    </span>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={imageUrlInput}
                        onChange={(e) => setImageUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAttachImageUrl();
                          }
                        }}
                        placeholder="https://..."
                        className="flex-1 rounded-md border border-[#132337]/20 px-2.5 py-1 text-xs focus:border-[#d4a037] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAttachImageUrl}
                        className="rounded-md bg-[#132337] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
                {imageError && (
                  <p className="text-xs font-medium text-red-600">
                    {imageError}
                  </p>
                )}
              </div>
            )}

            {/* Link Attachment Panel */}
            {showLinkPanel && (
              <div className="rounded-xl border border-[#d4a037]/50 bg-[#f4f6f9] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#132337]">
                    Attach Reference Link
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowLinkPanel(false)}
                    className="text-xs font-semibold text-[#132337]/60 hover:text-[#132337] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={linkLabelInput}
                    onChange={(e) => setLinkLabelInput(e.target.value)}
                    placeholder="Link label (e.g., Periodic Table PDF)"
                    className="rounded-lg border border-[#132337]/20 bg-white px-3 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={linkUrlInput}
                      onChange={(e) => setLinkUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddLink();
                        }
                      }}
                      placeholder="https://example.com/resource"
                      className="flex-1 rounded-lg border border-[#132337]/20 bg-white px-3 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddLink}
                      className="rounded-lg bg-[#132337] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
                    >
                      Attach
                    </button>
                  </div>
                </div>
                {linkError && (
                  <p className="text-xs font-medium text-red-600">{linkError}</p>
                )}
              </div>
            )}

            {isSection && (
              <div className="mt-3 rounded-xl border border-[#132337]/15 bg-[#f4f6f9] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#132337]">
                      ⏱ Section Time Limit (Optional)
                    </p>
                    <p className="text-[11px] text-[#132337]/65">
                      Set a custom countdown for this section (auto-advances
                      when time expires). Leave at 0 to use the overall exam
                      timer.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={240}
                        value={question.sectionTimeLimitMinutes ?? 0}
                        onChange={(e) =>
                          onChange({
                            ...question,
                            sectionTimeLimitMinutes: Math.max(
                              0,
                              Math.min(240, Math.floor(Number(e.target.value) || 0))
                            ),
                          })
                        }
                        className="w-16 rounded-md border border-[#132337]/20 bg-white px-2 py-1 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none"
                      />
                      <span className="text-xs font-medium text-[#132337]/70">
                        min
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={59}
                        value={question.sectionTimeLimitSeconds ?? 0}
                        onChange={(e) =>
                          onChange({
                            ...question,
                            sectionTimeLimitSeconds: Math.max(
                              0,
                              Math.min(59, Math.floor(Number(e.target.value) || 0))
                            ),
                          })
                        }
                        className="w-16 rounded-md border border-[#132337]/20 bg-white px-2 py-1 text-xs font-semibold text-[#132337] focus:border-[#d4a037] focus:outline-none"
                      />
                      <span className="text-xs font-medium text-[#132337]/70">
                        sec
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 5, 10, 15, 20, 30].map((mins) => {
                    const active =
                      (question.sectionTimeLimitMinutes ?? 0) === mins &&
                      (question.sectionTimeLimitSeconds ?? 0) === 0;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...question,
                            sectionTimeLimitMinutes: mins,
                            sectionTimeLimitSeconds: 0,
                          })
                        }
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? "bg-[#132337] text-white"
                            : "bg-white text-[#132337] border border-[#132337]/15 hover:bg-[#132337]/5"
                        }`}
                      >
                        {mins === 0 ? "No Section Timer" : `${mins} min`}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div>
            <MarkdownMath
              content={question.title || "*Untitled Question*"}
              className={
                isSection
                  ? "font-serif text-lg font-semibold text-[#132337]"
                  : "text-sm sm:text-base font-medium text-[#132337]"
              }
            />
            {question.description && (
              <MarkdownMath
                content={question.description}
                className="mt-1.5 text-xs sm:text-sm text-[#132337]/70"
              />
            )}
          </div>
        )}

        {/* Attached Image Preview */}
        {question.image && (
          <div
            className="mt-4 rounded-xl border border-[#132337]/10 bg-[#f4f6f9] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={question.image.url}
              alt={question.image.alt || "Attached figure"}
              className="max-h-72 w-auto mx-auto rounded-lg object-contain bg-white border border-[#132337]/10"
            />
            {isActive ? (
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="text"
                  value={question.image.caption ?? ""}
                  onChange={(e) =>
                    onChange({
                      ...question,
                      image: { ...question.image!, caption: e.target.value },
                    })
                  }
                  placeholder="Optional image caption..."
                  className="flex-1 rounded-md border border-[#132337]/15 bg-white px-2.5 py-1 text-xs focus:border-[#d4a037] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onChange({ ...question, image: undefined })}
                  className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  Remove Image
                </button>
              </div>
            ) : (
              question.image.caption && (
                <p className="mt-2 text-center text-xs text-[#132337]/65">
                  {question.image.caption}
                </p>
              )
            )}
          </div>
        )}

        {/* Attached Links */}
        {question.links.length > 0 && (
          <div
            className="mt-3 flex flex-wrap gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            {question.links.map((lnk) => (
              <div
                key={lnk.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#132337]/15 bg-[#f4f6f9] px-3 py-1 text-xs"
              >
                <span>🔗</span>
                <a
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#132337] hover:text-[#b5831d] underline underline-offset-2"
                >
                  {lnk.label}
                </a>
                {isActive && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...question,
                        links: question.links.filter((l) => l.id !== lnk.id),
                      })
                    }
                    className="ml-1 text-[#132337]/50 hover:text-red-600 font-bold cursor-pointer"
                    title="Remove link"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Options / Input Preview */}
        {!isSection && (
          <div className="mt-4" onClick={(e) => e.stopPropagation()}>
            {hasOptions && (
              <div className="space-y-2">
                {question.options.map((opt, oIdx) => {
                  const isCorrect = question.correctOptionIds.includes(opt.id);
                  return (
                    <div
                      key={opt.id}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors ${
                        isCorrect
                          ? "border-emerald-300 bg-emerald-50/60"
                          : "border-[#132337]/10 bg-[#fcfcfd]"
                      }`}
                    >
                      <span className="text-xs font-bold text-[#132337]/45 w-5 text-center">
                        {question.type === "checkboxes"
                          ? "☐"
                          : question.type === "dropdown"
                          ? `${oIdx + 1}.`
                          : "○"}
                      </span>

                      {isActive && question.type !== "true_false" ? (
                        <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2">
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) =>
                              updateOptionText(opt.id, e.target.value)
                            }
                            placeholder={`Option ${oIdx + 1} (supports $math$)`}
                            className="flex-1 rounded-md border border-[#132337]/15 bg-white px-2.5 py-1 text-xs sm:text-sm focus:border-[#d4a037] focus:outline-none"
                          />
                          {opt.text.includes("$") && (
                            <div className="rounded-md bg-white px-2 py-0.5 border border-[#132337]/10 text-xs">
                              <MarkdownMath content={opt.text} />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="flex-1 text-sm">
                          <MarkdownMath content={opt.text} />
                        </div>
                      )}

                      {isActive && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleCorrectOption(opt.id)}
                            title={
                              isCorrect
                                ? "Marked as correct answer"
                                : "Mark as correct answer"
                            }
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              isCorrect
                                ? "bg-emerald-600 text-white"
                                : "border border-[#132337]/15 bg-white text-[#132337]/65 hover:border-emerald-500 hover:text-emerald-700"
                            }`}
                          >
                            {isCorrect ? "✓ Correct" : "Mark Key"}
                          </button>

                          {question.type !== "true_false" &&
                            question.options.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeOption(opt.id)}
                                className="rounded-md px-2 py-1 text-xs text-[#132337]/50 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                                title="Delete option"
                              >
                                ✕
                              </button>
                            )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {isActive && question.type !== "true_false" && (
                  <button
                    type="button"
                    onClick={addOption}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#132337]/25 px-3 py-1.5 text-xs font-semibold text-[#132337]/75 hover:border-[#d4a037] hover:text-[#132337] cursor-pointer"
                  >
                    + Add Option
                  </button>
                )}
              </div>
            )}

            {question.type === "short_answer" && (
              <div className="rounded-xl border border-dashed border-[#132337]/20 bg-[#f4f6f9]/60 p-3 space-y-2">
                <p className="text-xs text-[#132337]/55">
                  Short answer text field (applicant types a brief response)
                </p>
                {isActive && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label className="text-xs font-semibold text-[#132337]">
                      Auto-grade Exact Answer (Optional):
                    </label>
                    <input
                      type="text"
                      value={question.correctTextAnswer ?? ""}
                      onChange={(e) =>
                        onChange({
                          ...question,
                          correctTextAnswer: e.target.value,
                        })
                      }
                      placeholder="e.g., 3 or Manila (case-insensitive)"
                      className="flex-1 rounded-md border border-[#132337]/20 bg-white px-2.5 py-1 text-xs focus:border-[#d4a037] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            {question.type === "paragraph" && (
              <div className="rounded-xl border border-dashed border-[#132337]/20 bg-[#f4f6f9]/60 p-3">
                <p className="text-xs text-[#132337]/55">
                  Long-form essay response area (manually graded by Faculty
                  Committee)
                </p>
              </div>
            )}

            {question.type === "linear_scale" && (
              <div className="rounded-xl border border-[#132337]/10 bg-[#f4f6f9]/60 p-3 space-y-3">
                {isActive ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/70">
                        Min
                      </label>
                      <select
                        value={question.scaleMin ?? 1}
                        onChange={(e) =>
                          onChange({
                            ...question,
                            scaleMin: Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full rounded-md border border-[#132337]/20 bg-white px-2 py-1 text-xs"
                      >
                        <option value={0}>0</option>
                        <option value={1}>1</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/70">
                        Max
                      </label>
                      <select
                        value={question.scaleMax ?? 5}
                        onChange={(e) =>
                          onChange({
                            ...question,
                            scaleMax: Number(e.target.value),
                          })
                        }
                        className="mt-1 w-full rounded-md border border-[#132337]/20 bg-white px-2 py-1 text-xs"
                      >
                        {[3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/70">
                        Low Label
                      </label>
                      <input
                        type="text"
                        value={question.scaleMinLabel ?? ""}
                        onChange={(e) =>
                          onChange({
                            ...question,
                            scaleMinLabel: e.target.value,
                          })
                        }
                        placeholder="e.g., Strongly Disagree"
                        className="mt-1 w-full rounded-md border border-[#132337]/20 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#132337]/70">
                        High Label
                      </label>
                      <input
                        type="text"
                        value={question.scaleMaxLabel ?? ""}
                        onChange={(e) =>
                          onChange({
                            ...question,
                            scaleMaxLabel: e.target.value,
                          })
                        }
                        placeholder="e.g., Strongly Agree"
                        className="mt-1 w-full rounded-md border border-[#132337]/20 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs text-[#132337]/70">
                    <span>{question.scaleMinLabel || question.scaleMin || 1}</span>
                    <div className="flex gap-2">
                      {Array.from(
                        {
                          length:
                            (question.scaleMax ?? 5) -
                            (question.scaleMin ?? 1) +
                            1,
                        },
                        (_, i) => (question.scaleMin ?? 1) + i
                      ).map((n) => (
                        <span
                          key={n}
                          className="h-7 w-7 rounded-full border border-[#132337]/20 bg-white flex items-center justify-center font-semibold"
                        >
                          {n}
                        </span>
                      ))}
                    </div>
                    <span>{question.scaleMaxLabel || question.scaleMax || 5}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Active Card Footer: Points, Answer Key Explanation, Reorder, Duplicate, Delete, Required */}
        {isActive && (
          <div
            className="mt-5 pt-4 border-t border-[#132337]/10 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            {showAnswerKey && !isSection && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                    Answer Key &amp; Solution Explanation
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-[#132337]">
                      Points:
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={question.points}
                      onChange={(e) =>
                        onChange({
                          ...question,
                          points: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-16 rounded-md border border-[#132337]/20 bg-white px-2 py-1 text-xs font-semibold text-center"
                    />
                  </div>
                </div>
                <MarkdownMathEditor
                  label="Explanation (Shown after submission)"
                  value={question.explanation ?? ""}
                  onChange={(explanation) =>
                    onChange({ ...question, explanation })
                  }
                  rows={2}
                  placeholder="Explain the step-by-step solution using Markdown & LaTeX..."
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {!isSection && (
                  <button
                    type="button"
                    onClick={() => setShowAnswerKey((p) => !p)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      showAnswerKey
                        ? "bg-emerald-600 text-white"
                        : "border border-[#132337]/20 text-[#132337] hover:bg-[#f4f6f9]"
                    }`}
                  >
                    ✓ Answer Key ({question.points} pts)
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => onMove("up")}
                  className="rounded-md border border-[#132337]/15 px-2.5 py-1 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={index === totalCount - 1}
                  onClick={() => onMove("down")}
                  className="rounded-md border border-[#132337]/15 px-2.5 py-1 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={onDuplicate}
                  className="rounded-md border border-[#132337]/15 px-2.5 py-1 text-xs font-semibold text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
