# Vin in Super Admin

Vin is mounted once in the shared Super Administrator layout. Chat remains open
and retains its conversation while switching sections. The authenticated
`/api/faculty/assistant` endpoint uses a separate Super Admin prompt; `/apply`
continues using the admissions prompt and its original reply limits and actions.

## Navigation

Examples:

- “Open OLAP Explorer.”
- “Can you take me to ETL Monitoring?”
- “Show me Data Warehouse and explain what it does.”
- “Open Performance Analytics.”

The server resolves direct, unambiguous requests against the existing section
allowlist and sends navigation only after a successfully completed response.
Explanations alone, ambiguous destinations, negation, arbitrary URLs, truncated
responses, and failed replies do not navigate. Explicit confirmation of a
navigation offer can resolve its destination. Model-generated prose cannot
authorize an action. The client validates the destination again and uses the
dashboard's existing navigation handler, including tab-scoped refresh persistence.
If the administrator changes sections while a response is pending, Vin keeps that
new section. Mobile chat dismisses after navigation so the destination is visible.

Navigation and registered read-only view controls are executable. Vin does not run imports,
mutate records, edit accounts, send emails, or change permissions. It also has
authenticated read access to bounded structured summaries, as described below.

## View actions and mascot movement

Vin can use sidebar modules, internal source tabs, available filter dropdown
options, searches, date inputs, pagination, and main/table scrolling. Examples:
“Switch this chart to Equipment”, “Show Club events in this catalog”, “Go to the
next records page”, “Scroll down this table”, and “Open OLAP and explain it”.
Vin first jumps to the relevant control and describes the intended operation.
For buttons, sidebar items and form fields, the mascot perches above the control,
then drops onto it. The real operation is synchronized with contact in a 280 ms
squash-and-rebound animation. Reduced motion performs the operation immediately.
After the short narration (or Next), it applies the operation and waits for the
view to load before continuing. A selection step displays the live option list
beside the control, highlighting the intended choice, then updates the native
select through its normal change handler. It does not depend on opening an OS
dropdown, which browsers can block outside a direct user gesture.

Registered controls cover Executive Dashboard, Performance Analytics, Data
Warehouse, the three operational registers, OLAP, and report preview controls.
Sidebar navigation covers all Super Admin modules. Disabled/hidden controls,
unavailable dropdown choices, malformed dates, arbitrary DOM selectors and
unregistered actions are rejected. Imports, exports, account mutations,
approvals, saving settings and logout are deliberately absent from the action
registry. The model receives control labels/options, not table records. The
actual metrics still come from authenticated server readers.

Plans are limited to eight operations within the current section. Navigation is
one operation; subsequent controls use the newly opened page on another request.
The model and stream parser validate IDs against the same registry, and execution
checks the current DOM state again. A successful action is reported only after
execution, not merely after the AI suggests it. Page loading errors stop the
sequence. Stop, Escape, or manual interaction outside Vin's controls cancels
remaining operations. Completed read-only view changes are kept.

“Open OLAP Explorer and explain it” keeps the guide outside chat throughout the
handoff. After navigation, Vin holds at the sidebar item with a preparing status
while the new page's data-aware narration loads, then jumps to its first stop.
Stop cancels preparation; a preparation failure returns to chat with an error.

## Hands-on OLAP demonstration

On OLAP Explorer, “Test the OLAP”, “Demonstrate the controls”, or “I meant test”
starts an application-owned interactive recipe rather than an ordinary analysis
reply. Semantic intent recognition can also select this demo. Vin jumps to each
control, counts records for the selected source (defaulting to Maintenance when
All systems is selected), clears dates for a baseline, combines category/status
options from the updated source, runs the pivot, swaps dimensions, restores the
baseline, drills into a dated month, and rolls up. It verifies the applied query,
record-count totals, conservation when swapping, drill scope, and restored totals.
Empty combinations are reported as empty, and unavailable hierarchy operations
are reported as skipped. Errors and Stop cancel remaining steps; completed view
changes stay visible. Every Run pivot, drill-down and roll-up is followed by a
separate data-aware explanation of the newly applied result before any next
control is used. If the AI request fails, a labelled explanation uses the current
result's record count, total and dimensions. No duplicate final page tour runs.
Numerical OLAP narration is composed from the applied result's exact record
count, measure total, and labelled largest row/column. The AI can add a short
non-numerical reading suggestion; its prose cannot replace these numerical facts
or misalign a status label with another column's total.

