"use client";

import { useEffect, useState } from "react";
import { DEFAULT_FAQS, type FaqItem } from "@/app/api/faqs/route";

export function FaqSection() {
  const [faqs, setFaqs] = useState<FaqItem[]>(DEFAULT_FAQS);
  const [openId, setOpenId] = useState<string | null>(DEFAULT_FAQS[0]?.id ?? null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/faqs", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { faqs?: FaqItem[] };
        if (Array.isArray(data.faqs) && data.faqs.length > 0 && !controller.signal.aborted) {
          setFaqs(data.faqs);
          setOpenId((current) => current ?? data.faqs![0].id);
        }
      })
      .catch(() => {
        // fallback to DEFAULT_FAQS
      });
    return () => controller.abort();
  }, []);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-20 bg-white py-16 px-4 sm:px-8 border-t border-[#132337]/10"
    >
      <div className="mx-auto max-w-5xl space-y-8">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#d4a037] font-semibold">
            Admissions Help
          </p>
          <h2 id="faq-heading" className="mt-1 font-serif text-3xl sm:text-4xl font-semibold text-[#132337]">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-sm text-[#132337]/70">
            Quick answers to common questions about applying to JDJS University.
          </p>
        </div>

        <div className="divide-y divide-[#132337]/10 rounded-2xl border border-[#132337]/12 bg-[#f8fafc] overflow-hidden">
          {faqs.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div key={faq.id} className="bg-white">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenId(isOpen ? null : faq.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#f4f6f9]/70 cursor-pointer"
                >
                  <span className="font-serif text-base sm:text-lg font-semibold text-[#132337]">
                    {faq.question}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#132337]/20 text-[#132337] transition-transform ${
                      isOpen ? "rotate-45 bg-[#132337] text-white border-[#132337]" : ""
                    }`}
                  >
                    <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                      <path d="M10 4v12M4 10h12" />
                    </svg>
                  </span>
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-sm leading-relaxed text-[#132337]/80">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
