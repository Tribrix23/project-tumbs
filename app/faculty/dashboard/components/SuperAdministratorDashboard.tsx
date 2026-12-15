"use client";

import Image from "next/image";
import { useRef, useState, useSyncExternalStore } from "react";
import { ExecutiveDashboard } from "./ExecutiveDashboard";
import { SchoolManagement } from "./SchoolManagement";
import { UserManagement } from "./UserManagement";
import { RolesAndPermissions } from "./RolesAndPermissions";
import { AuditLogs } from "./AuditLogs";
import { ClubEventFacilitation } from "./ClubEventFacilitation";
import { EquipmentBorrowing } from "./EquipmentBorrowing";
import { MaintenanceAndRepairs } from "./MaintenanceAndRepairs";
import { PerformanceAnalytics } from "./PerformanceAnalytics";
import { OlapExplorer } from "./OlapExplorer";
import { DataWarehouse } from "./DataWarehouse";
import { EtlMonitoring } from "./EtlMonitoring";
import { ReportsAndExports } from "./ReportsAndExports";
import { SystemSettings } from "./SystemSettings";
import { readWorkspaceModule, readWorkspaceSettings, saveWorkspaceModule, type WorkspaceSettings } from "./workspace-settings";
import type { AccountDirectory } from "@/lib/connected-site-admins";
import AdmissionsAssistant from "@/assistant/components/AdmissionsAssistant";
import { isSuperAdminModule } from "@/assistant/lib/super-admin-navigation";
import { AdminDataProvider } from "@/assistant/components/AdminDataProvider";

