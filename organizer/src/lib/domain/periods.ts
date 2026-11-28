// Period views: day / week (Mon–Sun) / month / custom range ("turnus").

import { addDays, addMonths, daysBetween, endOfMonth, isValidLocalDate, startOfMonth, startOfWeek, type LocalDate } from "./time";

export const VIEWS = ["day", "week", "month", "range"] as const;
export type View = (typeof VIEWS)[number];

export type Period = { view: View; from: LocalDate; to: LocalDate };

/** Longest custom range we allow in one view (keeps queries bounded). */
export const MAX_RANGE_DAYS = 400;

export function periodFor(view: View, anchor: LocalDate, rangeTo?: LocalDate): Period {
  switch (view) {
    case "day":
      return { view, from: anchor, to: anchor };
    case "week": {
      const from = startOfWeek(anchor);
      return { view, from, to: addDays(from, 6) };
    }
    case "month":
      return { view, from: startOfMonth(anchor), to: endOfMonth(anchor) };
    case "range": {
      let to = rangeTo && isValidLocalDate(rangeTo) && rangeTo >= anchor ? rangeTo : addDays(anchor, 27);
      if (daysBetween(anchor, to) > MAX_RANGE_DAYS) to = addDays(anchor, MAX_RANGE_DAYS);
      return { view, from: anchor, to };
    }
  }
}

/** Previous / next period of the same kind (a custom range shifts by its own length). */
export function shiftPeriod(p: Period, direction: 1 | -1): Period {
  switch (p.view) {
    case "day":
      return periodFor("day", addDays(p.from, direction));
    case "week":
      return periodFor("week", addDays(p.from, 7 * direction));
    case "month":
      return periodFor("month", addMonths(p.from, direction));
    case "range": {
      const len = daysBetween(p.from, p.to) + 1;
      return periodFor("range", addDays(p.from, len * direction), addDays(p.to, len * direction));
    }
  }
}

/** Parses URL search params into a period, falling back to the current week. */
export function parsePeriod(params: { view?: string; from?: string; to?: string }, today: LocalDate): Period {
  const view = (VIEWS as readonly string[]).includes(params.view ?? "") ? (params.view as View) : "week";
  const anchor = params.from && isValidLocalDate(params.from) ? params.from : today;
  return periodFor(view, anchor, params.to);
}
