import { connection } from "next/server";

// Liveness + DB check for Docker/Cloudflare monitoring. Never cached.
export async function GET() {
  await connection();
  const started = Date.now();
  try {
    // Imported lazily so a missing DATABASE_URL yields 503 instead of a crash.
    const { sql } = await import("@/db");
    await sql`select 1`;
    return Response.json({ status: "ok", db: "ok", latencyMs: Date.now() - started });
  } catch {
    return Response.json({ status: "error", db: "unreachable" }, { status: 503 });
  }
}
