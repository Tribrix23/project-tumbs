"use client";

import { useState, type FormEvent } from "react";
import {
  DEFAULT_SETTINGS, SETTING_CHOICES, saveWorkspaceSettings,
  type ChoiceSetting, type ToggleSetting, type WorkspaceSettings,
} from "./workspace-settings";

const control = "h-10 w-full appearance-none rounded-lg border border-[#132337]/20 bg-white ps-3 pe-9 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] forced-colors:appearance-auto forced-colors:pe-3";
const button = "min-h-10 cursor-pointer rounded-lg px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]";
const group = "grid min-w-0 content-start gap-4 rounded-lg border border-slate-200 px-4 pt-2 pb-4";
const heading = "px-1 text-sm font-semibold";

export function SystemSettings({ account, settings, onSave }: {
  account: string;
  settings: WorkspaceSettings;
  onSave: (settings: WorkspaceSettings) => void;
}) {
  const [draft, setDraft] = useState(settings);
  const [feedback, setFeedback] = useState<"saved" | "error">();
  const changed = (Object.keys(draft) as (keyof WorkspaceSettings)[]).some((key) => draft[key] !== settings[key]);

  function update(next: WorkspaceSettings) {
    setDraft(next);
    setFeedback(undefined);
  }

  function select<Key extends ChoiceSetting>(key: Key, label: string, help?: string) {
    const id = `workspace-${key}`;
    return (
      <div className="grid gap-1.5 text-sm">
        <label htmlFor={id}>{label}</label>
        <div className="relative">
          <select id={id} className={control} value={draft[key]} aria-describedby={help ? `${id}-help` : undefined}
            onChange={(event) => update({ ...draft, [key]: event.target.value as WorkspaceSettings[Key] })}>
            {Object.entries(SETTING_CHOICES[key]).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 end-3 flex w-3 items-center justify-center forced-colors:hidden">
            <span className="size-1.5 -translate-y-px rotate-45 border-e-2 border-b-2 border-current" />
          </span>
        </div>
        {help && <p id={`${id}-help`} className="text-xs leading-5 text-slate-600">{help}</p>}
      </div>
    );
  }

  function toggle(key: ToggleSetting, label: string) {
    return (
      <label className="flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
        {label}
        <input type="checkbox" checked={draft[key]} onChange={(event) => update({ ...draft, [key]: event.target.checked })}
          className="size-4 shrink-0 cursor-pointer accent-[#244a70] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]" />
      </label>
    );
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      saveWorkspaceSettings(account, draft);
      onSave(draft);
      setFeedback("saved");
    } catch {
      setFeedback("error");
    }
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col rounded-xl border border-[#132337]/12 bg-white p-4 sm:p-6" aria-labelledby="settings-title">
      <header className="flex shrink-0 flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-4">
        <div>
          <h2 id="settings-title" className="font-serif text-2xl font-bold">Workspace settings</h2>
          <p className="mt-1 text-sm text-slate-600">Changes apply in this tab and reset when you log out or close it.</p>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Test session</span>
      </header>
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div role="region" aria-label="Settings controls" tabIndex={0}
          className="min-h-0 flex-1 overflow-auto overscroll-contain [scrollbar-color:#8d9eaf_#f4f6f9] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]">
          <div className="grid items-start gap-4 px-1 py-5 sm:grid-cols-2 xl:gap-5">
            <fieldset className={group}>
              <legend className={heading}>Navigation</legend>
              {select("startPage", "Start page", "Used when no previous page is saved. Refreshing keeps your current page in this tab.")}
              {select("sidebar", "Sidebar on entry")}
              {select("directory", "Default user directory")}
            </fieldset>
            <fieldset className={group}>
              <legend className={heading}>Display and session</legend>
              {select("density", "Audit table density")}
              {toggle("reduceMotion", "Reduce sidebar and chart motion")}
              {toggle("confirmLogout", "Confirm before logging out")}
            </fieldset>
            <fieldset className={group}>
              <legend className={heading}>Executive Dashboard</legend>
              {select("executivePeriod", "Default reporting period")}
              {select("executiveMetric", "Default activity metric")}
              {toggle("showCompletedRepairs", "Show completed repairs")}
            </fieldset>
            <fieldset className={group}>
              <legend className={heading}>Audit Logs</legend>
              <div className="grid gap-4 lg:grid-cols-2">
                {select("auditTimeZone", "Time zone")}
                {select("auditClock", "Clock format")}
                {select("auditOrder", "Default event order")}
                {select("auditOutcome", "Default outcome filter")}
              </div>
              {toggle("showAuditIds", "Show event IDs")}
            </fieldset>
          </div>
        </div>
        <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
          <button type="submit" disabled={!changed} className={`${button} bg-[#132337] text-white hover:bg-[#233e58] disabled:cursor-default disabled:opacity-50`}>Apply test settings</button>
          <button type="button" onClick={() => update(DEFAULT_SETTINGS)} className={`${button} border border-[#132337]/20 bg-white hover:bg-slate-50`}>Restore defaults</button>
          {feedback === "saved" && <p role="status" className="text-sm text-emerald-800">Test settings applied.</p>}
          {feedback === "error" && <p role="alert" className="text-sm text-rose-800">Could not save test settings. Check your browser storage and try again.</p>}
        </footer>
      </form>
    </section>
  );
}
