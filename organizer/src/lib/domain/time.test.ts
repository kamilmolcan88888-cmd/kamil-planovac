import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  eachDay,
  endOfMonth,
  isoWeekNumber,
  isoWeekday,
  isValidLocalDate,
  parseLocalDateTime,
  startOfWeek,
  toLocalDate,
  toLocalTime,
  zonedToUtc,
} from "./time";

const TZ = "Europe/Berlin";

describe("zonedToUtc", () => {
  it("converts winter and summer wall-clock times", () => {
    expect(zonedToUtc("2026-01-15", "07:00", TZ).toISOString()).toBe("2026-01-15T06:00:00.000Z");
    expect(zonedToUtc("2026-07-15", "07:00", TZ).toISOString()).toBe("2026-07-15T05:00:00.000Z");
  });

  it("handles the spring-forward gap (02:30 does not exist on 2026-03-29)", () => {
    expect(zonedToUtc("2026-03-29", "02:30", TZ).toISOString()).toBe("2026-03-29T01:30:00.000Z");
    expect(toLocalTime(zonedToUtc("2026-03-29", "02:30", TZ), TZ)).toBe("03:30");
  });

  it("resolves the ambiguous fall-back hour to the first occurrence", () => {
    expect(zonedToUtc("2026-10-25", "02:30", TZ).toISOString()).toBe("2026-10-25T00:30:00.000Z");
  });

  it("round-trips with toLocalDate/toLocalTime", () => {
    const d = zonedToUtc("2026-11-30", "23:45", TZ);
    expect(toLocalDate(d, TZ)).toBe("2026-11-30");
    expect(toLocalTime(d, TZ)).toBe("23:45");
  });
});

describe("parseLocalDateTime", () => {
  it("parses datetime-local values and rejects garbage", () => {
    expect(parseLocalDateTime("2026-02-01T08:15", TZ)?.toISOString()).toBe("2026-02-01T07:15:00.000Z");
    expect(parseLocalDateTime("2026-02-30T08:15", TZ)).toBeNull();
    expect(parseLocalDateTime("yesterday", TZ)).toBeNull();
  });
});

describe("toLocalDate", () => {
  it("assigns late-evening UTC instants to the next local day", () => {
    expect(toLocalDate(new Date("2026-06-30T22:30:00Z"), TZ)).toBe("2026-07-01");
  });
});

describe("calendar arithmetic", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("clamps day when adding months", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-03-15", -3)).toBe("2025-12-15");
  });

  it("computes weekdays, week start and month end", () => {
    expect(isoWeekday("2026-11-30")).toBe(1); // Monday
    expect(isoWeekday("2026-11-29")).toBe(7); // Sunday
    expect(startOfWeek("2026-11-29")).toBe("2026-11-23");
    expect(endOfMonth("2028-02-10")).toBe("2028-02-29");
  });

  it("computes ISO week numbers", () => {
    expect(isoWeekNumber("2026-01-01")).toBe(1);
    expect(isoWeekNumber("2027-01-01")).toBe(53);
    expect(isoWeekNumber("2026-11-30")).toBe(49);
  });

  it("lists days inclusively", () => {
    expect(eachDay("2026-02-27", "2026-03-02")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01", "2026-03-02"]);
  });

  it("validates local dates", () => {
    expect(isValidLocalDate("2026-02-29")).toBe(false);
    expect(isValidLocalDate("2028-02-29")).toBe(true);
  });
});