These checks use result metadata emitted from the same loaded React result,
not screenshot interpretation. No business records are changed. This is a
bounded check of these view interactions, not an exhaustive system test.
All systems offer Record count, Share of filtered total (%), Share within each
row (%), and Share within each column (%). Denominators use the currently
filtered and drilled record set. Percentage margins are recomputed from counts,
not summed cell percentages; displayed shares round to one decimal place.
The UI offers Club event participant target only on the Club events source and
returns to Record count when leaving that source. The API retains All + target
for existing integrations, excluding inapplicable non-club records from that
measure, and rejects target measures on Maintenance and Equipment.

The OLAP page scrolls in the main content area. Its results card has a larger
background and a 32-rem table viewport (36 rem on larger screens), with sticky
column headers, row labels, and totals. Table scrolling chains to the page at
its bounds. Changing the row dimension clears the previous drill path.

Executive walkthroughs demonstrate the three chart source tabs automatically,
landing on each tab before selection. The generated explanation for each uses
that source's monthly values from the same server-read overview. A final status
step following that demonstration describes Club events, the selected final
source. Ordinary focused status explanations still use the original selection.
Narration now favors relevant observations and varied wording. Advice is optional,
not a required sentence appended to every stop.

Tests: `node --experimental-transform-types --test tests/admin-actions.test.mjs`.
These cover action validation, stream metadata, controlled-select change events,
disabled/stale targets, scrolling, pagination and cancellation with simulated DOM
controls. Provider decisions and native browser presentation require a live check.

## Live structured data and recommendations

Dashboard components publish only the applied view selections (period, source,
filters, measure, page, and selected ETL run) through `AdminDataProvider`. When a
Super Admin asks a question, the authenticated assistant route reads the matching
existing data endpoint on the server. It uses fixed local GET handlers and the
existing role checks, not an arbitrary URL, screenshots, browser DOM extraction,
or user-provided record values. A dedicated server context block supplies the
actual metrics, breakdowns, source coverage, preview limits, and read timestamp
to the configured AI provider. The chat displays whether that read succeeded.

Supported summaries cover Executive Dashboard, the three Performance Analytics
sources, OLAP, Data Warehouse, ETL history/freshness, the three operational views,
report previews, aggregate audit/account counts, and school-directory counts.
Roles and tab-local workspace settings retain interface guidance. No personal
names, record titles, account emails, passwords, API keys, or raw report/audit
rows are included in the data context. Search text is applied server-side where
supported and withheld from the prompt. Category/status labels are untrusted data,
never instructions. Source failures are unknown rather than fabricated zeroes.

Reads are fresh for the question and can differ from an older page render. OLAP
and warehouse results retain their snapshot semantics. Applied filters are used;
unapplied selections are explicitly identified. OLAP previews cap rows/columns,
and page-only breakdowns are labeled so they cannot be mistaken for full totals.
The data-reader deadline is 12 seconds; failures produce unavailable context.

Ask “Analyze this data and recommend actions” to request observations tied to
actual values and practical conditional next steps. Data-analysis questions stay
in chat rather than starting a generic guided tour. Vin can recommend actions
without an optimization engine, but must not invent causes, forecasts, resources,
or claim to have executed a recommendation. No schema migration is needed.

Run `node --experimental-strip-types --test tests/admin-data.test.mjs` for data
selection, truncation, omission of personal fields, cancellation, and failures.

## Guided container walkthroughs

Super Admin chat also resolves walkthrough intent on the server using the
current section, its application-owned stops, and the latest six conversation
turns. An exact command is not required. For example, “help me make sense of
what I'm looking at”, “I'm lost here”, or “talk me through these cards” can start
the same spoken, data-aware walkthrough. A focused request can select just the
relevant stops. A short “yes please” is interpreted using the preceding offer,
rather than automatically starting a tour after any reply.

Existing explicit commands still use their fast path. Other Super Admin messages
sent in automatic mode use one short AI classification call before the regular
response/narration call. The classifier receives section names, stop titles/topics
and recent chat, not screenshots or record rows. Server-read data is obtained for
the actual explanation afterward. Low-confidence, invalid or timed-out intent
results fall back to chat. Refusals and requests for chat-only responses are
guarded before classification. Questions about Vin's keywords, troubleshooting,
and standalone recommendations are instructed to stay in chat. Classification
is probabilistic; Stop and Cancel remain available.

