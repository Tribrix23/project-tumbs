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

Navigation is the executable write-like capability: Vin does not run imports,
mutate records, edit accounts, send emails, or change permissions. It also has
authenticated read access to bounded structured summaries, as described below.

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
relevant numbers, explain their scope, and add a useful observation or next check.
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
supplies validated prose only; it cannot choose arbitrary DOM targets. Data comes
from server readers, not private DOM text or screenshots. Tours never change
filters, submit forms, or start imports. Sections without a structured summary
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
lets the user start it. If speech fails or the key is missing, the bubble shows
Voice unavailable and uses text timing. Audio is cached only in memory for the
current walkthrough and object URLs are revoked on leaving a step. Generation
is bounded to 110 words per request and 60 requests per account per 10 minutes
per server instance, with at most two simultaneous requests. These are local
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
