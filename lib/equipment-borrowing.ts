export type EquipmentBorrowingView = "requests" | "inventory";
export type EquipmentAnalyticsPeriod = "all" | "30" | "90";

export type EquipmentAnalytics = {
  requestCount: number;
  pendingCount: number;
  inventoryCount: number;
  availableUnits: number;
  totalUnits: number;
  months: { month: string; count: number }[];
  statuses: { label: string; count: number }[];
  requestTypes: { label: string; count: number }[];
  inventoryCategories: { label: string; count: number }[];
};

export type EquipmentRequest = {
  id: string;
  request_code: string;
  borrower_name: string;
  equipment_name: string;
  category: string;
  request_type: string;
  status: string;
  start_date: string | null;
  due_date: string | null;
};

export type EquipmentInventoryItem = {
  id: string;
  name: string;
  category: string;
  brand_model: string | null;
  storage_location: string | null;
  condition: string;
  total_units: number;
  available_units: number;
};

export type EquipmentBorrowingFeed = {
  totalRequests: number;
  pendingRequests: number;
  inventoryItems: number;
  matches: number;
  pageSize: number;
} & (
  | { view: "requests"; rows: EquipmentRequest[] }
  | { view: "inventory"; rows: EquipmentInventoryItem[] }
);
