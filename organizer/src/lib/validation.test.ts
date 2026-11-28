import { describe, expect, it } from "vitest";
import { companySchema, entrySchema, fieldErrors, registerSchema, settingsSchema } from "./validation";

const company = {
  name: " Elektro Müller GmbH ",
  country: "de",
  hourlyRate: "32,50",
  currency: "EUR",
  overtimeAfterHours: "8,5",
  overtimeSurchargePct: "25",
  saturdaySurchargePct: "50",
  sundaySurchargePct: "100",
};

describe("companySchema", () => {
  it("normalises a valid company", () => {
    const c = companySchema.parse(company);
    expect(c).toMatchObject({ name: "Elektro Müller GmbH", country: "DE" });
    expect(c.hourlyRate).toBe(3250);
    expect(c.overtimeAfterHours).toBe(510);
    expect(c.address).toBe("");
  });

  it("treats empty overtime as disabled", () => {
    expect(companySchema.parse({ ...company, overtimeAfterHours: "" }).overtimeAfterHours).toBeNull();
  });

  it("reports field error keys", () => {
    const r = companySchema.safeParse({ ...company, name: "", hourlyRate: "abc", overtimeSurchargePct: "500", country: "Germany" });
    expect(r.success).toBe(false);
    if (!r.success)
      expect(fieldErrors(r.error)).toEqual({
        name: "required",
        hourlyRate: "invalidMoney",
        overtimeSurchargePct: "outOfRange",
        country: "invalidCountry",
      });
  });
});

describe("entrySchema", () => {
  it("accepts a manual entry and maps an empty site to null", () => {
    const e = entrySchema.parse({ companyId: "c1", siteId: "", start: "2026-11-30T07:00", end: "2026-11-30T16:00", breakMinutes: "30" });
    expect(e).toMatchObject({ siteId: null, breakMinutes: 30, note: "" });
  });

  it("rejects malformed date-times", () => {
    expect(entrySchema.safeParse({ companyId: "c1", start: "30.11.2026 07:00", end: "x", breakMinutes: 0 }).success).toBe(false);
  });
});

describe("registerSchema / settingsSchema", () => {
  it("lower-cases e-mail and requires 8+ character passwords", () => {
    expect(registerSchema.parse({ name: "Kamil", email: " Kamil@Example.COM ", password: "12345678" }).email).toBe("kamil@example.com");
    expect(registerSchema.safeParse({ name: "K", email: "k@x.sk", password: "short" }).success).toBe(false);
  });

  it("validates IANA time zones and supported locales", () => {
    expect(settingsSchema.safeParse({ name: "K", locale: "de", timeZone: "Europe/Berlin" }).success).toBe(true);
    expect(settingsSchema.safeParse({ name: "K", locale: "fr", timeZone: "Europe/Berlin" }).success).toBe(false);
    expect(settingsSchema.safeParse({ name: "K", locale: "sk", timeZone: "Mars/Base" }).success).toBe(false);
  });
});
