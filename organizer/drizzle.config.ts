import { defineConfig } from "drizzle-kit";

// drizzle-kit does not read .env by itself; load it when present (Node >= 22).
try {
  process.loadEnvFile(".env");
} catch {
  // No .env file – rely on real environment variables (CI, Docker).
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
});
