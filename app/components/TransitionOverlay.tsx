"use client";

import Image from "next/image";

export function TransitionOverlay({
  visible,
  label = "Loading JDJS University...",
}: {
  visible: boolean;
  label?: string;
}) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0c1826]/90 backdrop-blur-sm text-white">
      <div className="relative flex items-center justify-center">
        <div className="h-20 w-20 rounded-full border-2 border-[#d4a037]/30 border-t-[#d4a037] animate-spin" />
        <div className="absolute h-13 w-13 rounded-xl bg-[#162638] p-2 shadow-lg ring-1 ring-white/15">
          <Image
            src="/902388482_2035060637139785_7112406203382343773_n.png"
            alt="JDJS University"
            width={40}
            height={40}
            className="h-full w-full object-contain"
            priority
          />
        </div>
      </div>
      <p className="mt-5 text-xs uppercase tracking-[0.22em] text-[#d4a037] font-semibold">
        {label}
      </p>
      <p className="mt-1 text-[11px] text-white/60">Please wait a moment</p>
    </div>
  );
}
