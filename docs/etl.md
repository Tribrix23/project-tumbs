# ETL jobs

The ETL Monitoring module supports live read-only checks, manual warehouse
imports, an hourly or rolling 24-hour schedule, progress polling, and the latest
30 persisted runs. Schedules start paused. A check never creates an import.

Click an import's start time to open its details dialog, including the recorded
source results, timing, and quality failures. These describe that historical run.

**Run check** and **Check for updates** both perform a read-only source-quality
and freshness check. They compare validated live record IDs and analytics fields
with each source's latest stored snapshot. New, updated, and removed/excluded
counts are separate; equal record counts alone do not imply freshness. Invalid
records are covered by quality warnings, rather than counted as importable new
records. Unreachable sources and snapshot read errors are explicitly unverified.
Checks show their timestamp and are not a continuous live-data guarantee. An
import changing the compared snapshot invalidates the displayed freshness status
until another check. No additional migration is required for these checks.

## Install

Run `npm run db:etl` with `DIRECT_DB_ACCESS` in `.env`. This applies only
`supabase/migrations/044_etl.sql`: three additive, service-role-only tables and two RPCs. It does
not apply the application's older schema or modify source systems.

Manual imports run through Next.js `after()` so the response can return a run ID
immediately. The hosting platform must allow sufficient execution time for the
source reads and writes (source reads time out after 10 seconds). A five-minute
database lease marks interrupted imports as failed and lets the next run recover.
There is one active run across manual imports, cron calls, and app instances.
Source snapshot writes validate that lease inside the same database transaction.

## Connect a scheduler

Set a strong `CRON_SECRET` in the app's environment. The scheduler must send
`Authorization: Bearer <CRON_SECRET>` to `GET /api/cron/etl`. The endpoint fails
closed when that secret is missing. Do not put the secret in a URL or client code.

### Vercel with GitHub Actions (production)

`.github/workflows/etl-imports.yml` checks for due imports every 15 minutes and
also supports a manual **Run workflow** trigger. It uses the same repository
Actions secrets as the exam-reminders workflow:

- `APP_URL`: the production HTTPS URL of the deployed Vercel app.
- `CRON_SECRET`: exactly the same value as the Vercel Production environment variable.

Deploy the ETL code to Vercel and put the workflow on the repository's default
branch. If the Vercel environment variable was added or changed, redeploy so the
server receives it. Then open GitHub Actions → ETL Warehouse Imports → Run
workflow. Even with imports paused, this registers a scheduler heartbeat. Refresh
ETL Monitoring, choose a frequency, enable the schedule, and save. Run the workflow
again for the first due import, or wait for the next scheduled check.

The workflow only imports when the saved schedule is enabled and due; its manual
trigger does not override a paused or future schedule. **Run import** in the app
always requests a manual import independently of the schedule. No local terminal
worker is needed for this production setup. GitHub may delay scheduled executions,
so imports begin on the first actual check after their due time.

The repository does not also configure a Vercel cron for ETL, preventing duplicate
scheduler triggers. Native Vercel cron can be configured instead if desired and
supported by the deployment plan; do not run both schedulers unnecessarily.

### Local development / another Node host

For local development or a persistent Node deployment, start the app and run
`npm run etl:worker` in another terminal. The worker calls the endpoint every
minute. Set `ETL_APP_URL` if the app is not at `http://localhost:3000`. Keep the
worker running with the deployment's process manager.

For another hosting service, configure an authenticated
HTTP scheduler at least hourly. Merely saving a schedule in the UI does not
install an external scheduler. The UI reports the last actual scheduler tick;
it does not claim scheduling is connected just because a secret exists.

Enable a schedule in ETL Monitoring after the scheduler is connected. The first
run is due immediately, and starts at the next scheduler tick. Future due times
are measured from the scheduled run's start, at one-hour or 24-hour intervals.
Jobs start at the first scheduler tick at or after their due time. Times in the
dashboard are Philippine time. Pausing prevents new scheduled runs; an import
already in progress finishes. Manual runs do not change the scheduled due time.

## Warehouse behavior

Each successful source import atomically replaces that source's saved snapshot.
Bad dates, missing titles, missing IDs, and repeated IDs are flagged and excluded;
the first occurrence of each source ID is kept if otherwise valid. Values are
trimmed and status separators normalized. Participant targets apply only to clubs.
An empty source produces a valid empty snapshot. Failed source reads or failed
snapshot writes keep that source's last successful import. A run with rejected
records or unavailable sources completes with warnings; a run with no imported
sources fails. Import failure after some writes keeps those completed imports.

Data Warehouse and OLAP use the saved snapshots after the first successful import.
Before that, or before ETL tables are installed, they retain their original live
read behavior. Sources without a saved snapshot are shown as not imported once
warehouse imports have begun. Snapshot timestamps make data freshness visible.
Persisted run history is never fabricated for checks performed before installation.

## Verification

`npm run test:etl` checks quality counts, transformation, validation, and status
helpers. `npm run test:olap` checks aggregation. Both require Node 22.15 or later.

`npm run test:etl:db` runs PostgreSQL integration tests when
`ETL_TEST_DATABASE_URL` points to a disposable local database named `etl_test`.
It applies the migration twice, resets ETL test tables, and checks concurrency,
due times, atomic snapshot replacement, lease recovery, and access restrictions.
It refuses remote databases and other database names. Without that variable,
the database tests are skipped.
