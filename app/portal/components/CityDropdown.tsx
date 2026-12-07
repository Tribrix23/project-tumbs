"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchPsgcCities } from "@/lib/psgc-client";

export function CityDropdown({
  province,
  value,
  onChange,
  disabled = false,
  required = true,
}: {
  province: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState<{ province: string; list: string[] }>({
    province: "",
    list: [],
  });

  const trimmedProvince = province.trim();
  const isDisabled = disabled || !trimmedProvince;
  const loading = Boolean(trimmedProvince && loaded.province !== province);
  const cities = useMemo(
    () => (trimmedProvince && loaded.province === province ? loaded.list : []),
    [trimmedProvince, loaded, province]
  );

  useEffect(() => {
    if (!trimmedProvince) return;
    let active = true;
    fetchPsgcCities(province)
      .then((items) => {
        if (active) setLoaded({ province, list: items.map((i) => i.name) });
      })
      .catch(() => {
        if (active) setLoaded({ province, list: [] });
      });
    return () => {
      active = false;
    };
  }, [province, trimmedProvince]);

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

  const filtered = cities.filter((c) =>
    c.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div ref={containerRef} className="relative">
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
        disabled={isDisabled}
        onClick={() => {
          if (isDisabled) return;
          setQuery("");
          setOpen((prev) => !prev);
        }}
        className={`w-full flex items-center justify-between gap-2 rounded-md border border-[#132337]/20 px-3 py-2 text-sm text-left focus:border-[#132337] focus:outline-none ${
          isDisabled
            ? "bg-[#f4f6f9] text-[#132337]/50 cursor-not-allowed"
            : "bg-white text-[#132337] cursor-pointer"
        }`}
      >
        <span className={value ? "text-[#132337]" : "text-[#132337]/45"}>
          {value ||
            (!province.trim()
              ? "Select Province first"
              : loading
              ? "Loading cities..."
              : "Select City / Municipality")}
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
              placeholder="Search or type city / municipality..."
              className="w-full rounded-md border border-[#132337]/20 bg-white px-2.5 py-1.5 text-xs focus:border-[#132337]/40 focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {loading ? (
              <p className="px-3 py-2 text-xs text-[#132337]/55">
                Loading cities for {province}...
              </p>
            ) : filtered.length > 0 ? (
              filtered.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    onChange(city);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between text-left px-3 py-1.5 text-xs sm:text-sm hover:bg-[#f4f6f9] cursor-pointer text-[#132337] ${
                    value === city
                      ? "bg-[#f4f6f9] font-semibold"
                      : ""
                  }`}
                >
                  <span>{city}</span>
                  {value === city && <span className="text-xs text-[#132337]/70">✓</span>}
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
                Type your city / municipality above
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
