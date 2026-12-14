import { readFileSync } from "node:fs";
import { Client } from "pg";

if (!process.env.DIRECT_DB_ACCESS) throw new Error("DIRECT_DB_ACCESS is required to install ETL storage.");
const client = new Client({ connectionString: process.env.DIRECT_DB_ACCESS, ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 10_000 });
try {
  await client.connect();
  await client.query(readFileSync(new URL("../supabase/migrations/044_etl.sql", import.meta.url), "utf8"));
  console.log("ETL tables and functions installed. Schedules are paused by default.");
} finally {
  await client.end();
}
