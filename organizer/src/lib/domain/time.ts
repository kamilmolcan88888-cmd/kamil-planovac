// Time-zone aware date helpers built on Intl only (no date library).
// "Local date" = calendar date string "YYYY-MM-DD" in the user's IANA time zone.

export type LocalDate = string; // YYYY-MM-DD

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = dtfCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    dtfCache.set(timeZone, f);
  }
  return f;
}

type WallClock = { year: number; month: number; day: number; hour: number; minute: number; second: number };

export function wallClock(instant: Date, timeZone: string): WallClock {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
  };
}

/** Offset of the zone from UTC at the given instant, in minutes (Berlin summer = +120). */
export function zoneOffsetMinutes(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

const pad = (n: number, len = 2) => String(n).padStart(len, "0");

export function toLocalDate(instant: Date, timeZone: string): LocalDate {
  const w = wallClock(instant, timeZone);
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
}

/** "HH:mm" in the given zone. */
export function toLocalTime(instant: Date, timeZone: string): string {
  const w = wallClock(instant, timeZone);
  return `${pad(w.hour)}:${pad(w.minute)}`;
}

/** Value for <input type="datetime-local">: "YYYY-MM-DDTHH:mm". */
export function toLocalDateTimeInput(instant: Date, timeZone: string): string {
  return `${toLocalDate(instant, timeZone)}T${toLocalTime(instant, timeZone)}`;
}

/**
 * Converts a wall-clock time in a zone to a UTC instant.
 * Non-existent times (spring-forward gap) are shifted forward by the gap;
 * ambiguous times (autumn fall-back) resolve to the first occurrence.
 */
export function zonedToUtc(date: LocalDate, time: string, timeZone: string): Date {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Try both candidate offsets around the guess and keep one that maps back to the same wall clock.
  const offsets = new Set([
    zoneOffsetMinutes(new Date(guess - 12 * 3600_000), timeZone),
    zoneOffsetMinutes(new Date(guess), timeZone),
    zoneOffsetMinutes(new Date(guess + 12 * 3600_000), timeZone),
  ]);
  const candidates = [...offsets]
    .map((off) => guess - off * 60_000)
    .filter((t) => {
      const w = wallClock(new Date(t), timeZone);
      return w.year === y && w.month === mo && w.day === d && w.hour === h && w.minute === mi;
    })
    .sort((a, b) => a - b);
  if (candidates.length > 0) return new Date(candidates[0]);
  // In a DST gap: use the offset valid before the gap, which lands after the gap.
  const before = zoneOffsetMinutes(new Date(guess - 12 * 3600_000), timeZone);
  return new Date(guess - before * 60_000);
}

/** Parses "YYYY-MM-DDTHH:mm" (datetime-local) in a zone. */
export function parseLocalDateTime(value: string, timeZone: string): Date | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(value);
  if (!m || !isValidLocalDate(m[1])) return null;
  return zonedToUtc(m[1], m[2], timeZone);
}

export function isValidLocalDate(value: string): value is LocalDate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// ---- pure calendar arithmetic on LocalDate (time-zone independent) ----

function toUtcDate(d: LocalDate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}
function fromUtcDate(d: Date): LocalDate {
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(d: LocalDate, days: number): LocalDate {
  const dt = toUtcDate(d);
  dt.setUTCDate(dt.getUTCDate() + days);
  return fromUtcDate(dt);
}

export function addMonths(d: LocalDate, months: number): LocalDate {
  const [y, m, day] = d.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return fromUtcDate(target);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function isoWeekday(d: LocalDate): number {
  const wd = toUtcDate(d).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function startOfWeek(d: LocalDate): LocalDate {
  return addDays(d, 1 - isoWeekday(d));
}

export function startOfMonth(d: LocalDate): LocalDate {
  return `${d.slice(0, 7)}-01`;
}

export function endOfMonth(d: LocalDate): LocalDate {
  return addDays(addMonths(startOfMonth(d), 1), -1);
}

/** Number of days from a to b (b - a). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((toUtcDate(b).getTime() - toUtcDate(a).getTime()) / 86_400_000);
}

/** Inclusive list of dates from..to. */
export function eachDay(from: LocalDate, to: LocalDate): LocalDate[] {
  const out: LocalDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** ISO 8601 week number. */
export function isoWeekNumber(d: LocalDate): number {
  const thursday = addDays(d, 4 - isoWeekday(d));
  const jan1 = `${thursday.slice(0, 4)}-01-01`;
  return Math.floor(daysBetween(jan1, thursday) / 7) + 1;
}
