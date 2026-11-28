import { describe, expect, it } from "vitest";
import { amountFor, formatMinutes, summarizePay, validateEntryTimes, workedMinutes, type PayRules } from "./hours";

const d = (iso: string) => new Date(iso);

describe("workedMinutes", () => {
  it("subtracts the break", () => {
    expect(workedMinutes({ startAt: d("2026-11-30T06:00:00Z"), endAt: d("2026-11-30T15:30:00Z"), breakMinutes: 30 })).toBe(540);
  });

  it("measures a running entry until now and ignores seconds", () => {
    const now = d("2026-11-30T08:10:59Z");
    expect(workedMinutes({ startAt: d("2026-11-30T06:00:00Z"), endAt: null, breakMinutes: 0 }, now)).toBe(130);
  });

  it("never returns negative minutes", () => {
    expect(workedMinutes({ startAt: d("2026-11-30T06:00:00Z"), endAt: d("2026-11-30T06:10:00Z"), breakMinutes: 30 })).toBe(0);
  });
});

describe("validateEntryTimes", () => {
  const start = d("2026-11-30T06:00:00Z");
  it("accepts a normal day and an overnight shift", () => {
    expect(validateEntryTimes(start, d("2026-11-30T14:00:00Z"), 30)).toBeNull();
    expect(validateEntryTimes(d("2026-11-30T20:00:00Z"), d("2026-12-01T05:00:00Z"), 0)).toBeNull();
  });
  it("rejects invalid ranges and breaks", () => {
    expect(validateEntryTimes(start, start, 0)).toBe("endBeforeStart");
    expect(validateEntryTimes(start, d("2026-12-01T07:00:00Z"), 0)).toBe("entryTooLong");
    expect(validateEntryTimes(start, d("2026-11-30T07:00:00Z"), 60)).toBe("breakTooLong");
    expect(validateEntryTimes(start, d("2026-11-30T07:00:00Z"), -1)).toBe("negativeBreak");
  });
});

describe("amountFor", () => {
  it("computes hourly pay with surcharge and rounds to cents", () => {
    expect(amountFor(60, 2500)).toBe(2500);
    expect(amountFor(90, 2500, 25)).toBe(4688); // 1.5 h * 25 € * 1.25 = 46.875 €
    expect(amountFor(1, 1999)).toBe(33); // 0.3331... €
  });
});

describe("summarizePay", () => {
  const rules: PayRules = {
    hourlyRateCents: 2000,
    overtimeAfterMinutes: 480,
    overtimeSurchargePct: 25,
    saturdaySurchargePct: 50,
    sundaySurchargePct: 100,
  };

  it("splits weekday overtime per day, summing entries of the same day first", () => {
    // Mon 2026-11-30: 6 h + 4 h = 10 h -> 8 regular + 2 overtime
    // Tue 2026-12-01: 7 h -> regular
    const s = summarizePay(
      [
        { date: "2026-11-30", minutes: 360 },
        { date: "2026-11-30", minutes: 240 },
        { date: "2026-12-01", minutes: 420 },
      ],
      rules,
    );
    expect(s).toMatchObject({ totalMinutes: 1020, regularMinutes: 900, overtimeMinutes: 120 });
    expect(s.amountCents).toBe(15 * 2000 + 2 * 2500); // 300 € + 50 €
  });

  it("applies weekend surcharges without overtime stacking", () => {
    const s = summarizePay(
      [
        { date: "2026-12-05", minutes: 600 }, // Saturday 10 h
        { date: "2026-12-06", minutes: 120 }, // Sunday 2 h
      ],
      rules,
    );
    expect(s).toMatchObject({ saturdayMinutes: 600, sundayMinutes: 120, overtimeMinutes: 0, regularMinutes: 0 });
    expect(s.amountCents).toBe(10 * 3000 + 2 * 4000);
  });

  it("has no overtime when the threshold is disabled", () => {
    const s = summarizePay([{ date: "2026-11-30", minutes: 720 }], { ...rules, overtimeAfterMinutes: null });
    expect(s).toMatchObject({ regularMinutes: 720, overtimeMinutes: 0, amountCents: 24000 });
  });

  it("returns zeros for no work", () => {
    expect(summarizePay([], rules).amountCents).toBe(0);
  });
});

describe("formatMinutes", () => {
  it("formats as h:mm", () => {
    expect(formatMinutes(0)).toBe("0:00");
    expect(formatMinutes(425)).toBe("7:05");
    expect(formatMinutes(6000)).toBe("100:00");
  });
});
