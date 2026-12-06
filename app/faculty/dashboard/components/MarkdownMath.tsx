"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      output: "html",
    });
  } catch {
    return `<code class="text-red-600">${escapeHtml(tex)}</code>`;
  }
}

function renderInlineMarkdown(
  text: string,
  codeTokens: string[]
): string {
  // Extract inline code `...` if not already tokenized
  let working = text.replace(/`([^`]+)`/g, (_, code: string) => {
    const idx = codeTokens.length;
    codeTokens.push(
      `<code class="rounded bg-[#132337]/8 px-1.5 py-0.5 font-mono text-[0.85em] text-[#132337]">${escapeHtml(
        code
      )}</code>`
    );
    return `\u0000CODE${idx}\u0000`;
  });

  // Extract inline math $...$ (ignoring escaped \$)
  const mathTokens: string[] = [];
  working = working.replace(
    /(?<!\\)\$(?!\$)((?:\\.|[^$\n])+?)(?<!\\)\$/g,
    (_, tex: string) => {
      const idx = mathTokens.length;
      mathTokens.push(
        `<span class="inline-block align-middle mx-0.5">${renderKatexSafe(
          tex,
          false
        )}</span>`
      );
      return `\u0000MATH${idx}\u0000`;
    }
  );

  working = escapeHtml(working);
  working = working.replace(/\\\$/g, "$");

  working = working.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" class="font-medium text-[#b5831d] underline decoration-[#d4a037]/60 underline-offset-2 hover:text-[#132337]">$1</a>'
  );

  working = working.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  working = working.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  working = working.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  working = working.replace(/_([^_]+)_/g, "<em>$1</em>");
  working = working.replace(/~~([^~]+)~~/g, "<del>$1</del>");

  working = working.replace(/\u0000MATH(\d+)\u0000/g, (_, idx: string) => {
    return mathTokens[Number(idx)] ?? "";
  });
  working = working.replace(/\u0000CODE(\d+)\u0000/g, (_, idx: string) => {
    return codeTokens[Number(idx)] ?? "";
  });

  return working;
}

export function markdownMathToHtml(source: string): string {
  if (!source.trim()) return "";

  // 1. Protect fenced code blocks ```...```
  const codeBlocks: string[] = [];
  let text = source.replace(
    /```[\w-]*\n([\s\S]*?)```/g,
    (_, code: string) => {
      const idx = codeBlocks.length;
      codeBlocks.push(
        `<pre class="my-2 overflow-x-auto rounded-lg bg-[#0c1826] p-3 font-mono text-xs text-white/90"><code>${escapeHtml(
          code.replace(/\n$/, "")
        )}</code></pre>`
      );
      return `\n\u0000CBLOCK${idx}\u0000\n`;
    }
  );

  // 2. Protect inline code `...` BEFORE extracting $$...$$ display math
  const codeTokens: string[] = [];
  text = text.replace(/`([^`\n]+)`/g, (_, code: string) => {
    const idx = codeTokens.length;
    codeTokens.push(
      `<code class="rounded bg-[#132337]/8 px-1.5 py-0.5 font-mono text-[0.85em] text-[#132337]">${escapeHtml(
        code
      )}</code>`
    );
    return `\u0000CODE${idx}\u0000`;
  });

  // 3. Extract display math blocks $$...$$
  const displayMathBlocks: string[] = [];
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, tex: string) => {
    const idx = displayMathBlocks.length;
    displayMathBlocks.push(
      `<div class="my-2.5 overflow-x-auto py-1 text-center">${renderKatexSafe(
        tex,
        true
      )}</div>`
    );
    return `\n\u0000DMATH${idx}\u0000\n`;
  });

  const lines = text.split(/\r?\n/);
  const htmlParts: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      htmlParts.push("</ul>");
      inUl = false;
    }
    if (inOl) {
      htmlParts.push("</ol>");
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line) {
      closeLists();
      continue;
    }

    const cblockMatch = line.match(/^\u0000CBLOCK(\d+)\u0000$/);
    if (cblockMatch) {
      closeLists();
      htmlParts.push(codeBlocks[Number(cblockMatch[1])] ?? "");
      continue;
    }

    const dmathMatch = line.match(/^\u0000DMATH(\d+)\u0000$/);
    if (dmathMatch) {
      closeLists();
      htmlParts.push(displayMathBlocks[Number(dmathMatch[1])] ?? "");
      continue;
    }

    if (line.startsWith("### ")) {
      closeLists();
      htmlParts.push(
        `<h4 class="mt-2 mb-1 font-serif text-base font-semibold text-[#132337]">${renderInlineMarkdown(
          line.slice(4),
          codeTokens
        )}</h4>`
      );
      continue;
    }
    if (line.startsWith("## ")) {
      closeLists();
      htmlParts.push(
        `<h3 class="mt-2 mb-1 font-serif text-lg font-semibold text-[#132337]">${renderInlineMarkdown(
          line.slice(3),
          codeTokens
        )}</h3>`
      );
      continue;
    }
    if (line.startsWith("# ")) {
      closeLists();
      htmlParts.push(
        `<h2 class="mt-2 mb-1 font-serif text-xl font-semibold text-[#132337]">${renderInlineMarkdown(
          line.slice(2),
          codeTokens
        )}</h2>`
      );
      continue;
    }

    if (line.startsWith("> ")) {
      closeLists();
      htmlParts.push(
        `<blockquote class="my-2 border-l-3 border-[#d4a037] bg-[#f4f6f9] pl-3 py-1.5 text-sm italic text-[#132337]/85">${renderInlineMarkdown(
          line.slice(2),
          codeTokens
        )}</blockquote>`
      );
      continue;
    }

    const ulMatch = line.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (inOl) {
        htmlParts.push("</ol>");
        inOl = false;
      }
      if (!inUl) {
        htmlParts.push('<ul class="my-1.5 list-disc pl-5 space-y-1">');
        inUl = true;
      }
      htmlParts.push(`<li>${renderInlineMarkdown(ulMatch[1], codeTokens)}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (inUl) {
        htmlParts.push("</ul>");
        inUl = false;
      }
      if (!inOl) {
        htmlParts.push('<ol class="my-1.5 list-decimal pl-5 space-y-1">');
        inOl = true;
      }
      htmlParts.push(`<li>${renderInlineMarkdown(olMatch[1], codeTokens)}</li>`);
      continue;
    }

    closeLists();
    let processed = renderInlineMarkdown(line, codeTokens);
    processed = processed.replace(
      /\u0000DMATH(\d+)\u0000/g,
      (_, idx: string) => displayMathBlocks[Number(idx)] ?? ""
    );
    processed = processed.replace(
      /\u0000CBLOCK(\d+)\u0000/g,
      (_, idx: string) => codeBlocks[Number(idx)] ?? ""
    );
    htmlParts.push(`<p class="my-1 leading-relaxed">${processed}</p>`);
  }

  closeLists();
  return htmlParts.join("");
}

export function MarkdownMath({
  content,
  className = "",
}: {
  content: string;
  className?: string;
}) {
  const html = useMemo(() => markdownMathToHtml(content), [content]);
  if (!content.trim()) return null;
  return (
    <div
      className={`markdown-math text-[#132337] ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

interface MathSymbolItem {
  label: string;
  preview: string;
  tex: string;
}

const MATH_CATEGORIES: { name: string; items: MathSymbolItem[] }[] = [
  {
    name: "Common",
    items: [
      { label: "Fraction", preview: "\\frac{a}{b}", tex: "$\\frac{a}{b}$" },
      { label: "Square Root", preview: "\\sqrt{x}", tex: "$\\sqrt{x}$" },
      { label: "n-th Root", preview: "\\sqrt[n]{x}", tex: "$\\sqrt[n]{x}$" },
      { label: "Power", preview: "x^{n}", tex: "$x^{n}$" },
      { label: "Subscript", preview: "x_{i}", tex: "$x_{i}$" },
      { label: "Binomial", preview: "\\binom{n}{k}", tex: "$\\binom{n}{k}$" },
      {
        label: "Quadratic",
        preview: "\\frac{-b\\pm\\sqrt{\\Delta}}{2a}",
        tex: "$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$",
      },
      {
        label: "2×2 Matrix",
        preview: "\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}",
        tex: "$$\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}$$",
      },
      {
        label: "Piecewise",
        preview: "\\begin{cases}x\\\\-x\\end{cases}",
        tex: "$$f(x) = \\begin{cases} x, & x \\ge 0 \\\\ -x, & x < 0 \\end{cases}$$",
      },
    ],
  },
  {
    name: "Calculus",
    items: [
      { label: "Integral", preview: "\\int_{a}^{b}", tex: "$$\\int_{a}^{b} f(x)\\,dx$$" },
      { label: "Double Int.", preview: "\\iint_{D}", tex: "$$\\iint_{D} f(x,y)\\,dA$$" },
      { label: "Sum", preview: "\\sum_{i=1}^{n}", tex: "$$\\sum_{i=1}^{n} x_i$$" },
      { label: "Product", preview: "\\prod_{i=1}^{n}", tex: "$$\\prod_{i=1}^{n} a_i$$" },
      { label: "Limit", preview: "\\lim_{x\\to 0}", tex: "$$\\lim_{x \\to 0} f(x)$$" },
      { label: "Derivative", preview: "\\frac{dy}{dx}", tex: "$\\frac{dy}{dx}$" },
      { label: "Partial", preview: "\\frac{\\partial f}{\\partial x}", tex: "$\\frac{\\partial f}{\\partial x}$" },
      { label: "Infinity", preview: "\\infty", tex: "$\\infty$" },
      { label: "Gradient", preview: "\\nabla f", tex: "$\\nabla f$" },
    ],
  },
  {
    name: "Operators",
    items: [
      { label: "Plus/Minus", preview: "\\pm", tex: "$\\pm$" },
      { label: "Not Equal", preview: "\\neq", tex: "$\\neq$" },
      { label: "Less/Eq", preview: "\\leq", tex: "$\\leq$" },
      { label: "Greater/Eq", preview: "\\geq", tex: "$\\geq$" },
      { label: "Approx", preview: "\\approx", tex: "$\\approx$" },
      { label: "Multiply", preview: "\\times", tex: "$\\times$" },
      { label: "Dot", preview: "\\cdot", tex: "$\\cdot$" },
      { label: "Divide", preview: "\\div", tex: "$\\div$" },
      { label: "Degree", preview: "90^{\\circ}", tex: "$^{\\circ}$" },
    ],
  },
  {
    name: "Logic & Sets",
    items: [
      { label: "Element Of", preview: "\\in", tex: "$\\in$" },
      { label: "Not In", preview: "\\notin", tex: "$\\notin$" },
      { label: "Subset", preview: "\\subset", tex: "$\\subset$" },
      { label: "Union", preview: "\\cup", tex: "$\\cup$" },
      { label: "Intersect", preview: "\\cap", tex: "$\\cap$" },
      { label: "For All", preview: "\\forall", tex: "$\\forall$" },
      { label: "Exists", preview: "\\exists", tex: "$\\exists$" },
      { label: "Implies", preview: "\\Rightarrow", tex: "$\\Rightarrow$" },
      { label: "Iff", preview: "\\Leftrightarrow", tex: "$\\Leftrightarrow$" },
    ],
  },
  {
    name: "Greek & Sets",
    items: [
      { label: "Alpha", preview: "\\alpha", tex: "$\\alpha$" },
      { label: "Beta", preview: "\\beta", tex: "$\\beta$" },
      { label: "Gamma", preview: "\\gamma", tex: "$\\gamma$" },
      { label: "Delta", preview: "\\Delta", tex: "$\\Delta$" },
      { label: "Theta", preview: "\\theta", tex: "$\\theta$" },
      { label: "Lambda", preview: "\\lambda", tex: "$\\lambda$" },
      { label: "Pi", preview: "\\pi", tex: "$\\pi$" },
      { label: "Sigma", preview: "\\sigma", tex: "$\\sigma$" },
      { label: "Real Nos.", preview: "\\mathbb{R}", tex: "$\\mathbb{R}$" },
    ],
  },
];

export function MarkdownMathEditor({
  value,
  onChange,
  placeholder = "Write your question using Markdown & LaTeX ($...$ or $$...$$)...",
  label,
  defaultMode = "edit",
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  label?: string;
  defaultMode?: "edit" | "split" | "preview";
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mathMenuRef = useRef<HTMLDivElement>(null);
  const linkMenuRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<"edit" | "split" | "preview">(defaultMode);
  const [showMathMenu, setShowMathMenu] = useState(false);
  const [mathCatIdx, setMathCatIdx] = useState(0);
  const [showLinkPopover, setShowLinkPopover] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  // Dynamic auto-height with max-height 260px + overflow scroll
  const syncTextareaHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxH = 260;
    const minH = 72;
    const nextH = Math.max(minH, Math.min(el.scrollHeight, maxH));
    el.style.height = `${nextH}px`;
  }, []);

  useEffect(() => {
    syncTextareaHeight();
  }, [value, mode, syncTextareaHeight]);

  // Close popovers on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        showMathMenu &&
        mathMenuRef.current &&
        !mathMenuRef.current.contains(e.target as Node)
      ) {
        setShowMathMenu(false);
      }
      if (
        showLinkPopover &&
        linkMenuRef.current &&
        !linkMenuRef.current.contains(e.target as Node)
      ) {
        setShowLinkPopover(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [showMathMenu, showLinkPopover]);

  const insertAroundSelection = (before: string, after = "", fallback = "") => {
    const el = textareaRef.current;
    if (mode === "preview") setMode("edit");
    if (!el) {
      onChange(value + before + fallback + after);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallback;
    const next =
      value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const toggleLinePrefix = (prefix: string) => {
    if (mode === "preview") setMode("edit");
    const el = textareaRef.current;
    if (!el) {
      onChange(value ? `${value}\n${prefix}` : prefix);
      return;
    }
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const lineEndRaw = value.indexOf("\n", end);
    const lineEnd = lineEndRaw === -1 ? value.length : lineEndRaw;

    const block = value.slice(lineStart, lineEnd);
    const lines = block.split("\n");
    const allHavePrefix = lines.every((l) => l.startsWith(prefix));

    const updatedLines = lines.map((l) => {
      if (allHavePrefix) return l.slice(prefix.length);
      return l.startsWith(prefix) ? l : `${prefix}${l}`;
    });

    const replaced = updatedLines.join("\n");
    const next = value.slice(0, lineStart) + replaced + value.slice(lineEnd);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + replaced.length);
    });
  };

  const handleInsertLink = () => {
    const cleanUrl = linkUrl.trim();
    if (!cleanUrl) return;
    const finalUrl = /^https?:\/\//i.test(cleanUrl)
      ? cleanUrl
      : `https://${cleanUrl}`;
    const labelText = linkText.trim() || finalUrl;
    insertAroundSelection(`[${labelText}](${finalUrl})`, "", "");
    setLinkText("");
    setLinkUrl("");
    setShowLinkPopover(false);
  };

  const activeCategory = MATH_CATEGORIES[mathCatIdx] ?? MATH_CATEGORIES[0];

  return (
    <div className="rounded-xl border border-[#132337]/15 bg-white focus-within:border-[#d4a037] focus-within:ring-2 focus-within:ring-[#d4a037]/20 transition-all">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-t-xl border-b border-[#132337]/10 bg-[#f4f6f9] px-2.5 py-1.5">
        <div className="flex flex-wrap items-center gap-0.5">
          {label && (
            <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-[#132337]/55">
              {label}
            </span>
          )}
          <button
            type="button"
            title="Bold"
            onClick={() => insertAroundSelection("**", "**", "bold text")}
            className="rounded px-2 py-1 text-xs font-bold text-[#132337] hover:bg-white cursor-pointer"
          >
            B
          </button>
          <button
            type="button"
            title="Italic"
            onClick={() => insertAroundSelection("*", "*", "italic text")}
            className="rounded px-2 py-1 text-xs italic font-serif text-[#132337] hover:bg-white cursor-pointer"
          >
            I
          </button>
          <button
            type="button"
            title="Inline Code"
            onClick={() => insertAroundSelection("`", "`", "code")}
            className="rounded px-2 py-1 font-mono text-[11px] text-[#132337] hover:bg-white cursor-pointer"
          >
            {"</>"}
          </button>
          <button
            type="button"
            title="Toggle Bullet List"
            onClick={() => toggleLinePrefix("- ")}
            className="rounded px-2 py-1 text-xs text-[#132337] hover:bg-white cursor-pointer"
          >
            • List
          </button>
          <button
            type="button"
            title="Toggle Numbered List"
            onClick={() => toggleLinePrefix("1. ")}
            className="rounded px-2 py-1 text-xs text-[#132337] hover:bg-white cursor-pointer"
          >
            1. List
          </button>

          {/* Inline Link Popover */}
          <div className="relative" ref={linkMenuRef}>
            <button
              type="button"
              title="Insert Markdown Link"
              onClick={() => {
                setShowLinkPopover((p) => !p);
                setShowMathMenu(false);
              }}
              className={`rounded px-2 py-1 text-xs font-medium cursor-pointer ${
                showLinkPopover
                  ? "bg-[#132337] text-white"
                  : "text-[#132337] hover:bg-white"
              }`}
            >
              🔗 Link
            </button>
            {showLinkPopover && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-[#132337]/15 bg-white p-3 shadow-xl space-y-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#132337]/60">
                  Insert Link in Text
                </p>
                <input
                  type="text"
                  value={linkText}
                  onChange={(e) => setLinkText(e.target.value)}
                  placeholder="Display text (e.g., Formula Guide)"
                  className="w-full rounded-lg border border-[#132337]/20 px-2.5 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none"
                />
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleInsertLink();
                    }
                  }}
                  placeholder="https://example.com"
                  className="w-full rounded-lg border border-[#132337]/20 px-2.5 py-1.5 text-xs focus:border-[#d4a037] focus:outline-none"
                />
                <div className="flex justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowLinkPopover(false)}
                    className="rounded-md px-2.5 py-1 text-xs text-[#132337]/70 hover:bg-[#f4f6f9] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleInsertLink}
                    className="rounded-md bg-[#132337] px-3 py-1 text-xs font-semibold text-white hover:bg-[#0c1826] cursor-pointer"
                  >
                    Insert
                  </button>
                </div>
              </div>
            )}
          </div>

          <span className="mx-1 h-4 w-px bg-[#132337]/15" />

          <button
            type="button"
            title="Inline Math ($...$)"
            onClick={() => insertAroundSelection("$", "$", "x^2 + y^2 = r^2")}
            className="rounded bg-[#132337]/8 px-2 py-1 font-mono text-[11px] font-semibold text-[#132337] hover:bg-[#d4a037]/25 cursor-pointer"
          >
            $x$
          </button>
          <button
            type="button"
            title="Display Equation ($$...$$)"
            onClick={() =>
              insertAroundSelection(
                "\n$$\n",
                "\n$$\n",
                "\\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}"
              )
            }
            className="rounded bg-[#132337]/8 px-2 py-1 font-mono text-[11px] font-semibold text-[#132337] hover:bg-[#d4a037]/25 cursor-pointer"
          >
            $$
          </button>

          {/* Rich Categorized Visual Math Palette */}
          <div className="relative" ref={mathMenuRef}>
            <button
              type="button"
              onClick={() => {
                setShowMathMenu((p) => !p);
                setShowLinkPopover(false);
              }}
              className={`rounded px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                showMathMenu
                  ? "bg-[#d4a037] text-[#0c1826]"
                  : "text-[#b5831d] hover:bg-white"
              }`}
            >
              ∑ Math Palette ▾
            </button>
            {showMathMenu && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-[340px] sm:w-[390px] rounded-2xl border border-[#132337]/15 bg-white p-3 shadow-2xl">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#132337]/55">
                    Insert LaTeX Symbol or Template
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowMathMenu(false)}
                    className="text-xs font-semibold text-[#132337]/50 hover:text-[#132337] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                {/* Category Pills */}
                <div className="flex flex-wrap gap-1 mb-2.5 pb-2 border-b border-[#132337]/10">
                  {MATH_CATEGORIES.map((cat, i) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setMathCatIdx(i)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        mathCatIdx === i
                          ? "bg-[#132337] text-[#d4a037]"
                          : "bg-[#f4f6f9] text-[#132337]/75 hover:bg-[#132337]/10"
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                {/* 3-Column Visual KaTeX Tile Grid */}
                <div className="grid grid-cols-3 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                  {activeCategory.items.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        insertAroundSelection(item.tex, "", "");
                        setShowMathMenu(false);
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-xl border border-[#132337]/10 bg-[#fcfcfd] p-2 hover:border-[#d4a037] hover:bg-[#d4a037]/10 transition-colors cursor-pointer"
                    >
                      <span
                        className="text-sm text-[#132337] min-h-[24px] flex items-center"
                        dangerouslySetInnerHTML={{
                          __html: renderKatexSafe(item.preview, false),
                        }}
                      />
                      <span className="text-[10px] font-medium text-[#132337]/65 truncate max-w-full">
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center rounded-lg bg-white p-0.5 border border-[#132337]/10 text-[11px] font-semibold shrink-0">
          {(["edit", "split", "preview"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-md px-2 py-0.5 capitalize transition-colors cursor-pointer ${
                mode === m
                  ? "bg-[#132337] text-white"
                  : "text-[#132337]/65 hover:text-[#132337]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Dynamic-Height Scrollable Editor / Preview Area */}
      <div
        className={`rounded-b-xl overflow-hidden ${
          mode === "split"
            ? "grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#132337]/10"
            : ""
        }`}
      >
        {(mode === "edit" || mode === "split") && (
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full min-h-[72px] max-h-[260px] overflow-y-auto resize-none bg-white p-3 text-sm text-[#132337] placeholder:text-[#132337]/40 focus:outline-none font-sans leading-relaxed"
          />
        )}
        {(mode === "preview" || mode === "split") && (
          <div className="min-h-[72px] max-h-[260px] overflow-y-auto bg-[#fcfcfd] p-3 text-sm">
            {value.trim() ? (
              <MarkdownMath content={value} />
            ) : (
              <p className="text-xs italic text-[#132337]/40">
                Nothing to preview yet.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
