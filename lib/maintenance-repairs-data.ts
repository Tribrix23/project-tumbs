import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { repairStatuses, type RepairAnalytics, type RepairRegister, type RepairReport } from "@/lib/maintenance-repairs";
import type { OperationRecord } from "@/lib/operations-data";

export const repairPageSize = 10;
const campusDate = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Manila",
});

type RepairFact = Pick<RepairReport, "id" | "title" | "category" | "priority" | "status" | "submitted_at"> & {
  completed_at: string | null;
};

export function getRepairDatabase() {
  const url = process.env.REPAIR_URL?.trim();
  const key = process.env.REPAIR_SECRET_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function readRepairRegister(database: SupabaseClient, filters: {
  search: string; status: string; page: number;
}, signal: AbortSignal): Promise<RepairRegister> {
  const { search, status, page } = filters;
  const offset = (page - 1) * repairPageSize;
  const query = database.from("repair_reports")
    .select("id,title,category,status,priority,location_text,building,floor,room_number,submitted_at,target_completion_date,archived", { count: "exact" });
  if (status === "archived") query.eq("archived", true);
  else if (status !== "all") query.ilike("status", status);
  if (search) {
    // Escape the literal search text for the regex and then quote it for PostgREST's OR syntax.
    const literal = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = JSON.stringify(literal);
    query.or(`id.imatch.${pattern},title.imatch.${pattern}`);
  }

  const count = () => database.from("repair_reports").select("id", { count: "exact", head: true }).abortSignal(signal);
  const [records, total, pending, completed] = await Promise.all([
    query.order("submitted_at", { ascending: false, nullsFirst: false }).order("id")
      .range(offset, offset + repairPageSize - 1).abortSignal(signal).returns<RepairReport[]>(),
    count(),
    count().ilike("status", "Pending"),
    count().ilike("status", "Completed"),
  ]);
  if ((records.error && records.status !== 416) || total.error || pending.error || completed.error ||
    total.count === null || pending.count === null || completed.count === null) {
    throw new Error("Could not read repair reports");
  }

  return {
    reports: records.data ?? [],
    total: total.count,
    pending: pending.count,
    completed: completed.count,
    matches: records.count ?? 0,
    pageSize: repairPageSize,
  };
}

async function readRepairFacts(database: SupabaseClient, since: string | null, signal: AbortSignal) {
  const reports: RepairFact[] = [];
  const batchSize = 250;
  for (;;) {
    const query = database.from("repair_reports").select("id,title,category,priority,status,submitted_at,completed_at", { count: "exact" });
    if (since) query.gte("submitted_at", since);
    const { data, count, error } = await query.order("id").range(reports.length, reports.length + batchSize - 1)
      .abortSignal(signal).returns<RepairFact[]>();
    if (error || count === null || !data) throw new Error("Could not read repair activity");
    reports.push(...data);
    if (reports.length >= count) return reports;
    if (data.length === 0) throw new Error("Repair activity did not return the expected page");
  }
}

function toCampusDate(timestamp: string | null) {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? null : campusDate.format(date);
}

function increment(counts: Map<string, number>, label: string) {
  counts.set(label, (counts.get(label) ?? 0) + 1);
}

function breakdown(counts: Map<string, number>) {
  return [...counts].map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export async function readRepairAnalytics(database: SupabaseClient, since: string | null, signal: AbortSignal): Promise<RepairAnalytics> {
  const reports = await readRepairFacts(database, since, signal);
  const months = new Map<string, number>();
  const statuses = new Map<string, number>();
  const categories = new Map<string, number>();
  const priorities = new Map<string, number>();
  for (const report of reports) {
    const date = toCampusDate(report.submitted_at);
    if (date) increment(months, date.slice(0, 7));
    const status = report.status?.trim();
    increment(statuses, repairStatuses.find((label) => label.toLowerCase() === status?.toLowerCase()) ?? (status || "Unspecified"));
    increment(categories, report.category?.trim() || "Uncategorized");
    increment(priorities, report.priority?.trim() || "Unspecified");
  }
  return {
    total: reports.length,
    pending: statuses.get("Pending") ?? 0,
    completed: statuses.get("Completed") ?? 0,
    months: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count })),
    statuses: breakdown(statuses),
    categories: breakdown(categories),
    priorities: breakdown(priorities),
  };
}

export async function loadRepairOperations(signal: AbortSignal): Promise<Omit<OperationRecord, "system">[] | null> {
  const database = getRepairDatabase();
  if (!database) return null;
  const reports = await readRepairFacts(database, null, signal);
  return reports.map((report) => ({
    id: report.id,
    title: report.title,
    group: null,
    date: toCampusDate(report.submitted_at),
    completedDate: toCampusDate(report.completed_at),
    category: report.category,
    status: report.status,
  }));
}