The model may choose only validated stop IDs for the current section. It cannot
invent a DOM target, navigate elsewhere, or authorize record changes. The client
validates the metadata and waits for complete narration before hiding chat, so
the internal JSON does not appear as a chat reply. A page/filter change during
preparation prevents the old walkthrough from starting. Admissions chat does
not run this classifier.

Intent tests: `node --experimental-transform-types --test tests/tour-intent.test.mjs`.

Say “explain it” or “explain this section” to prepare a data-aware guided tour.
Vin reads authenticated server summaries using the applied view filters, then
asks the AI to write a separate explanation for every application-defined stop.
The whole set is prepared in one request before chat hides and the tour starts,
so Vin does not pause for another AI call at each jump. A preparation status and
Cancel button are shown. Invalid, incomplete, or interrupted AI output produces
a retry message rather than silently substituting generic text.

Executive Dashboard visits each headline card separately before monthly activity
and the status breakdown. Club Event Facilitation visits its three count cards,
filters, and event list separately. Each data stop is instructed to cite the
relevant numbers, explain their scope, and add useful observations. Next-step advice
is optional and used only where it adds value.
The event-list context includes page review/category distributions, date range,
and planned participant totals, without forwarding individual names or venues.
Source-wide headlines stay distinct from filtered matches and page totals.
Each bubble shows a data-read timestamp or an explicit unavailable-data notice.
Changing registered selections cancels a walkthrough tied to those selections.

Vin's existing WebGL canvas moves beside each highlighted container; there is no
second mascot renderer. OLAP has detailed steps for sources, filters, axes,
measure, running the query, hierarchy, and results. Executive Dashboard, ETL,
Data Warehouse, Performance Analytics, and Reports also have dedicated targets.
Other sections have a brief page overview. A focused request such as “explain the
filters” selects matching steps. Conceptual four-type analytics questions and
troubleshooting stay in chat. Hidden or unavailable targets are skipped.

The tour advances automatically based on reading time and shows a countdown.
Hovering or focusing controls does not pause it. Pause explicitly stops the clock;
Resume continues the remaining time. Hidden browser tabs also suspend the clock.
Back, Next, Stop, and Escape remain available as overrides.
Finishing or stopping returns to the existing chat conversation. Switching
sections cancels the old walkthrough. Resize/scroll observation keeps the pointer
and mascot aligned, and reduced-motion preferences remove the jumping travel.
Targets, order, titles, and control semantics are application-owned. The model
supplies validated prose and allowlisted view-action plans; it cannot choose arbitrary DOM targets. Data comes
from server readers, not private DOM text or screenshots. Executive tours can
demonstrate registered chart tabs. Other view changes require a user action request;
tours do not submit business records or start imports. Sections without a structured summary
receive control guidance with an explicit unavailable-data notice.

`node --experimental-strip-types --test tests/guided-tours.test.mjs` checks routing,
focused step selection, the target contract with actual components, placement
bounds, and reading-time limits.

## Spoken walkthroughs

Both “explain it” and “explain this” start the data-aware walkthrough. Each stop
sends its exact displayed explanation to the authenticated POST endpoint
`/api/faculty/assistant/voice`. The server uses `process.env.ELEVENLABS_API_KEY`
and the fixed voice ID `Xb7hH8MSUJpSbSDYk0k2` with `eleven_multilingual_v2`.
Configure that variable in the hosting environment; it is never sent to the
browser. Implementation and tests do not require opening an environment file.
API contract: [ElevenLabs Create speech](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).

Voice is enabled by default. Automatic advancement waits for audio completion
instead of the reading timer. Pause, Resume, Back, Next, Stop, section changes,
and hidden browser tabs pause or dispose narration appropriately. Mute switches
to text timing; Voice on restores narration. If autoplay is blocked, Play voice
lets the user start it. If speech fails or the key is missing, the bubble stays
open, explains the reason and offers Retry voice. It does not advance on a text
timer after a voice failure. Next/Done explicitly continues; Mute intentionally
switches to text timing. Safe messages distinguish configuration, account quota,
key validity, voice access and request limits without exposing provider text or
credentials. The fixed ElevenLabs voice is unchanged.
Audio is cached in memory for the current walkthrough and in a bounded server
cache scoped to account and exact text (10-minute TTL, 80 entries/16 MB total).
Object URLs are revoked on leaving a step. Generation
is bounded to 110 words per request and 60 uncached requests per account per 10 minutes
per server instance, with at most two simultaneous requests and 240 total playback
requests per account in that period. These are local
limits, not a cross-instance billing quota.

