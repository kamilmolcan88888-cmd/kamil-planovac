// Worked time, overtime and weekend surcharges. Pure functions, integer minutes and cents.
//
// Rules (documented for users in the company form):
// - An entry belongs to the local date on which it STARTED (night shifts are not split).
// - Worked minutes = (end - start) - break.
// - Saturday / Sunday minutes get the company's Saturday / Sunday surcharge.
// - On weekdays, minutes above the company's daily threshold (summed per day and company)
//   are overtime and get the overtime surcharge. Weekend minutes never count as overtime too
//   (no double surcharge).

import { isoWeekday, type LocalDate } from "./time";

export const MAX_ENTRY_MINUTES = 24 * 60;

export type EntryTimes = { startAt: Date; endAt: Date | null; breakMinutes: number };

/** Worked minutes of an entry; a running entry is measured until `now`. Never negative. */
export function workedMinutes(entry: EntryTimes, now: Date = new Date()): number {
  const end = entry.endAt ?? now;
  const gross = Math.floor((end.getTime() - entry.startAt.getTime()) / 60_000);
  return Math.max(0, gross - entry.breakMinutes);
}

export type EntryError = "endBeforeStart" | "entryTooLong" | "breakTooLong" | "negativeBreak";

/** Validates a finished entry. Returns null when valid. */
export function validateEntryTimes(startAt: Date, endAt: Date, breakMinutes: number): EntryError | null {
  const gross = (endAt.getTime() - startAt.getTime()) / 60_000;
  if (breakMinutes < 0) return "negativeBreak";
  if (gross <= 0) return "endBeforeStart";
  if (gross > MAX_ENTRY_MINUTES) return "entryTooLong";
  if (breakMinutes >= gross) return "breakTooLong";
  return null;
}

export type PayRules = {
  hourlyRateCents: number;
  /** Daily threshold for overtime in minutes; null = no overtime. */
  overtimeAfterMinutes: number | null;
  overtimeSurchargePct: number;
  saturdaySurchargePct: number;
  sundaySurchargePct: number;
};

export type DayWork = { date: LocalDate; minutes: number };

export type PaySummary = {
  totalMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  saturdayMinutes: number;
  sundayMinutes: number;
  amountCents: number;
};

export const emptySummary = (): PaySummary => ({
  totalMinutes: 0,
  regularMinutes: 0,
  overtimeMinutes: 0,
  saturdayMinutes: 0,
  sundayMinutes: 0,
  amountCents: 0,
});

/** Amount for minutes at rate with a surcharge, rounded half-up to whole cents. */
export function amountFor(minutes: number, hourlyRateCents: number, surchargePct = 0): number {
  // Integer arithmetic until the final division.
  return Math.round((minutes * hourlyRateCents * (100 + surchargePct)) / 6000);
}

/** Pay summary for one company's work. Entries of the same day are summed before overtime. */
export function summarizePay(work: DayWork[], rules: PayRules): PaySummary {
  const perDay = new Map<LocalDate, number>();
  for (const w of work) perDay.set(w.date, (perDay.get(w.date) ?? 0) + w.minutes);

  const s = emptySummary();
  for (const [date, minutes] of perDay) {
    const wd = isoWeekday(date);
    s.totalMinutes += minutes;
    if (wd === 6) s.saturdayMinutes += minutes;
    else if (wd === 7) s.sundayMinutes += minutes;
    else if (rules.overtimeAfterMinutes !== null && minutes > rules.overtimeAfterMinutes) {
      s.regularMinutes += rules.overtimeAfterMinutes;
      s.overtimeMinutes += minutes - rules.overtimeAfterMinutes;
    } else s.regularMinutes += minutes;
  }

  s.amountCents =
    amountFor(s.regularMinutes, rules.hourlyRateCents) +
    amountFor(s.overtimeMinutes, rules.hourlyRateCents, rules.overtimeSurchargePct) +
    amountFor(s.saturdayMinutes, rules.hourlyRateCents, rules.saturdaySurchargePct) +
    amountFor(s.sundayMinutes, rules.hourlyRateCents, rules.sundaySurchargePct);
  return s;
}

/** "7:05" style h:mm formatting for minute totals. */
export function formatMinutes(minutes: number): string {
  const sign = minutes < 0 ? "-" : "";
  const m = Math.abs(minutes);
  return `${sign}${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}
