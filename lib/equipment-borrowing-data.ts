import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { EquipmentAnalytics, EquipmentBorrowingFeed, EquipmentBorrowingView, EquipmentInventoryItem, EquipmentRequest } from "@/lib/equipment-borrowing";
import type { OperationRecord } from "@/lib/operations-data";

export const equipmentPageSize = 15;

const submissionDate = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Manila",
});

function submittedOn(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return submissionDate.format(date);
}

export function getEquipmentDatabase() {
  const url = process.env.EQUIPMENT_URL?.trim();
  const key = process.env.EQUIPMENT_SECRET_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function readEquipmentBorrowing(
  database: SupabaseClient,
  view: EquipmentBorrowingView,
  search: string,
  page: number,
  signal: AbortSignal,
): Promise<EquipmentBorrowingFeed> {
  const offset = (page - 1) * equipmentPageSize;
  const end = offset + equipmentPageSize - 1;
  const pattern = `%${search.replace(/[\\%_*]/g, "\\$&")}%`;
  const requests = database.from("equipment_requests")
    .select("id,request_code,borrower_name,equipment_name,category,request_type,status,start_date,due_date", { count: "exact" })
    .order("created_at", { ascending: false }).order("id").range(offset, end);
  const inventory = database.from("equipment")
    .select("id,name,category,brand_model,storage_location,condition,total_units,available_units", { count: "exact" })
    .order("name").order("id").range(offset, end);

  const readRows = view === "requests"
    ? (search ? requests.ilike("equipment_name", pattern) : requests).abortSignal(signal).returns<EquipmentRequest[]>()
      .then((result) => ({ view, ...result }) as const)
    : (search ? inventory.ilike("name", pattern) : inventory).abortSignal(signal).returns<EquipmentInventoryItem[]>()
      .then((result) => ({ view, ...result }) as const);

  const [records, total, pending, stock] = await Promise.all([
    readRows,
    database.from("equipment_requests").select("id", { count: "exact", head: true }).abortSignal(signal),
    database.from("equipment_requests").select("id", { count: "exact", head: true }).ilike("status", "pending").abortSignal(signal),
    database.from("equipment").select("id", { count: "exact", head: true }).abortSignal(signal),
  ]);

  // An offset can fall beyond the last result if rows changed since the prior page.
  if ((records.error && records.status !== 416) || total.error || pending.error || stock.error ||
    total.count === null || pending.count === null || stock.count === null) {
    throw new Error("Could not read equipment borrowing records");
  }

  const summary = {
    totalRequests: total.count,
    pendingRequests: pending.count,
    inventoryItems: stock.count,
    matches: records.count ?? 0,
    pageSize: equipmentPageSize,
  };
  return records.view === "requests"
    ? { ...summary, view: records.view, rows: records.data ?? [] }
    : { ...summary, view: records.view, rows: records.data ?? [] };
}

async function readEquipmentRows<Row>(readPage: (from: number, to: number) => PromiseLike<{
  data: Row[] | null; count: number | null; error: unknown;
}>) {
  const rows: Row[] = [];
  const batchSize = 250;
  for (;;) {
    const { data, count, error } = await readPage(rows.length, rows.length + batchSize - 1);
    if (error || count === null || !data) throw new Error("Could not read equipment records");
    rows.push(...data);
    if (rows.length >= count) return rows;
    if (data.length === 0) throw new Error("Equipment records did not return the expected page");
  }
}

export async function loadEquipmentOperations(signal: AbortSignal): Promise<Omit<OperationRecord, "system">[] | null> {
  const database = getEquipmentDatabase();
  if (!database) return null;

  type RequestFields = Pick<EquipmentRequest, "id" | "equipment_name" | "category" | "request_type" | "status"> & { created_at: string };
  const requests = await readEquipmentRows<RequestFields>((from, to) => database.from("equipment_requests")
    .select("id,equipment_name,category,request_type,status,created_at", { count: "exact" })
    .order("id").range(from, to).abortSignal(signal).returns<RequestFields[]>());

  return requests.map((request) => ({
    id: request.id,
    title: request.equipment_name,
    group: request.request_type,
    date: submittedOn(request.created_at),
    category: request.category,
    status: request.status,
  }));
}

function increment(group: Map<string, number>, label: string) {
  group.set(label, (group.get(label) ?? 0) + 1);
}

function breakdown(group: Map<string, number>) {
  return [...group].map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function requestLabel(value: string) {
  const text = value.trim().replace(/[_-]+/g, " ").toLowerCase();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "Unspecified";
}

export async function readEquipmentAnalytics(database: SupabaseClient, since: string | null, signal: AbortSignal): Promise<EquipmentAnalytics> {
  type RequestFields = Pick<EquipmentRequest, "status" | "request_type"> & { created_at: string };
  type InventoryFields = Pick<EquipmentInventoryItem, "category" | "available_units" | "total_units">;

  const [requests, inventory] = await Promise.all([
    readEquipmentRows<RequestFields>((from, to) => {
      const query = database.from("equipment_requests").select("status,request_type,created_at", { count: "exact" });
      if (since) query.gte("created_at", since);
      return query.order("id").range(from, to).abortSignal(signal).returns<RequestFields[]>();
    }),
    readEquipmentRows<InventoryFields>((from, to) => database.from("equipment")
      .select("category,available_units,total_units", { count: "exact" })
      .order("id").range(from, to).abortSignal(signal).returns<InventoryFields[]>()),
  ]);

  const months = new Map<string, number>();
  const statuses = new Map<string, number>();
  const requestTypes = new Map<string, number>();
  const inventoryCategories = new Map<string, number>();
  let availableUnits = 0;
  let totalUnits = 0;

  for (const request of requests) {
    const date = submittedOn(request.created_at);
    if (date) increment(months, date.slice(0, 7));
    increment(statuses, requestLabel(request.status));
    increment(requestTypes, requestLabel(request.request_type));
  }
  for (const item of inventory) {
    availableUnits += item.available_units;
    totalUnits += item.total_units;
    increment(inventoryCategories, item.category.trim() || "Uncategorized");
  }

  return {
    requestCount: requests.length,
    pendingCount: statuses.get("Pending") ?? 0,
    inventoryCount: inventory.length,
    availableUnits,
    totalUnits,
    months: [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, count]) => ({ month, count })),
    statuses: breakdown(statuses),
    requestTypes: breakdown(requestTypes),
    inventoryCategories: breakdown(inventoryCategories),
  };
}
