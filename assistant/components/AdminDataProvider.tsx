"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AdminView } from "../lib/admin-data-context";
import type { SuperAdminModule } from "../lib/super-admin-navigation";
import type { CapturedAnalyticsReport } from "../../lib/analytics-summary";

const Context = createContext<{ view: AdminView | null; publish: (view: AdminView) => void; report: CapturedAnalyticsReport | null; captureReport: (report: CapturedAnalyticsReport) => void } | null>(null);

export function AdminDataProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<AdminView | null>(null);
  const [report, captureReport] = useState<CapturedAnalyticsReport | null>(null);
  const publish = useCallback((next: AdminView) => setView((previous) => JSON.stringify(previous) === JSON.stringify(next) ? previous : next), []);
  const value = useMemo(() => ({ view, publish, report, captureReport }), [view, publish, report]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// Register selections only. Server-side readers supply the data used by Vin;
// no screenshot, DOM scraping, or browser-provided record values are trusted.
export function useVinView(moduleName: SuperAdminModule, filters: Record<string, string>, options: { pendingChanges?: boolean; loaded?: boolean } = {}) {
  const publish = useContext(Context)?.publish;
  const encoded = JSON.stringify({ module: moduleName, filters, ...options });
  useEffect(() => { if (publish) publish(JSON.parse(encoded) as AdminView); }, [encoded, publish]);
}

export function useVinDataView() { return useContext(Context)?.view ?? null; }
export function useCapturedAnalyticsReport() { return useContext(Context); }
