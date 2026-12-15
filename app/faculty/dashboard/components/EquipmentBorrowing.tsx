"use client";

import { useEffect, useState } from "react";
import { useVinView } from "@/assistant/components/AdminDataProvider";
import { VinViewResult } from "@/assistant/components/VinViewResult";
import type { EquipmentBorrowingFeed, EquipmentBorrowingView, EquipmentInventoryItem, EquipmentRequest } from "@/lib/equipment-borrowing";

type Result = { key: string; feed: EquipmentBorrowingFeed } | { key: string; error: string };

const views = [
  ["requests", "Borrowing requests"],
  ["inventory", "Equipment inventory"],
] as const;
const metrics = [
  ["Total requests", "totalRequests"],
  ["Pending requests", "pendingRequests"],
  ["Inventory items", "inventoryItems"],
] as const;
const control = "min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const button = `${control} cursor-pointer font-semibold hover:bg-slate-100 disabled:cursor-default disabled:opacity-50`;
const cell = "px-4 py-3.5 align-top sm:px-5";
const number = new Intl.NumberFormat("en-PH");
const date = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });

function formatDate(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(+parsed) ? value : date.format(parsed);
}

function Badge({ label, tone }: { label: string; tone: "amber" | "green" | "neutral" }) {
  const colors = { amber: "bg-amber-50 text-amber-900", green: "bg-emerald-50 text-emerald-900", neutral: "bg-slate-100 text-slate-700" };
  return <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${colors[tone]}`}>{label}</span>;
}

function RequestRow({ row }: { row: EquipmentRequest }) {
  return (
    <tr>
      <th scope="row" className={`${cell} text-left font-semibold`}>
        {row.equipment_name}
        <span className="mt-0.5 block font-normal text-slate-600">{[row.request_code, row.category].filter(Boolean).join(" · ")}</span>
      </th>
      <td className={cell}>{row.borrower_name}</td>
      <td className={cell}>{row.request_type}</td>
      <td className={`${cell} whitespace-nowrap`}>{formatDate(row.start_date)}</td>
      <td className={`${cell} whitespace-nowrap`}>{formatDate(row.due_date)}</td>
      <td className={cell}><Badge label={row.status || "Unspecified"} tone={row.status.toLowerCase() === "pending" ? "amber" : "neutral"} /></td>
    </tr>
  );
}

function InventoryRow({ row }: { row: EquipmentInventoryItem }) {
  return (
    <tr>
      <th scope="row" className={`${cell} text-left font-semibold`}>
        {row.name}
        {row.brand_model && <span className="mt-0.5 block font-normal text-slate-600">{row.brand_model}</span>}
      </th>
      <td className={cell}>{row.category}</td>
      <td className={cell}>{row.storage_location || "—"}</td>
      <td className={cell}>{row.condition || "—"}</td>
      <td className={`${cell} whitespace-nowrap tabular-nums`}>
        <Badge label={`${number.format(row.available_units)} of ${number.format(row.total_units)}`} tone={row.available_units > 0 ? "green" : "neutral"} />
      </td>
    </tr>
  );
}

export function EquipmentBorrowing() {
  const [view, setView] = useState<EquipmentBorrowingView>("requests");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  useVinView("Equipment Borrowing", { view, q: search, page: String(page) });
  const [result, setResult] = useState<Result | null>(null);
  const query = new URLSearchParams({ view, q: search, page: String(page) }).toString();
  const key = `${query}:${refresh}`;
  const current = result?.key === key ? result : null;
  const feed = current && "feed" in current ? current.feed : null;
  const error = current && "error" in current ? current.error : null;
  const lastPage = feed ? Math.max(1, Math.ceil(feed.matches / feed.pageSize)) : 1;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/faculty/equipment-borrowing?${query}`, {
          cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error ?? "Equipment borrowing records could not be loaded.");
        }
        const feed: EquipmentBorrowingFeed = await response.json();
        if (!controller.signal.aborted) setResult({ key, feed });
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof Error && error.message !== "Failed to fetch"
          ? error.message : "Check your connection and try again.";
        setResult({ key, error: message });
      }
    }
    void load();
    return () => controller.abort();
  }, [key, query]);

  return (
    <section aria-labelledby="equipment-register" className="flex h-full min-h-0 flex-col gap-5 [@media(max-height:40rem)]:overflow-y-auto">
      <VinViewResult loading={!current} error={error} count={feed?.rows.length} />
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
        <h2 id="equipment-register" className="font-serif text-2xl font-semibold">Borrowing register</h2>
        <button type="button" className={button} disabled={!current} onClick={() => setRefresh((value) => value + 1)}>
          Refresh data
        </button>
      </div>

      <dl aria-busy={!current} className="grid shrink-0 grid-cols-3 divide-x divide-[#132337]/10 rounded-xl border border-[#132337]/10 bg-white">
        {metrics.map(([label, field]) => (
          <div key={field} className="min-w-0 px-3 py-3 sm:px-5">
            <dt className="min-h-8 text-xs leading-4 font-medium text-slate-600 sm:min-h-0 sm:text-sm">{label}</dt>
            <dd className="mt-1 flex h-7 items-center text-lg font-semibold tabular-nums sm:text-xl">
              {feed ? number.format(feed[field]) : error ? (
                <><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></>
              ) : <span aria-hidden="true" className="h-4 w-8 rounded bg-slate-200 motion-safe:animate-pulse" />}
            </dd>
          </div>
        ))}
      </dl>

      <div className="flex min-h-0 flex-col overflow-clip rounded-xl border border-[#132337]/10 bg-white [@media(max-height:40rem)]:shrink-0">
        <div className="flex shrink-0 flex-wrap items-end justify-between gap-4 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div aria-label="Register view" role="group" className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            {views.map(([value, label]) => (
              <button
                key={value}
                data-vin-control={`view-${value}`}
                type="button"
                aria-pressed={view === value}
                onClick={() => { if (value !== view) { setView(value); setPage(1); } }}
                className={`min-h-10 cursor-pointer rounded-md px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[#376186] ${view === value ? "bg-[#132337] text-white" : "text-slate-700 hover:bg-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <form role="search" aria-label="Search the borrowing register" className="flex min-w-0 items-end gap-2" onSubmit={(event) => {
            event.preventDefault();
            setSearch(input.trim());
            setPage(1);
          }}>
            <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
              Equipment name
              <input data-vin-control="search" type="search" className={control} value={input} maxLength={100}
                placeholder="Search equipment" onChange={(event) => {
                  const value = event.currentTarget.value;
                  setInput(value);
                  if (!value) { setSearch(""); setPage(1); }
                }} />
            </label>
            <button data-vin-control="searchApply" type="submit" className={button}>Search</button>
          </form>
        </div>

        {!current && <p role="status" className="px-4 py-6 text-sm text-slate-600 sm:px-5">Loading equipment borrowing records…</p>}
        {error && <p role="alert" className="px-4 py-6 text-sm text-slate-700 sm:px-5">{error}</p>}
        {feed && (feed.rows.length > 0 ? (
          <div data-vin-scroll="records" role="region" aria-label={feed.view === "requests" ? "Borrowing request results" : "Equipment inventory results"}
            tabIndex={0} className="min-h-0 overflow-auto [scrollbar-color:#8d9eaf_#f4f6f9] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] [@media(max-height:40rem)]:max-h-[55dvh]">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <caption className="sr-only">{feed.view === "requests" ? "Borrowing requests" : "Equipment inventory"}</caption>
              <thead className="sticky top-0 z-10 bg-slate-50 text-xs text-slate-600 shadow-[0_1px_0_#e2e8f0]">
                <tr>
                  {(feed.view === "requests"
                    ? ["Equipment / request", "Borrower", "Type", "Start date", "Due date", "Status"]
                    : ["Equipment", "Category", "Storage location", "Condition", "Units available"]
                  ).map((label) => <th scope="col" key={label} className={cell}>{label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {feed.view === "requests"
                  ? feed.rows.map((row) => <RequestRow key={row.id} row={row} />)
                  : feed.rows.map((row) => <InventoryRow key={row.id} row={row} />)}
              </tbody>
            </table>
          </div>
        ) : (
          <p role="status" className="px-4 py-8 text-sm text-slate-600 sm:px-5">
            {page > 1 ? "This page has no records. Return to the first page to see the latest results."
              : search ? "No records match that equipment name."
              : feed.view === "requests" ? "No borrowing requests have been submitted yet." : "No equipment has been added to the inventory yet."}
          </p>
        ))}
        {feed && (page > 1 || lastPage > 1) && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 sm:px-5">
            <p aria-live="polite" className="text-sm text-slate-600">
              {feed.rows.length > 0 && `Page ${number.format(page)} of ${number.format(lastPage)}`}
            </p>
            <div className="flex flex-wrap gap-2">
              {feed.rows.length === 0 && <button type="button" className={button} onClick={() => setPage(1)}>First page</button>}
              <button data-vin-control="previous" type="button" className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button data-vin-control="next" type="button" className={button} disabled={page >= lastPage} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
