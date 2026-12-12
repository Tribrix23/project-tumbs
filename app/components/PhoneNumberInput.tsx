"use client";

import { useEffect, useRef, useState } from "react";

export interface PhoneCountry {
  iso: string;
  name: string;
  dialCode: string;
  minDigits: number;
  maxDigits: number;
  placeholder: string;
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { iso: "PH", name: "Philippines", dialCode: "+63", minDigits: 10, maxDigits: 10, placeholder: "917 123 4567" },
  { iso: "US", name: "United States", dialCode: "+1", minDigits: 10, maxDigits: 10, placeholder: "201 555 0123" },
  { iso: "CA", name: "Canada", dialCode: "+1", minDigits: 10, maxDigits: 10, placeholder: "416 555 0199" },
  { iso: "GB", name: "United Kingdom", dialCode: "+44", minDigits: 10, maxDigits: 10, placeholder: "7911 123456" },
  { iso: "AU", name: "Australia", dialCode: "+61", minDigits: 9, maxDigits: 9, placeholder: "412 345 678" },
  { iso: "SG", name: "Singapore", dialCode: "+65", minDigits: 8, maxDigits: 8, placeholder: "8123 4567" },
  { iso: "JP", name: "Japan", dialCode: "+81", minDigits: 10, maxDigits: 10, placeholder: "90 1234 5678" },
  { iso: "KR", name: "South Korea", dialCode: "+82", minDigits: 9, maxDigits: 10, placeholder: "10 1234 5678" },
  { iso: "AE", name: "United Arab Emirates", dialCode: "+971", minDigits: 9, maxDigits: 9, placeholder: "50 123 4567" },
  { iso: "SA", name: "Saudi Arabia", dialCode: "+966", minDigits: 9, maxDigits: 9, placeholder: "50 123 4567" },
  { iso: "QA", name: "Qatar", dialCode: "+974", minDigits: 8, maxDigits: 8, placeholder: "3312 3456" },
  { iso: "HK", name: "Hong Kong", dialCode: "+852", minDigits: 8, maxDigits: 8, placeholder: "5123 4567" },
  { iso: "TW", name: "Taiwan", dialCode: "+886", minDigits: 9, maxDigits: 9, placeholder: "912 345 678" },
  { iso: "CN", name: "China", dialCode: "+86", minDigits: 11, maxDigits: 11, placeholder: "131 2345 6789" },
  { iso: "MY", name: "Malaysia", dialCode: "+60", minDigits: 9, maxDigits: 10, placeholder: "12 345 6789" },
  { iso: "ID", name: "Indonesia", dialCode: "+62", minDigits: 9, maxDigits: 12, placeholder: "812 3456 7890" },
  { iso: "IN", name: "India", dialCode: "+91", minDigits: 10, maxDigits: 10, placeholder: "98765 43210" },
  { iso: "DE", name: "Germany", dialCode: "+49", minDigits: 10, maxDigits: 11, placeholder: "151 23456789" },
  { iso: "NZ", name: "New Zealand", dialCode: "+64", minDigits: 8, maxDigits: 10, placeholder: "21 123 4567" },
];

