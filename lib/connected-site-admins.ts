export const CONNECTED_SITES = {
  maintenance: "Maintenance and Repairs",
  equipment: "Equipment Borrowing",
  clubs: "Club Event Facilitation",
};

export type ConnectedSite = keyof typeof CONNECTED_SITES;
export type AccountDirectory = "faculty" | "applicants" | "sites";

export interface AccountListEntry {
  id: string;
  name: string;
  email: string;
  role: string;
  canDisable?: boolean;
  passwordRequired?: boolean;
  status: "Active" | "Inactive" | "Pending confirmation" | "Password change required" | "Password setup required";
}

export function isConnectedSite(value: unknown): value is ConnectedSite {
  return typeof value === "string" && Object.hasOwn(CONNECTED_SITES, value);
}
