export const POLICY_GROUPS = [
  {
    label: "Operations",
    documents: [
      { key: "maintenance", title: "Maintenance and Repairs" },
      { key: "equipment_borrowing", title: "Equipment Borrowing" },
      { key: "club_events", title: "Club Events" },
    ],
  },
  {
    label: "University",
    documents: [
      { key: "university_policy", title: "University Policy" },
      { key: "privacy_policy", title: "Privacy Policy", publicPage: "/privacy" },
      { key: "terms_and_conditions", title: "Terms and Conditions", publicPage: "/terms" },
    ],
  },
] as const;

type PolicyDocument = (typeof POLICY_GROUPS)[number]["documents"][number];
export type PolicyKey = PolicyDocument["key"];
export type PublicPolicyKey = Extract<PolicyDocument, { publicPage: string }>["key"];
export const PUBLIC_POLICY_CACHE_TAG = "public-admissions-policies";
export type PolicyDocuments = Partial<Record<PolicyKey, string | null>>;
export const POLICY_DOCUMENTS = POLICY_GROUPS.flatMap<PolicyDocument>(({ documents }) => [...documents]);
export const POLICY_COLUMNS = POLICY_DOCUMENTS.map(({ key }) => key).join(",");
export const POLICY_MAX_LENGTH = 32000;

export function isPolicyKey(value: unknown): value is PolicyKey {
  return POLICY_DOCUMENTS.some(({ key }) => key === value);
}
