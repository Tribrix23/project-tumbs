import type { SuperAdminModule } from "./super-admin-navigation";

export type AdminView = {
  module: SuperAdminModule;
  filters: Record<string, string>;
  pendingChanges?: boolean;
  loaded?: boolean;
};

export type AdminDataContext = {
  module: SuperAdminModule;
  status: "available" | "unavailable" | "unsupported";
  fetchedAt: string;
  sourceMode: "live" | "warehouse-snapshot" | "configuration";
  filters: Record<string, string>;
  facts: Record<string, unknown>;
  notes: string[];
};
