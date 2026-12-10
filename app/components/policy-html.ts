import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema, type Options } from "rehype-sanitize";
import type { Options as MarkdownOptions } from "react-markdown";
import type { Root, RootContent } from "hast";

export function hasPolicyDocumentLayout(source: string) {
  return /^\s*<article(?:\s|>)/i.test(source);
}

// Tailwind scans these literal classes at build time so stored documents use the same CSS in production.
const utilities = [
  "block", "inline", "inline-block", "flex", "inline-flex", "grid",
  "grid-cols-1", "grid-cols-2", "grid-cols-3", "sm:grid-cols-2", "md:grid-cols-2", "md:grid-cols-3",
  "flex-col", "flex-row", "flex-wrap", "sm:flex-row", "items-start", "items-center", "items-end",
  "justify-start", "justify-center", "justify-between", "gap-1", "gap-2", "gap-3", "gap-4", "gap-6",
  "min-w-0", "w-full", "max-w-full", "max-w-prose", "mx-auto", "overflow-x-auto", "wrap-break-word",
  "space-y-2", "space-y-3", "space-y-4", "space-y-6", "space-y-8",
  "m-0", "mt-0", "mt-1", "mt-2", "mt-3", "mt-4", "mt-6", "mt-8",
  "mb-0", "mb-1", "mb-2", "mb-3", "mb-4", "mb-6", "mb-8", "my-2", "my-4", "my-6", "my-8",
  "p-0", "p-2", "p-3", "p-4", "p-5", "p-6", "p-8", "sm:p-6", "sm:p-8",
  "px-2", "px-3", "px-4", "px-6", "py-1", "py-2", "py-3", "py-4", "py-6", "pl-4", "pl-6",
  "rounded", "rounded-md", "rounded-lg", "rounded-xl", "rounded-2xl", "rounded-full",
  "border", "border-0", "border-2", "border-l-4", "border-b", "border-t", "border-slate-200",
  "border-slate-300", "border-blue-200", "border-amber-200", "border-amber-400", "border-emerald-200",
  "bg-white", "bg-slate-50", "bg-slate-100", "bg-slate-800", "bg-slate-900", "bg-blue-50", "bg-blue-100",
  "bg-blue-600", "bg-blue-700", "bg-indigo-50", "bg-amber-50", "bg-amber-100",
  "bg-emerald-50", "bg-emerald-100", "bg-red-50", "bg-red-100", "shadow-sm",
  "text-xs", "text-sm", "text-base", "text-lg", "text-xl", "text-2xl", "text-3xl", "text-4xl",
  "sm:text-2xl", "sm:text-3xl", "text-white", "text-slate-500", "text-slate-600", "text-slate-700",
  "text-slate-800", "text-slate-900", "text-blue-600", "text-blue-700", "text-blue-800", "text-indigo-700",
  "text-amber-800", "text-amber-900", "text-emerald-700", "text-emerald-800", "text-red-700", "text-red-800",
  "font-sans", "font-serif", "font-mono", "font-normal", "font-medium", "font-semibold", "font-bold",
  "italic", "uppercase", "underline", "no-underline", "tracking-wide", "leading-tight", "leading-normal",
  "leading-relaxed", "leading-7", "text-left", "text-center", "text-right", "list-disc", "list-decimal", "list-none",
  "mt-1.5", "space-y-1.5", "pl-5", "sm:p-10", "sm:text-4xl", "border-t-8", "tracking-[0.2em]",
  "border-t-[#132337]", "border-t-[#d4a037]", "border-[#132337]/10", "bg-[#f4f6f9]/60",
  "text-[#132337]", "text-[#132337]/60", "text-[#132337]/85", "text-[#d4a037]", "hover:text-[#d4a037]",
];

const attributes: NonNullable<Options["attributes"]> = { ...defaultSchema.attributes };
for (const [tag, rules] of Object.entries(attributes)) {
  attributes[tag] = rules.map((rule) => (
    Array.isArray(rule) && rule[0] === "className" ? [...rule, ...utilities] : rule
  ));
}
attributes["*"] = [...(attributes["*"] ?? []), ["className", ...utilities]];

const schema: Options = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "article", "header", "footer", "aside", "figure", "figcaption", "time"]
    .filter((tag) => !["img", "picture", "source"].includes(tag)),
  strip: ["script", "style", "iframe", "object", "embed", "form", "template", "svg", "math"],
  attributes,
};

const defaultClasses: Record<string, string> = {
  h1: "mt-7 font-serif text-2xl font-bold",
  h2: "mt-7 font-serif text-xl font-bold",
  h3: "mt-5 text-base font-bold",
  h4: "mt-4 font-bold",
  h5: "mt-4 font-bold",
  h6: "mt-4 font-bold",
  p: "mt-3",
  ol: "mt-3 list-decimal pl-6",
  ul: "mt-3 list-disc pl-6",
  li: "mb-1",
  a: "font-semibold text-[#244a70] underline",
  blockquote: "mt-4 border-l-4 border-[#d4a037] bg-slate-50 px-4 py-2",
  hr: "my-6 border-slate-200",
  code: "rounded bg-slate-100 px-1",
  pre: "mt-4 overflow-x-auto rounded-lg bg-slate-100 p-3",
  table: "w-full",
  td: "border border-slate-200 p-2",
  th: "border border-slate-200 bg-slate-100 p-2 text-left font-semibold",
  input: "mr-2",
};
const allowedUtilities = new Set(utilities);

function stylePolicyContent() {
  function addDefaults(node: Root | RootContent, parentTag?: string) {
    if (node.type === "root") {
      node.children.forEach((child) => addDefaults(child));
    } else if (node.type === "element") {
      const current = node.properties.className;
      const classes = Array.isArray(current) ? current : [];
      const defaults = node.tagName === "p" && (parentTag === "li" || parentTag === "blockquote")
        ? ""
        : defaultClasses[node.tagName];
      if (defaults && !classes.some((className) => (
        typeof className === "string" && (allowedUtilities.has(className) || className === "sr-only")
      ))) {
        node.properties.className = [...classes, ...defaults.split(" ")];
      }
      node.children.forEach((child) => addDefaults(child, node.tagName));
    }
  }
  return (tree: Root) => addDefaults(tree);
}

export const policyHtmlPlugins: MarkdownOptions["rehypePlugins"] = [rehypeRaw, [rehypeSanitize, schema], stylePolicyContent];
