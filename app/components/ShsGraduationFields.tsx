"use client";

import { SHS_GWA_PATTERN } from "@/lib/shs-grades";

const fieldClass =
  "w-full rounded-md border border-[#132337]/20 px-3 py-2 text-sm focus:border-[#132337] focus:outline-none";

const honorsOptions = ["With Honors", "With High Honors", "With Highest Honors"];

export function ShsGwaInput({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <input
      required
      name="gwa"
      type="text"
      inputMode="decimal"
      pattern={SHS_GWA_PATTERN}
      title="Enter a number such as 95 or 95.5"
      placeholder="e.g. 95.5"
      defaultValue={defaultValue}
      onInput={({ currentTarget }) => {
        const [whole, ...fraction] = currentTarget.value
          .replace(/[^0-9.,]/g, "")
          .split(/[.,]/);
        const value = fraction.length ? `${whole}.${fraction.join("")}` : whole;
        if (value !== currentTarget.value) currentTarget.value = value;
      }}
      className={fieldClass}
    />
  );
}

export function ShsGraduationYearInput({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <input
      required
      name="shsYearGraduated"
      type="text"
      inputMode="numeric"
      pattern="[0-9]{4}"
      title="Enter a four-digit year"
      placeholder="e.g. 2027"
      defaultValue={defaultValue}
      onInput={({ currentTarget }) => {
        const digits = currentTarget.value.replace(/[^0-9]/g, "").slice(0, 4);
        if (digits !== currentTarget.value) currentTarget.value = digits;
      }}
      className={fieldClass}
    />
  );
}

export function ShsHonorsSelect({ defaultValue = "" }: { defaultValue?: string }) {
  const hasSavedAward = defaultValue !== "" && !honorsOptions.includes(defaultValue);

  return (
    <select name="honors" defaultValue={defaultValue} className={`${fieldClass} bg-white`}>
      <option value="">No honors</option>
      {honorsOptions.map((honors) => (
        <option key={honors} value={honors}>{honors}</option>
      ))}
      {hasSavedAward && <option value={defaultValue}>{defaultValue}</option>}
    </select>
  );
}
