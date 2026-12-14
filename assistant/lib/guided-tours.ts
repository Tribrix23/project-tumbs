import { isSuperAdminModule, type SuperAdminModule } from "./super-admin-navigation";

export type TourStep = { id: string; anchors: string[]; title: string; text: string; topics: string[]; evidence?: string };
const step = (id: string, title: string, text: string, topics: string[] = []): TourStep => ({ id, anchors: [id], title, text, topics });

const tours: Partial<Record<SuperAdminModule, TourStep[]>> = {
  "OLAP Explorer": [
    step("olap-sources", "Where the data comes from", "These cards identify the connected campus systems. Imported means OLAP is reading the latest saved warehouse snapshot. New source records appear here after a successful ETL import.", ["source", "import", "connection"]),
    { ...step("olap-filters", "Slice and dice the records", "System selects one source: that is a slice. Combine category, status, and dates to narrow several dimensions at once: that is dice. These selections change the analysis, not the original records.", ["filter", "slice", "dice", "category", "status", "date", "system"]), anchors: ["olap-system", "olap-category", "olap-status", "olap-dates"] },
    { ...step("olap-axes", "Choose your comparison", "Rows and Columns decide how records are grouped. For example, Month by Status compares status counts across months. Swap rows and columns rotates the view; it does not change the underlying data.", ["row", "column", "pivot", "swap", "dimension"]), anchors: ["olap-rows", "olap-columns"] },
    step("olap-measure", "Choose what to measure", "Record count counts records. Club event participant target sums planned participants reported by club events. A target is not actual attendance, and it does not apply to repairs or equipment requests.", ["measure", "count", "participant", "target"]),
    step("olap-run", "Apply your selections", "Run pivot applies the filters, dimensions, and measure you selected. The unapplied-changes message means the results still show the previous query. Reset returns the controls to their defaults.", ["run", "apply", "reset"]),
    step("olap-hierarchy", "Explore detail or step back", "A plus-marked row drills into a more detailed level, such as Month to Day. Roll up and the breadcrumbs return to broader groups. This explores the hierarchy while keeping the selected filters.", ["drill", "roll", "hierarchy", "breadcrumb", "expand"]),
    step("olap-results", "Read the pivot results", "Each cell is the chosen measure for its row and column. Row, column, and grand totals summarize the filtered records. A dash means no applicable measured value. This table summarizes data; it does not prove causes or forecast future results.", ["result", "table", "total", "cell"]),
  ],
  "Executive Dashboard": [
    step("executive-period", "Set the reporting period", "Choose the time window for this operations overview. Compare the same period and metric when evaluating changes. This overview reads live operational summaries; warehouse imports are a separate workflow.", ["period", "filter", "date"]),
    step("executive-repairs", "Repair requests", "Explain the maintenance request count in the selected reporting period and a relevant next check.", ["metric", "card", "count", "repair"]),
    step("executive-equipment", "Equipment requests", "Explain the equipment request count in the selected reporting period and a relevant next check.", ["metric", "card", "count", "equipment"]),
    step("executive-clubs", "Club events", "Explain the club event count in the selected period, distinguishing future-dated events across all dates.", ["metric", "card", "count", "event"]),
    step("executive-completed", "Repairs completed", "Explain completed repairs by completion date. Do not divide by submission-based request totals to invent a completion rate.", ["metric", "card", "count", "completed"]),
    step("executive-months", "Explore monthly activity", "The source buttons switch the activity being compared. Bar height represents the recorded count for that month. A rise identifies a pattern to investigate, not a verified explanation of why it happened.", ["month", "trend", "bar", "activity"]),
    step("executive-breakdown", "Understand the status distribution", "This breakdown groups records by their recorded status. Use counts and percentages to understand the mix, then inspect the operational source for details. A pending count alone does not establish its cause.", ["status", "chart", "distribution"]),
  ],
  "Club Event Facilitation": [
    step("club-totalEvents", "Event records", "Explain the total event records. This headline count is source-wide, not just the filtered page.", ["count", "card", "event"]),
    step("club-upcomingDates", "Dated today or later", "Explain events dated today or later and suggest a practical scheduling or review check without claiming attendance or confirmed approval.", ["count", "card", "upcoming"]),
    step("club-totalClubs", "Club records", "Explain the number of club records. Do not assume every club has an event or divide these counts to imply participation.", ["count", "card", "club"]),
    step("club-filters", "Find relevant events", "Explain the applied event search, date scope, and page selection. Filters narrow the list, not the source-wide headline counts.", ["filter", "search", "date"]),
    step("club-records", "Review the event list", "Interpret this page's review-status counts, event dates, categories, and planned participant targets. Suggest an evidence-based next check. Page totals are not source totals; targets are not actual attendance.", ["list", "record", "review", "status", "target"]),
  ],
  "ETL Monitoring": [
    step("etl-freshness", "Check whether an import is needed", "Check for updates compares validated live records with the latest saved warehouse snapshots. It detects new, edited, and removed or excluded records. An unreachable source is unverified, and the result reflects the time of the check.", ["freshness", "update", "new", "check"]),
    step("etl-progress", "Follow the warehouse job", "An import extracts source records, validates them, and loads warehouse snapshots. This card shows progress and the run's counts. Imports leave source systems unchanged; a failed source keeps its previous successful snapshot.", ["job", "progress", "load", "import"]),
    step("etl-schedule", "Configure automatic imports", "Choose hourly or every 24 hours, enable the schedule, and save. An external scheduler must also call the app. Awaiting scheduler means no recent heartbeat; saving a schedule alone does not connect GitHub Actions.", ["schedule", "automatic", "frequency"]),
    step("etl-history", "Inspect previous imports", "This history records when imports started, how they were triggered, their status, and the counts read, loaded, or flagged. Click a start time to open that run's details. These are historical results.", ["history", "previous", "duration"]),
    step("etl-sources", "Review each source's result", "Review connection status, records read and loaded, and data-quality warnings for each system. Missing dates or titles and missing or duplicate IDs can exclude records. Fix source problems before importing again.", ["source", "quality", "flag", "invalid"]),
  ],
  "Data Warehouse": [
    step("warehouse-sources", "Check the saved source snapshots", "These cards summarize the available sources and their imported timestamps. After the first import, this catalog reads saved warehouse snapshots. Refreshing this page reloads those snapshots; an ETL import brings in new source data.", ["source", "import", "refresh"]),
    step("warehouse-filters", "Find the records you need", "Use the system filter and search to narrow the catalog. Filtering changes what you are viewing; it does not edit or delete records.", ["filter", "search", "system"]),
    step("warehouse-records", "Browse warehouse records", "The table displays records matching your search and source selection. Use pagination for additional matches. The imported timestamp tells you when a snapshot was saved, not whether the source has changed since then.", ["record", "table", "page", "date"]),
  ],
  "Performance Analytics": [
    step("analytics-source", "Choose the operational source", "Select club events, equipment borrowing, or maintenance and repairs. Each source has its own measures and date controls, so check the selected source before interpreting a chart.", ["source", "tab", "system"]),
    step("analytics-content", "Interpret the selected analytics", "These cards and charts describe recorded activity for the selected source and period. Breakdowns can help investigate patterns, but they do not establish causation. Participant targets are planned values, not attendance. This page does not provide a trained forecasting or optimization model.", ["chart", "metric", "content", "result"]),
  ],
  "Reports and Exports": [
    step("report-controls", "Choose your report", "Select the available report and filters, then generate its preview. Check the source coverage and reporting period before interpreting or exporting it.", ["filter", "report", "build"]),
    step("report-preview", "Review before exporting", "Inspect the preview and source coverage. Export using the controls available on this page. A report reflects the underlying data available when generated; it does not automatically import new source records.", ["preview", "export", "result"]),
  ],
};