function CountryFlag({ iso }: { iso: string }) {
  switch (iso) {
    case "PH":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="8" fill="#0038A8" />
          <rect y="8" width="24" height="8" fill="#CE1126" />
          <polygon points="0,0 11,8 0,16" fill="#FFFFFF" />
          <circle cx="4.2" cy="8" r="1.7" fill="#FCD116" />
        </svg>
      );
    case "US":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#B22234" />
          <rect y="2" width="24" height="2" fill="#FFF" />
          <rect y="6" width="24" height="2" fill="#FFF" />
          <rect y="10" width="24" height="2" fill="#FFF" />
          <rect y="14" width="24" height="2" fill="#FFF" />
          <rect width="10" height="8" fill="#3C3B6E" />
        </svg>
      );
    case "CA":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#FFF" />
          <rect width="6" height="16" fill="#D80621" />
          <rect x="18" width="6" height="16" fill="#D80621" />
          <circle cx="12" cy="8" r="2.5" fill="#D80621" />
        </svg>
      );
    case "GB":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFF" strokeWidth="3" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.4" />
          <path d="M12,0 V16 M0,8 H24" stroke="#FFF" strokeWidth="4.5" />
          <path d="M12,0 V16 M0,8 H24" stroke="#C8102E" strokeWidth="2.5" />
        </svg>
      );
    case "AU":
    case "NZ":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#00008B" />
          <rect width="10" height="8" fill="#012169" />
          <path d="M5,0 V8 M0,4 H10" stroke="#FFF" strokeWidth="2" />
          <path d="M5,0 V8 M0,4 H10" stroke="#C8102E" strokeWidth="1" />
          <circle cx="18" cy="5" r="1" fill="#FFF" />
          <circle cx="16" cy="11" r="1" fill="#FFF" />
          <circle cx="20" cy="10" r="1" fill="#FFF" />
        </svg>
      );
    case "SG":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="8" fill="#EF3340" />
          <rect y="8" width="24" height="8" fill="#FFF" />
          <circle cx="5" cy="4" r="2.2" fill="#FFF" />
          <circle cx="6" cy="4" r="1.8" fill="#EF3340" />
        </svg>
      );
    case "JP":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#FFF" />
          <circle cx="12" cy="8" r="4" fill="#BC002D" />
        </svg>
      );
    case "KR":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#FFF" />
          <circle cx="12" cy="8" r="3.5" fill="#CD2E3A" />
          <path d="M8.5,8 A3.5,3.5 0 0,0 15.5,8 Z" fill="#0047A0" />
        </svg>
      );
    case "AE":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="5.33" fill="#00732F" />
          <rect y="5.33" width="24" height="5.34" fill="#FFF" />
          <rect y="10.67" width="24" height="5.33" fill="#000" />
          <rect width="6" height="16" fill="#FF0000" />
        </svg>
      );
    case "SA":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#006C35" />
          <rect x="6" y="7" width="12" height="1.5" fill="#FFF" />
        </svg>
      );
    case "QA":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#8D1B3D" />
          <rect width="7" height="16" fill="#FFF" />
        </svg>
      );
    case "HK":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#DE2910" />
          <circle cx="12" cy="8" r="2.5" fill="#FFF" />
        </svg>
      );
    case "TW":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#FE0000" />
          <rect width="12" height="8" fill="#000095" />
          <circle cx="6" cy="4" r="2" fill="#FFF" />
        </svg>
      );
    case "CN":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#DE2910" />
          <circle cx="5" cy="5" r="2" fill="#FFDE00" />
        </svg>
      );
    case "MY":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="16" fill="#CC0001" />
          <rect y="3" width="24" height="2" fill="#FFF" />
          <rect y="7" width="24" height="2" fill="#FFF" />
          <rect y="11" width="24" height="2" fill="#FFF" />
          <rect width="11" height="8" fill="#010066" />
        </svg>
      );
    case "ID":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="8" fill="#CE1126" />
          <rect y="8" width="24" height="8" fill="#FFF" />
        </svg>
      );
    case "IN":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="5.33" fill="#FF9933" />
          <rect y="5.33" width="24" height="5.34" fill="#FFF" />
          <rect y="10.67" width="24" height="5.33" fill="#138808" />
          <circle cx="12" cy="8" r="1.8" fill="#000080" />
        </svg>
      );
    case "DE":
      return (
        <svg viewBox="0 0 24 16" className="w-5 h-3.5 rounded-[2px] shrink-0 border border-black/10">
          <rect width="24" height="5.33" fill="#000" />
          <rect y="5.33" width="24" height="5.34" fill="#DD0000" />
          <rect y="10.67" width="24" height="5.33" fill="#FFCE00" />
        </svg>
      );
    default:
      return (
        <span className="inline-block text-[10px] font-bold text-[#132337]/70">
          {iso}
        </span>
      );
  }
}

