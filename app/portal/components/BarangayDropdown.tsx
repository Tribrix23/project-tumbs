"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchPsgcBarangays } from "@/lib/psgc-client";

export function BarangayDropdown({
  province,
  city,
  value,
  onChange,
  disabled = false,
  required = true,
  name,
}: {
  province: string;
  city: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  required?: boolean;
  name?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState<{
    key: string;
    list: string[];
  }>({ key: "", list: [] });

  const trimmedProvince = province.trim();
  const trimmedCity = city.trim();
  const currentKey =
    trimmedProvince && trimmedCity ? `${trimmedProvince}|${trimmedCity}` : "";
  const isDisabled = disabled || !currentKey;
  const loading = Boolean(currentKey && loaded.key !== currentKey);
  const barangays = useMemo(
    () => (currentKey && loaded.key === currentKey ? loaded.list : []),
    [currentKey, loaded]
  );

  useEffect(() => {
    if (!currentKey) return;
    let active = true;
    fetchPsgcBarangays(trimmedProvince, trimmedCity)
      .then((list) => {
        if (active) setLoaded({ key: currentKey, list });
      })
      .catch(() => {
        if (active) setLoaded({ key: currentKey, list: [] });
      });
    return () => {
      active = false;
    };
  }, [currentKey, trimmedProvince, trimmedCity]);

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

  const filtered = barangays.filter((b) =>
    b.toLowerCase().includes(query.trim().toLowerCase())
  );

  const placeholder = !trimmedProvince
    ? "Select Province first"
    : !trimmedCity
      ? "Select City first"
      : "Select Barangay";

  return (
    <div ref={containerRef} className="relative">
      <input
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        required={required}
        value={value}
        onChange={() => {}}
        className="sr-only"
      />
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => {
          if (isDisabled) return;
          setQuery("");
          setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between gap-2 rounded-md border border-[#132337]/20 px-3 py-2 text-sm text-left focus:border-[#132337] focus:outline-none ${
          isDisabled
            ? "bg-[#f4f6f9] text-[#132337]/60 cursor-not-allowed"
            : "bg-white text-[#132337] cursor-pointer"
        }`}
      >
        <span className={value ? "text-[#132337]" : "text-[#132337]/45"}>
          {value || placeholder}
        </span>
        <span className="text-xs text-[#132337]/55">▾</span>
      </button>

      {open && !isDisabled && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded-lg border border-[#132337]/20 bg-white shadow-xl overflow-hidden">
          <div className="p-2 border-b border-[#132337]/10 bg-[#f4f6f9]">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search or type barangay..."
              className="w-full rounded-md border border-[#132337]/20 bg-white px-2.5 py-1.5 text-xs focus:border-[#132337]/40 focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {loading ? (
              <p className="px-3 py-2 text-xs text-[#132337]/55">
                Loading barangays for {trimmedCity}...
              </p>
            ) : filtered.length > 0 ? (
              filtered.map((brgy) => (
                <button
                  key={brgy}
                  type="button"
                  onClick={() => {
                    onChange(brgy);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between text-left px-3 py-1.5 text-xs sm:text-sm hover:bg-[#f4f6f9] cursor-pointer text-[#132337] ${
                    value === brgy ? "bg-[#f4f6f9] font-semibold" : ""
                  }`}
                >
                  <span>{brgy}</span>
                  {value === brgy && (
                    <span className="text-xs text-[#132337]/70">✓</span>
                  )}
                </button>
              ))
            ) : query.trim() ? (
              <button
                type="button"
                onClick={() => {
                  onChange(query.trim());
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 text-xs text-[#132337] hover:bg-[#f4f6f9] cursor-pointer"
              >
                Use &ldquo;<strong>{query.trim()}</strong>&rdquo;
              </button>
            ) : (
              <p className="px-3 py-2 text-xs text-[#132337]/55">
                Type your barangay above
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
