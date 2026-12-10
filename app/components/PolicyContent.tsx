import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { policyHtmlPlugins } from "./policy-html";

export function PolicyContent({ source }: { source: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={policyHtmlPlugins} components={{
      table: ({ children, className }) => <div className="mt-4 overflow-x-auto"><table className={className}>{children}</table></div>,
    }}>{source}</Markdown>
  );
}
