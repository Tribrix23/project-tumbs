import type { SchoolOptions, SchoolRecord, SchoolResource } from "./school-management";
import type { CalendarFeed } from "./school-calendar";

export interface DirectoryResponse {
  records: SchoolRecord[];
  options: SchoolOptions;
  calendar?: CalendarFeed;
}

const CACHE_KEY = "jdjs_school_catalog";
const LIFETIME = 5 * 60 * 1000;
type CatalogDirectory = "colleges" | "programs";
type CatalogEntries = Partial<Record<CatalogDirectory, { data: DirectoryResponse; expiresAt: number }>>;

function catalogDirectory(resource: SchoolResource): resource is CatalogDirectory {
  return resource === "colleges" || resource === "programs";
}

function readEntries(owner: string): CatalogEntries {
  const raw = sessionStorage.getItem(CACHE_KEY);
  const entry = raw ? JSON.parse(raw) as { owner: string; entries: CatalogEntries } : null;
  return entry?.owner === owner ? entry.entries : {};
}

export function readSchoolCatalogCache(owner: string, resource: SchoolResource) {
  if (!catalogDirectory(resource)) return null;
  try {
    const entry = readEntries(owner)[resource];
    return entry && entry.expiresAt > Date.now() ? entry.data : null;
  } catch {
    return null;
  }
}

export function writeSchoolCatalogCache(owner: string, resource: SchoolResource, data: DirectoryResponse) {
  if (!catalogDirectory(resource)) return;
  try {
    const raw = sessionStorage.getItem("jdjs_faculty");
    const user = raw ? JSON.parse(raw) as { id?: string; email?: string } : null;
    if (!user || (user.id || user.email) !== owner) return;
    const entries = readEntries(owner);
    entries[resource] = { data, expiresAt: Date.now() + LIFETIME };
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ owner, entries }));
  } catch {
    // The catalog still works when browser storage is blocked or full.
  }
}

export function clearSchoolCatalogCache() {
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    // Browser storage is unavailable.
  }
}
