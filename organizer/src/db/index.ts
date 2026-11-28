import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// One connection pool per server process (reused across hot reloads in dev).
// postgres() connects lazily, so importing this at build time is harmless;
// DATABASE_URL is validated at server start (src/instrumentation.ts).
const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

export const sql = globalForDb.sql ?? postgres(process.env.DATABASE_URL ?? "", { max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.sql = sql;

export const db = drizzle(sql, { schema });
export type Db = typeof db;