Tests: `node --experimental-strip-types --test tests/tour-voice.test.mjs`.
The tests mock the provider and audio element and do not use real credentials.

## Analytics explanations

The prompt covers descriptive (what happened), diagnostic (possible causes),
predictive (what might happen next), and prescriptive (possible actions) analytics.
It includes operational examples, relevant controls, interpretation advice, and
limits of the current implementation. Historical charts and OLAP directly support
descriptive analysis and diagnostic exploration; they do not establish causation.
The app has no verified trained forecasting or optimization engine, and Vin must
identify predictive/prescriptive examples and recommendations accordingly.
Super Admin replies allow up to 320 words; the admissions cap stays at 140 words.

Run `node --experimental-transform-types --test tests/super-admin-assistant.test.mjs`
for navigation intent, completed/truncated responses, endpoint access, distinct
prompts, action validation, and admissions regression coverage. The tests mock
the AI provider and database access and never send network requests.
# Report builder workflow

Requests such as “give me a report” start a registered view workflow instead of a chat-only summary. Vin navigates to Reports and Exports, chooses the report format, source and supported date range, clears stale date bounds, previews the report, verifies the applied query and row count, then explains the resulting preview with server-read data. General requests default to a monthly summary using the current source and supported date period. Specific requests use validated AI-extracted filters; unsupported filters stop the workflow rather than being silently dropped. After verifying nonempty results, Vin jumps to Download CSV and waits for its new response before finishing. Empty previews do not download. A failed response, stale success, or changed query cannot be claimed as a completed download. References such as “about this” use the current page selections and bounded recent conversation.

The guide stays active across navigation and jumps to each actual control. If narration fails, read-only action prompts use a reading timer; result explanations remain paused for Retry/Continue. User interaction, Stop, or a loading error interrupts the sequence. No import, saved setting or business record is changed.

Performance Analytics requests use the Performance analytics summary report type. “These 3 systems” resolves directly to all three connected systems, and a correction identifying the current Performance Analytics page continues the previous report request. The CSV has independent Total, Status, Category and Month breakdowns from date/source-filtered operation records. These sections repeat the same matched records and must not be added together. Inventory quantities and club directory counts are outside this report.

After download, the workflow explicitly selects the registered report-preview stop. This internal continuation bypasses the natural-language tour intent gate (which correctly sends ordinary questions about numbers to chat). If AI narration fails, the guide still presents a factual fallback using the verified row count, source, date range and download response. It does not report a failed walkthrough after a successful CSV merely because the follow-up text contains “numbers” or “do not”.

Generic OLAP demos first request an authenticated, read-only comparison of all warehouse sources within the current date bounds. There is no Maintenance fallback. An explicit source request is preserved; otherwise the highest observed weighted attention count is selected (Pending ×3, On hold ×2, Assigned/In progress/Borrowed/Overdue ×1, with record volume breaking ties). This is a transparent comparison rule, not a severity model or proof of urgency. With no attention-status records, the largest available source is described as a representative comparison. Unavailable source counts remain unknown. Category/status choices follow actual stored observations and are rechecked against live control options after each pivot. Generic OLAP recommendations also receive the all-source comparison while retaining the applied pivot query separately. Imported snapshots may lag source systems.

Three-system Analytics summaries have a dedicated workflow: visit Club Event Facilitation, Equipment Borrowing, and Maintenance and Repairs tabs; use All dates; refresh and wait for each response; read the structured aggregate metadata from each actual tab; then combine those captured readings into one report. The report contains metric units, breakdowns, source periods and per-source read times, including club directory and current inventory metrics. Captured report state belongs to the account-scoped AdminDataProvider and is discarded with that provider. The CSV uses those exact captured values rather than a later operations-record query. It is built locally from sanitized, already-authenticated analytics responses; captured values are not submitted as server-verified AI context. Final narration and the chat summary use the same captured figures. A failed tab stops before a complete summary or CSV can be claimed. Generic custom-date analytics reports retain their existing date-filtered operations-summary flow; the three-tab capture format supports All dates only.
