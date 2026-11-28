import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/lib/env";
import * as schema from "./schema";

// One connection pool per server process (reused across hot reloads in dev).
const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

export const sql = globalForDb.sql ?? postgres(env().DATABASE_URL, { max: 10 });
if (env().NODE_ENV !== "production") globalForDb.sql = sql;

export const db = drizzle(sql, { schema });