const fallback: Record<SuperAdminModule, string> = {
  "Executive Dashboard": "Use the reporting period, summary cards, and charts to explore live operational summaries.",
  "School Management": "Choose a school directory to browse and manage its records. Review field labels and existing records before saving changes. This walkthrough explains controls and does not edit school information.",
  "User Management": "Choose an account directory, then search and inspect its accounts. Account creation and access changes use the page's own controls. Vin does not create accounts or change permissions during a walkthrough.",
  "Roles and Permissions": "Choose a role to read its access information. The descriptions explain the role's capabilities; they are not proof that arbitrary permission editing is available.",
  "Maintenance and Repairs": "Browse repair reports from the connected system, use the available filters, and inspect a report for its details. Recorded status describes the report, not a verified cause of a delay.",
  "Equipment Borrowing": "Browse equipment requests and their recorded statuses. Use the page's filters and record details to inspect a request. A warehouse import does not alter these source records.",
  "Club Event Facilitation": "Browse connected club events, their dates, categories, and review statuses. Participant targets are planned participation, not actual attendance. Warehouse views update after a successful import.",
  "Performance Analytics": "Select an operational source and period to explore descriptive metrics and distributions.",
  "OLAP Explorer": "Use filters, dimensions, and measures to build a pivot, then drill down or roll up its groups.",
  "Data Warehouse": "Browse the latest saved warehouse snapshots with source filters, search, and pagination.",
  "ETL Monitoring": "Check source quality and freshness, run imports, and review schedules and recorded results.",
  "Reports and Exports": "Choose a report, inspect its preview and source coverage, and use the available export controls.",
  "Audit Logs": "Review the recorded activity shown here. Use the available filters and ordering to investigate relevant events. An event's presence is evidence of that recorded action, not proof that every system operation is logged.",
  "System Settings": "These preferences apply to this account and browser tab. Set the default start page, display preferences, and sidebar behavior, then save. Refresh restores your current section when one is remembered.",
};

