import Image from "next/image";

export default function Loading() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#f4f6f9] text-[#132337]">
      <div className="h-14 w-14 rounded-2xl bg-[#162638] p-2 shadow-lg ring-2 ring-[#d4a037]/60 animate-pulse">
        <Image
          src="/902388482_2035060637139785_7112406203382343773_n.png"
          alt="JDJS University"
          width={44}
          height={44}
          className="h-full w-full object-contain"
          priority
        />
      </div>
      <div className="mt-4 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[#132337] animate-bounce [animation-delay:-0.3s]" />
        <span className="h-2 w-2 rounded-full bg-[#d4a037] animate-bounce [animation-delay:-0.15s]" />
        <span className="h-2 w-2 rounded-full bg-[#132337] animate-bounce" />
      </div>
      <p className="mt-3 text-xs uppercase tracking-[0.2em] text-[#132337]/70 font-semibold">
        Loading JDJS University...
      </p>
    </div>
  );
}
