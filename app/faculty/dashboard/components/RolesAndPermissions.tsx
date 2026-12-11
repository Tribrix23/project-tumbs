"use client";

import { useState } from "react";
import { CONNECTED_SITES, isConnectedSite, type AccountDirectory, type ConnectedSite } from "@/lib/connected-site-admins";
import { UserManagement } from "./UserManagement";

const portalRoles = {
  super: {
    title: "Super Administrator",
    directory: "faculty",
    summary: "University administration through the Super Administrator portal.",
    access: [
      "Manage school records and institutional policies in School Management.",
      "View faculty and applicant accounts in User Management.",
      "Grant, enable, or disable administrator access for connected websites.",
    ],
  },
  admissions: {
    title: "Admission Faculty",
    directory: "faculty",
    summary: "University-wide admissions work through the faculty portal.",
    access: [
      "Manage the admissions exam calendar and review applicant files.",
      "Manage admission forms and coordinate deadlines for course faculty exams.",
    ],
  },
  course: {
    title: "Course Faculty",
    directory: "faculty",
    summary: "Admissions work for the account’s assigned degree program.",
    access: [
      "Work on the assigned program’s exam dates and admission test.",
      "Review applicants for the assigned program in the faculty portal.",
    ],
  },
  applicant: {
    title: "Applicant",
    directory: "applicants",
    summary: "Application and examination access through the student portal.",
    access: [
      "Enter application details and submit personal credentials.",
      "View exam schedules and access eligible admission examinations.",
    ],
  },
} as const;
type PortalRole = keyof typeof portalRoles;
type Role = PortalRole | ConnectedSite;

const groups = [
  { title: "Portal roles", roles: Object.entries(portalRoles).map(([id, role]) => ({ id: id as PortalRole, label: role.title })) },
  { title: "Connected site admins", roles: Object.entries(CONNECTED_SITES).map(([id, label]) => ({ id: id as ConnectedSite, label })) },
];

function isRole(value: string): value is Role {
  return Object.hasOwn(portalRoles, value) || isConnectedSite(value);
}

export function RolesAndPermissions({ onViewAccounts }: {
  onViewAccounts: (directory: AccountDirectory) => void;
}) {
  const [selected, setSelected] = useState<Role>("super");
  const role = isConnectedSite(selected) ? null : portalRoles[selected];

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col gap-4 overflow-hidden xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:grid-rows-[minmax(0,1fr)]">
      <div className="shrink-0 rounded-xl border border-[#132337]/12 bg-white p-3 xl:hidden">
        <label htmlFor="permissions-role" className="mb-1.5 block text-xs font-semibold text-slate-600">Role</label>
        <select id="permissions-role" value={selected}
          className="w-full rounded-lg border border-[#132337]/20 bg-white px-3 py-2 text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186]"
          onChange={(event) => { if (isRole(event.target.value)) setSelected(event.target.value); }}>
          {groups.map(({ title, roles }) => (
            <optgroup key={title} label={title}>
              {roles.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
      <nav aria-label="Roles" className="hidden max-h-full self-start overflow-y-auto overscroll-contain rounded-xl border border-[#132337]/12 bg-white p-3 xl:block">
        {groups.map(({ title, roles }) => (
          <div key={title} className="mb-4 last:mb-0">
            <p className="mb-1.5 px-2 text-xs font-semibold text-slate-600">{title}</p>
            <ul className="space-y-0.5">
              {roles.map(({ id, label }) => (
                <li key={id}>
                  <button type="button" aria-pressed={selected === id} onClick={() => setSelected(id)}
                    className="w-full cursor-pointer rounded-md px-2 py-2 text-left text-sm hover:bg-slate-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#376186] aria-pressed:bg-[#eaf0f6] aria-pressed:font-semibold">
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {role ? (
        <section aria-labelledby="permission-role-title" className="min-h-0 min-w-0 self-stretch overflow-y-auto overscroll-contain rounded-xl border border-[#132337]/12 bg-white p-4 sm:p-6 xl:self-start">
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 id="permission-role-title" className="font-serif text-2xl font-bold">{role.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{role.summary}</p>
            </div>
            <button type="button" onClick={() => onViewAccounts(role.directory)}
              className="shrink-0 cursor-pointer rounded-lg border border-[#132337]/20 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#376186]">
              {role.directory === "faculty" ? "View faculty accounts" : "View applicant accounts"}
            </button>
          </header>
          <h3 className="mt-5 text-sm font-semibold">Portal access</h3>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700">
            {role.access.map((permission) => <li key={permission}>{permission}</li>)}
          </ul>
        </section>
      ) : isConnectedSite(selected) ? (
        <div className="min-h-0 min-w-0 flex-1">
          <UserManagement key={selected} connectedSite={selected} />
        </div>
      ) : null}
    </div>
  );
}
