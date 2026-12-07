"use client";

import { useEffect, useRef, useState } from "react";
import { PH_PROVINCES } from "@/lib/ph-locations";

export function ProvinceDropdown({
  value,
  onChange,
  disabled = false,
  required = true,
  placeholder = "Select Province",
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        open &&
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const filtered = PH_PROVINCES.filter((p) =>
    p.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div ref={containerRef} className="relative">
      {/* Hidden input for native HTML5 required validation */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        required={required}
        value={value}
        onChange={() => {}}
        className="sr-only"
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setQuery("");
          setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between gap-2 rounded-md border border-[#132337]/20 px-3 py-2 text-sm text-left focus:border-[#132337] focus:outline-none ${
          disabled
            ? "bg-[#f4f6f9] text-[#132337]/75 cursor-not-allowed"
            : "bg-white text-[#132337] cursor-pointer"
        }`}
      >
        <span className={value ? "text-[#132337]" : "text-[#132337]/45"}>
          {value || placeholder}
        </span>
        <span className="text-xs text-[#132337]/55">▾</span>
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded-lg border border-[#132337]/20 bg-white shadow-xl overflow-hidden">
          <div className="p-2 border-b border-[#132337]/10 bg-[#f4f6f9]">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search province..."
              className="w-full rounded-md border border-[#132337]/20 bg-white px-2.5 py-1.5 text-xs focus:border-[#132337]/40 focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.length > 0 ? (
              filtered.map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => {
                    onChange(prov);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between text-left px-3 py-1.5 text-xs sm:text-sm hover:bg-[#f4f6f9] cursor-pointer text-[#132337] ${
                    value === prov
                      ? "bg-[#f4f6f9] font-semibold"
                      : ""
                  }`}
                >
                  <span>{prov}</span>
                  {value === prov && <span className="text-xs text-[#132337]/70">✓</span>}
                </button>
              ))
            ) : (
              <p className="px-3 py-2 text-xs text-[#132337]/55">
                No matching province
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
