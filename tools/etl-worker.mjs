// Run alongside `npm run dev` / `npm start` outside platforms providing cron.
const origin = process.env.ETL_APP_URL || "http://localhost:3000";
if (!process.env.CRON_SECRET?.trim()) throw new Error("CRON_SECRET is required for the ETL scheduler.");
let stopped = false;
const stop = () => { stopped = true; };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
console.log(`ETL scheduler polling ${origin}; only due, enabled jobs will run.`);
while (!stopped) {
  try {
    const response = await fetch(new URL("/api/cron/etl", origin), {
      headers: { authorization: `Bearer ${process.env.CRON_SECRET.trim()}` }, signal: AbortSignal.timeout(180_000),
    });
    if (!response.ok) console.error(`Scheduler tick returned HTTP ${response.status}.`);
    else {
      const result = await response.json();
      if (result.runId) console.log(`Processed ETL run ${result.runId}.`);
    }
  } catch {
    console.error("Scheduler could not reach the app. It will retry in one minute.");
  }
  for (let second = 0; second < 60 && !stopped; second++) await new Promise((resolve) => setTimeout(resolve, 1000));
}
