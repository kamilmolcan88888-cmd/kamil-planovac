import { z } from "zod";

// Server-side environment. Validated at server start (src/instrumentation.ts), not at build time.
// Add new variables here AND to .env.example.
const optional = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  APP_URL: z.string().url().default("http://localhost:3000"),

  // Auth.js reads AUTH_SECRET / AUTH_URL / AUTH_TRUST_HOST / AUTH_GOOGLE_* itself; validated here for clear errors.
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters (npx auth secret)"),
  AUTH_GOOGLE_ID: optional,
  AUTH_GOOGLE_SECRET: optional,
  // Apple login is prepared but OFF until the iPhone app exists.
  AUTH_APPLE_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  AUTH_APPLE_ID: optional,
  AUTH_APPLE_SECRET: optional,

  // Magic-link e-mail. Without EMAIL_SERVER the link is printed to the server log (dev only).
  EMAIL_SERVER: optional, // e.g. smtp://user:pass@smtp.example.com:587
  EMAIL_FROM: z.string().default("Organizer PRO <no-reply@prehladsk.sk>"),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join("\n")}`);
  }
  const env = result.data;
  if (env.NODE_ENV === "production" && !env.EMAIL_SERVER) {
    console.warn("[env] EMAIL_SERVER is not set – magic-link login is disabled.");
  }
  return env;
}

let cached: Env | undefined;
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
