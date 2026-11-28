import { getFormatter } from "next-intl/server";
import type { LocalDate } from "@/lib/domain/time";

/** Formats a calendar date (no time zone shift: interpreted at UTC noon). */
export async function formatLocalDate(d: LocalDate, options: Pick<Intl.DateTimeFormatOptions, "weekday" | "day" | "month" | "year">) {
  const format = await getFormatter();
  return format.dateTime(new Date(`${d}T12:00:00Z`), { ...options, timeZone: "UTC" });
}