const MODULE_GROUPS = [
  {
    id: "overview",
    title: "Overview",
    items: [
      { label: "Executive Dashboard", icon: "M3 3h7v7H3z M14 3h7v4h-7z M3 14h7v7H3z M14 11h7v10h-7z" },
    ],
  },
  {
    id: "administration",
    title: "Administration",
    items: [
      { label: "School Management", icon: "m2 10 10-7 10 7 M4 9v12h16V9 M9 21v-6h6v6 M12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" },
      { label: "User Management", icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M22 21v-2a4 4 0 0 0-3-4 M16 3a4 4 0 0 1 0 8" },
      { label: "Roles and Permissions", icon: "M12 22S4 18 4 12V5l8-3 8 3v7c0 6-8 10-8 10Z M9 12l2 2 4-4" },
    ],
  },
  {
    id: "operations",
    title: "Operational Monitoring",
    items: [
      { label: "Maintenance and Repairs", icon: "M14 7a5 5 0 0 1 6-4l-3 3 1 2 2 1 3-3a5 5 0 0 1-6 6l-9 9a2.1 2.1 0 1 1-3-3l9-9a5 5 0 0 1 0-2Z" },
      { label: "Equipment Borrowing", icon: "m12 2 9 5v10l-9 5-9-5V7l9-5Z M3 7l9 5 9-5 M12 12v10 M7.5 4.5l9 5" },
      { label: "Club Event Facilitation", icon: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z M7 3v4 M17 3v4 M3 10h18 M8 15h2 M14 15h2" },
    ],
  },
  {
    id: "business-intelligence",
    title: "Business Intelligence",
    items: [
      { label: "Performance Analytics", icon: "M4 20v-4 M9 20v-7 M14 20v-5 M20 20V9 M3 12l6-5 5 2 7-6 M17 3h4v4" },
      { label: "OLAP Explorer", icon: "m12 2 4 2.5v5L12 12 8 9.5v-5L12 2Z M8 4.5l4 2.4 4-2.4 M12 7v5 M7 10l4 2.5v5L7 20l-4-2.5v-5L7 10Z M3 12.5l4 2.4 4-2.4 M7 15v5 M17 10l4 2.5v5L17 20l-4-2.5v-5l4-2.5Z M13 12.5l4 2.4 4-2.4 M17 15v5" },
      { label: "Data Warehouse", icon: "M4 5a8 3 0 1 0 16 0 8 3 0 1 0-16 0Z M4 5v14a8 3 0 0 0 16 0V5 M4 12a8 3 0 0 0 16 0" },
      { label: "ETL Monitoring", icon: "M3 3h6v6H3z M15 15h6v6h-6z M6 9v6a3 3 0 0 0 3 3h6 M12 6h6v6" },
      { label: "Reports and Exports", icon: "M6 3h8l5 5v13H6z M14 3v6h5 M10 17v-3 M13 17v-5 M16 17v-2" },
    ],
  },
  {
    id: "system",
    title: "System",
    items: [
      { label: "Audit Logs", icon: "M3 12a9 9 0 1 1 2 5.7 M3 7v5h5 M12 7v5l3 2" },
      { label: "System Settings", icon: "m9 3 6 0 1 3 3 1 2 4-2 3v3l-4 3-3-1-3 1-4-3v-3l-2-3 2-4 3-1 1-3Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" },
    ],
  },
] as const;

type ModuleName = (typeof MODULE_GROUPS)[number]["items"][number]["label"];

function restoreModule(account: string, fallback: ModuleName): ModuleName {
  const saved = readWorkspaceModule(account);
  for (const group of MODULE_GROUPS) {
    for (const item of group.items) {
      if (item.label === saved) return item.label;
    }
  }
  return fallback;
}

const desktopQuery = "(min-width: 64rem)";
const sidebarMotion = "motion-safe:duration-[240ms] motion-safe:ease-[cubic-bezier(0.32,0.72,0,1)]";

function subscribeToDesktop(change: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function isDesktopViewport() {
  return window.matchMedia(desktopQuery).matches;
}

function serverDesktopSnapshot() {
  return false;
}

export function SuperAdministratorDashboard({
  name,
  account,
  onLogout,
}: {
  name: string;
  account: string;
  onLogout: (confirm: boolean) => void;
}) {
  const [settings, setSettings] = useState(() => readWorkspaceSettings(account));
  const [activeModule, setActiveModule] = useState<ModuleName>(() => restoreModule(account, settings.startPage));
  const [accountDirectory, setAccountDirectory] = useState<AccountDirectory>(settings.directory);
  const hasInternalScrolling = activeModule === "School Management" || activeModule === "User Management" ||
    activeModule === "Roles and Permissions" || activeModule === "Maintenance and Repairs" ||
    activeModule === "Equipment Borrowing" || activeModule === "Club Event Facilitation" ||
    activeModule === "Data Warehouse" || activeModule === "Reports and Exports" ||
    activeModule === "Audit Logs" || activeModule === "System Settings";
  const [sidebarPreference, setSidebarPreference] = useState<boolean | null>(null);
  const isDesktop = useSyncExternalStore(subscribeToDesktop, isDesktopViewport, serverDesktopSnapshot);
  const defaultSidebarOpen = settings.sidebar === "responsive" ? isDesktop : settings.sidebar === "expanded";
  const sidebarOpen = sidebarPreference ?? defaultSidebarOpen;
  const animateSidebar = sidebarPreference !== null && !settings.reduceMotion;
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const mainContent = useRef<HTMLElement>(null);

  function navigateToModule(moduleName: ModuleName) {
    saveWorkspaceModule(account, moduleName);
    mainContent.current?.scrollTo({ top: 0, behavior: "instant" });
    setActiveModule(moduleName);
  }

  function applySettings(next: WorkspaceSettings) {
    if (next.sidebar !== settings.sidebar) {
      if (next.sidebar === "collapsed") sidebarToggle.current?.focus({ preventScroll: true });
      setSidebarPreference(null);
    }
    setSettings(next);
  }

  return (
    <AdminDataProvider key={account}>
    <div data-super-admin-viewport className={`fixed inset-0 flex flex-col overflow-hidden bg-[#f4f6f9] text-[#132337] lg:grid
      ${animateSidebar ? `motion-safe:lg:transition-[grid-template-columns] ${sidebarMotion}` : ""}
      ${sidebarOpen ? "lg:grid-cols-[18rem_minmax(0,1fr)]" : "lg:grid-cols-[0rem_minmax(0,1fr)]"}`}>
      <aside
        id="super-admin-sidebar"
        inert={!sidebarOpen}
        className={`fixed inset-x-0 top-16 z-30 flex max-h-[calc(100dvh-4rem)] flex-col bg-[#132337] text-white shadow-lg lg:relative lg:inset-auto lg:h-dvh lg:max-h-none lg:w-72 lg:shadow-none
          ${animateSidebar ? `motion-safe:transition-transform ${sidebarMotion}` : ""}
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full pointer-events-none"}`}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-white/10 p-6">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[#162638] p-1 ring-1 ring-white/15">
            <Image
              src="/902388482_2035060637139785_7112406203382343773_n.png"
              alt=""
              width={36}
              height={36}
              className="size-full object-contain"
            />
          </div>
          <div>
            <p className="font-serif text-lg font-semibold leading-none">JDJS University</p>
            <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-[#d4a037]">
              Super Administrator
            </p>
          </div>
        </div>

        <nav
          aria-label="Super Administrator modules"
          className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5 [scrollbar-color:#566d84_transparent] [scrollbar-width:thin] lg:[@media(min-height:900px)]:space-y-6"
        >
          {MODULE_GROUPS.map(({ id, title, items }) => (
            <section key={id} aria-labelledby={`super-admin-${id}`}>
              <h2
                id={`super-admin-${id}`}
                className="mb-1.5 px-3 text-xs leading-4 font-medium tracking-wide text-[#aebfd1]"
              >
                {title}
              </h2>
              <ul className="space-y-0.5">
                {items.map(({ label, icon }) => (
                  <li key={label}>
                    <button
                      type="button"
                      aria-current={label === activeModule ? "page" : undefined}
                      data-vin-nav={label}
                      onClick={() => {
                        navigateToModule(label);
                        if (label === "User Management") setAccountDirectory(settings.directory);
                        if (!isDesktop) {
                          setSidebarPreference(false);
                          sidebarToggle.current?.focus({ preventScroll: true });
                        }
                      }}
                      className={`group flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-1.5 text-left text-sm leading-5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 lg:min-h-9 ${label === activeModule
                        ? "border-[#d4a037] bg-[#d4a037] font-semibold text-[#0c1826] focus-visible:outline-[#0c1826]"
                        : "border-transparent font-medium text-white/90 hover:bg-white/8 hover:text-white focus-visible:outline-[#f2d48d]"
                      }`}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={`size-4 shrink-0 ${label === activeModule ? "text-current" : "text-[#aebfd1] group-hover:text-white"}`}
                      >
                        <path d={icon} />
                      </svg>
                      {label}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-4">
          <button
            type="button"
            onClick={() => onLogout(settings.confirmLogout)}
            className="w-full cursor-pointer rounded-lg border border-white/20 py-2 text-xs font-semibold hover:bg-white hover:text-[#132337]"
          >
            Log Out
          </button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="z-40 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#132337]/10 bg-white px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <button
              ref={sidebarToggle}
              type="button"
              aria-label="Toggle sidebar"
              aria-controls="super-admin-sidebar"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarPreference((current) => !(current ?? defaultSidebarOpen))}
              className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#132337]/15 text-[#132337] transition-colors hover:bg-[#132337] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]"
            >
              <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 id="super-admin-module-title" className="font-serif text-base leading-tight font-semibold sm:text-xl">
              {activeModule}
            </h1>
          </div>
          <div className="flex min-w-0 max-w-[45%] items-center gap-3">
            <span className="hidden truncate text-sm font-medium md:inline">Welcome, {name}</span>
            <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#132337] font-serif font-bold text-[#d4a037] ring-2 ring-[#d4a037]/50">
              {name.charAt(0).toUpperCase()}
            </span>
          </div>
        </header>

        <main ref={mainContent} aria-labelledby="super-admin-module-title"
          className={`min-h-0 flex-1 ${hasInternalScrolling ? "overflow-hidden" : "overflow-y-auto overscroll-contain"}`}>
          <div data-vin-page={activeModule} data-vin-tour="vin-page" className={`mx-auto max-w-[90rem] px-4 py-5 sm:px-8 sm:py-7 ${hasInternalScrolling ? "h-full min-h-0" : ""}`}>
          {activeModule === "Executive Dashboard" && <ExecutiveDashboard settings={settings} />}
          {activeModule === "School Management" && <SchoolManagement account={account} />}
          {activeModule === "User Management" && <UserManagement key={accountDirectory} initialDirectory={accountDirectory} />}
          {activeModule === "Roles and Permissions" && <RolesAndPermissions onViewAccounts={(directory) => {
            setAccountDirectory(directory);
            navigateToModule("User Management");
          }} />}
          {activeModule === "Audit Logs" && <AuditLogs settings={settings} />}
          {activeModule === "Maintenance and Repairs" && <MaintenanceAndRepairs />}
          {activeModule === "Equipment Borrowing" && <EquipmentBorrowing />}
          {activeModule === "Club Event Facilitation" && <ClubEventFacilitation />}
          {activeModule === "Performance Analytics" && <PerformanceAnalytics />}
          {activeModule === "OLAP Explorer" && <OlapExplorer />}
          {activeModule === "Data Warehouse" && <DataWarehouse />}
          {activeModule === "ETL Monitoring" && <EtlMonitoring />}
          {activeModule === "Reports and Exports" && <ReportsAndExports />}
          {activeModule === "System Settings" && <SystemSettings account={account} settings={settings} onSave={applySettings} />}
          </div>
        </main>
      </div>
      <AdmissionsAssistant key={account} audience="super-admin" activeModule={activeModule} onRevealNavigation={() => setSidebarPreference(true)} onNavigate={(destination, expectedModule) => {
        if (!isSuperAdminModule(destination) || (expectedModule && expectedModule !== activeModule)) return false;
        navigateToModule(destination);
        if (!isDesktop) setSidebarPreference(false);
        return true;
      }} />
    </div>
    </AdminDataProvider>
  );
}