export function PhoneNumberInput({
  id,
  name,
  required = true,
  defaultCountryIso = "PH",
  value,
  onValueChange,
}: {
  id?: string;
  name: string;
  required?: boolean;
  defaultCountryIso?: string;
  value?: string;
  onValueChange?: (next: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [countryState, setCountryState] = useState<PhoneCountry>(
    () =>
      PHONE_COUNTRIES.find((c) => c.iso === defaultCountryIso) ??
      PHONE_COUNTRIES[0]
  );
  const [digitsState, setDigitsState] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const country =
    value && value.startsWith("+")
      ? [...PHONE_COUNTRIES]
          .sort((a, b) => b.dialCode.length - a.dialCode.length)
          .find((c) => value.startsWith(c.dialCode)) ?? countryState
      : countryState;

  const digits =
    value !== undefined
      ? value.startsWith(country.dialCode)
        ? value.slice(country.dialCode.length)
        : value.replace(/\D/g, "")
      : digitsState;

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

  const filtered = PHONE_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(query.trim().toLowerCase()) ||
      c.dialCode.includes(query.trim()) ||
      c.iso.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleDigitsChange = (raw: string) => {
    let cleaned = raw.replace(/\D/g, "");
    // For +63, strip leading 0 so 0917... becomes 917... (10 digits after +63)
    if (country.dialCode === "+63" && cleaned.startsWith("0")) {
      cleaned = cleaned.replace(/^0+/, "");
    }
    const nextDigits = cleaned.slice(0, country.maxDigits);
    setDigitsState(nextDigits);
    onValueChange?.(nextDigits ? `${country.dialCode}${nextDigits}` : "");
  };

  const lengthHint =
    country.minDigits === country.maxDigits
      ? `${country.maxDigits} digits`
      : `${country.minDigits}-${country.maxDigits} digits`;

  return (
    <div ref={containerRef} className="relative">
      <input
        type="hidden"
        name={name}
        value={digits ? `${country.dialCode}${digits}` : ""}
      />
      <div className="flex items-stretch rounded-md border border-[#132337]/20 bg-white focus-within:border-[#132337]">
        <button
          type="button"
          onClick={() => {
            setQuery("");
            setOpen((prev) => !prev);
          }}
          className="flex items-center gap-1.5 px-2.5 py-2 border-r border-[#132337]/15 bg-[#f4f6f9]/60 hover:bg-[#f4f6f9] rounded-l-md text-xs sm:text-sm font-medium text-[#132337] shrink-0 cursor-pointer"
          aria-label="Select country code"
        >
          <CountryFlag iso={country.iso} />
          <span>{country.dialCode}</span>
          <span className="text-[10px] text-[#132337]/55">▾</span>
        </button>

        <input
          id={id}
          required={required}
          type="tel"
          inputMode="numeric"
          value={digits}
          onChange={(e) => handleDigitsChange(e.target.value)}
          maxLength={country.maxDigits}
          minLength={country.minDigits}
          pattern={`[0-9]{${country.minDigits},${country.maxDigits}}`}
          title={`Enter ${lengthHint} for ${country.name} (${country.dialCode})`}
          placeholder={country.placeholder}
          className="w-full min-w-0 rounded-r-md px-3 py-2 text-sm text-[#132337] bg-transparent focus:outline-none"
        />
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-40 mt-1 rounded-lg border border-[#132337]/20 bg-white shadow-xl overflow-hidden">
          <div className="p-2 border-b border-[#132337]/10 bg-[#f4f6f9]">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search country or code (+63)..."
              className="w-full rounded-md border border-[#132337]/20 bg-white px-2.5 py-1.5 text-xs focus:border-[#132337]/40 focus:outline-none"
            />
          </div>
          <div className="max-h-52 overflow-y-auto py-1">
            {filtered.length > 0 ? (
              filtered.map((item) => {
                const selected = item.iso === country.iso;
                return (
                  <button
                    key={item.iso}
                    type="button"
                    onClick={() => {
                      const nextDigits = digits.slice(0, item.maxDigits);
                      setCountryState(item);
                      setDigitsState(nextDigits);
                      onValueChange?.(
                        nextDigits ? `${item.dialCode}${nextDigits}` : ""
                      );
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 text-left px-3 py-1.5 text-xs sm:text-sm hover:bg-[#f4f6f9] cursor-pointer text-[#132337] ${
                      selected ? "bg-[#f4f6f9] font-semibold" : ""
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <CountryFlag iso={item.iso} />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="text-xs text-[#132337]/65 shrink-0">
                      {item.dialCode}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-2 text-xs text-[#132337]/55">
                No matching country
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
