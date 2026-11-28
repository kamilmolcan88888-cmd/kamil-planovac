import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("Montáž-2026!");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("Montáž-2026!", hash)).toBe(true);
    expect(await verifyPassword("montáž-2026!", hash)).toBe(false);
  });

  it("uses a random salt", async () => {
    expect(await hashPassword("same")).not.toBe(await hashPassword("same"));
  });

  it("rejects malformed stored hashes", async () => {
    expect(await verifyPassword("x", "plain-text")).toBe(false);
  });
});
