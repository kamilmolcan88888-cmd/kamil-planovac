import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const base = {
  DATABASE_URL: "postgres://u:p@localhost:5433/organizer",
  AUTH_SECRET: "x".repeat(32),
};

describe("parseEnv", () => {
  it("accepts a valid environment and applies defaults", () => {
    const env = parseEnv(base);
    expect(env.APP_URL).toBe("http://localhost:3000");
    expect(env.NODE_ENV).toBe("development");
    expect(env.AUTH_APPLE_ENABLED).toBe(false);
    expect(env.AUTH_GOOGLE_ID).toBeUndefined();
  });

  it("treats empty optional values as missing", () => {
    expect(parseEnv({ ...base, AUTH_GOOGLE_ID: "" }).AUTH_GOOGLE_ID).toBeUndefined();
  });

  it("rejects a missing DATABASE_URL and a short AUTH_SECRET with readable messages", () => {
    expect(() => parseEnv({ AUTH_SECRET: base.AUTH_SECRET })).toThrow(/DATABASE_URL/);
    expect(() => parseEnv({ ...base, AUTH_SECRET: "short" })).toThrow(/AUTH_SECRET/);
  });
});
