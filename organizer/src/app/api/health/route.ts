import { connection } from "next/server";
import { sql } from "@/db";

// Liveness + DB check for Docker/Cloudflare monitoring. Never cached.
export async function GET() {
  await connection();
  const started = Date.now();
  try {
    await sql`select 1`;
    return Response.json({ status: "ok", db: "ok", latencyMs: Date.now() - started });
  } catch {
    return Response.json({ status: "error", db: "unreachable" }, { status: 503 });
  }
}
