import { Suspense, type ReactNode } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { PUBLIC_POLICY_CACHE_TAG, type PublicPolicyKey } from "@/lib/school-policy-documents";
import { PolicyContent } from "./PolicyContent";
import { hasPolicyDocumentLayout } from "./policy-html";

async function readPublicPolicy(document: PublicPolicyKey) {
  "use cache";
  cacheLife({ stale: 0, revalidate: 60, expire: 300 });
  cacheTag(PUBLIC_POLICY_CACHE_TAG);

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("school_policy_documents")
      .select(document)
      .eq("id", "jdjs")
      .abortSignal(AbortSignal.timeout(3500))
      .maybeSingle<Partial<Record<PublicPolicyKey, unknown>>>();
    if (error) return null;
    const source = data?.[document];
    return typeof source === "string" && source.trim() ? source : null;
  } catch {
    return null;
  }
}

type Props = { document: PublicPolicyKey; title: string; children: ReactNode };

async function SavedPolicy({ document, title, children }: Props) {
  const source = await readPublicPolicy(document);
  if (!source) return children;
  if (hasPolicyDocumentLayout(source)) return <PolicyContent source={source} />;
  const accent = document === "privacy_policy" ? "border-t-[#d4a037]" : "border-t-[#132337]";
  return (
    <article className={`rounded-2xl border border-[#132337]/10 border-t-8 bg-white p-6 shadow-sm sm:p-10 ${accent}`}>
      <h1 className="font-serif text-3xl font-semibold sm:text-4xl">{title}</h1>
      <div className="mt-6 text-sm leading-relaxed text-[#132337]/85">
        <PolicyContent source={source} />
      </div>
    </article>
  );
}

export function PublicPolicyDocument(props: Props) {
  const accent = props.document === "privacy_policy" ? "border-t-[#d4a037]" : "border-t-[#132337]";
  return (
    <Suspense fallback={
      <div role="status" className={`rounded-2xl border border-[#132337]/10 border-t-8 bg-white p-6 shadow-sm sm:p-10 ${accent}`}>
        <span className="sr-only">Loading {props.title}…</span>
        <div aria-hidden="true" className="space-y-8 motion-safe:animate-pulse">
          <div className="h-9 w-2/3 max-w-80 rounded bg-slate-200" />
          <div className="h-32 rounded-xl bg-slate-100" />
          <div className="h-24 rounded-xl bg-slate-100" />
        </div>
      </div>
    }>
      <SavedPolicy {...props} />
    </Suspense>
  );
}