export function requestsGuidedTour(question: string) {
  // Data interpretation and recommendations must reach Vin's authenticated
  // data reader instead of being intercepted by a generic interface tour.
  if (/\b(?:data|values?|figures?|numbers?|recommend|recommendations?|prescrib\w*|actions?|should we|should i|analy[sz]\w*)\b/i.test(question)) return false;
  if (/\b(?:don'?t|do not|stop|cancel|no tour)\b/i.test(question)) return false;
  if (/\b(?:four|4|descriptive|diagnostic|predictive|prescriptive)\b/i.test(question)) return false;
  if (/\b(?:errors?|failures?|failed|broken|problems?|why|not working)\b/i.test(question)) return false;
  return /\b(?:explain|walk me through|show me (?:around|how)|guide me through|give me a tour|start (?:a |the )?(?:tour|walkthrough))\b/i.test(question);
}

export function planGuidedTour(moduleName: unknown, question: string): TourStep[] {
  if (!isSuperAdminModule(moduleName) || !requestsGuidedTour(question)) return [];
  const available = tours[moduleName] ?? [];
  const explanation = question.split(/\b(?:and|then)\s+(?=explain|walk me|guide me|show me around)/i).at(-1) ?? question;
  const normalized = explanation.trim().toLowerCase().replace(/^please\s+/, "").replace(/\s+please[.!?]*$/, "").replace(/[.!?]+$/, "");
  const generic = /^(?:explain (?:it|this(?: (?:page|section|screen))?|the (?:page|section|screen)|these containers)|walk me through(?: (?:it|this(?: (?:page|section))?))?|show me around|give me a tour|start (?:a |the )?(?:tour|walkthrough))$/.test(normalized);
  const relevant = available.filter(({ topics }) => topics.some((topic) => new RegExp(`\\b${topic}\\w*\\b`, "i").test(normalized)));
  if (!generic && !relevant.length) return [];
  return !generic && relevant.length ? relevant : available.length ? available : [step("vin-page", moduleName, fallback[moduleName])];
}

export type TourRect = { left: number; top: number; right: number; bottom: number; width: number; height: number };
export function tourPlacement(target: TourRect, viewport: { width: number; height: number; top: number }, bubbleHeight: number) {
  const gap = 12;
  const width = Math.min(420, Math.max(0, viewport.width - gap * 2));
  const top = Math.min(viewport.top + gap, Math.max(gap, viewport.height - bubbleHeight - gap));
  const maxY = Math.max(top, viewport.height - bubbleHeight - gap);
  const below = target.bottom + gap;
  const above = target.top - bubbleHeight - gap;
  const y = below <= maxY ? below : above >= top ? above : maxY;
  const x = Math.max(gap, Math.min(target.right - width, viewport.width - width - gap));
  return { x, y: Math.max(top, Math.min(y, maxY)), width };
}

export function tourReadingMs(text: string) {
  return Math.min(40_000, Math.max(9_000, text.trim().split(/\s+/).length * 350 + 1500));
}
