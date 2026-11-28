import { describe, expect, it } from "vitest";
import { parsePeriod, periodFor, shiftPeriod } from "./periods";

describe("periodFor", () => {
  it("builds day, week (Mon–Sun) and month periods", () => {
    expect(periodFor("day", "2026-11-28")).toEqual({ view: "day", from: "2026-11-28", to: "2026-11-28" });
    expect(periodFor("week", "2026-11-28")).toEqual({ view: "week", from: "2026-11-23", to: "2026-11-29" });
    expect(periodFor("month", "2026-02-14")).toEqual({ view: "month", from: "2026-02-01", to: "2026-02-28" });
  });

  it("defaults a custom range (turnus) to 4 weeks and caps it", () => {
    expect(periodFor("range", "2026-11-02").to).toBe("2026-11-29");
    expect(periodFor("range", "2026-11-02", "2026-10-01").to).toBe("2026-11-29"); // end before start ignored
    expect(periodFor("range", "2026-01-01", "2030-01-01").to).toBe("2027-02-05");
  });
});

describe("shiftPeriod", () => {
  it("moves to the previous/next period", () => {
    expect(shiftPeriod(periodFor("week", "2026-11-28"), 1).from).toBe("2026-11-30");
    expect(shiftPeriod(periodFor("month", "2026-01-31"), 1)).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(shiftPeriod(periodFor("range", "2026-11-02", "2026-11-29"), 1)).toMatchObject({ from: "2026-11-30", to: "2026-12-27" });
    expect(shiftPeriod(periodFor("day", "2026-03-01"), -1).from).toBe("2026-02-28");
  });
});

describe("parsePeriod", () => {
  it("falls back to the current week for invalid params", () => {
    expect(parsePeriod({ view: "nonsense", from: "2026-13-01" }, "2026-11-28")).toEqual({
      view: "week",
      from: "2026-11-23",
      to: "2026-11-29",
    });
  });
});
