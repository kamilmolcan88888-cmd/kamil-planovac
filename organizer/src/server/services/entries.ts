// Time entries: timer start/stop, manual entries, period queries and summaries.

import { and, asc, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { db } from "@/db";
import { companies, sites, timeEntries, type Company, type TimeEntry } from "@/db/schema";
import { summarizePay, validateEntryTimes, workedMinutes, type EntryError, type PaySummary } from "@/lib/domain/hours";
import type { Period } from "@/lib/domain/periods";
import { addDays, parseLocalDateTime, toLocalDate, zonedToUtc, type LocalDate } from "@/lib/domain/time";
import type { EntryInput } from "@/lib/validation";
import { getCompany, siteBelongsTo } from "./companies";

export type EntryRow = TimeEntry & { companyName: string; siteName: string | null; date: LocalDate; minutes: number };

export async function getRunningEntry(userId: string) {
  const [row] = await db
    .select({ entry: timeEntries, companyName: companies.name, siteName: sites.name })
    .from(timeEntries)
    .innerJoin(companies, eq(companies.id, timeEntries.companyId))
    .leftJoin(sites, eq(sites.id, timeEntries.siteId))
    .where(and(eq(timeEntries.userId, userId), isNull(timeEntries.endAt)))
    .limit(1);
  return row ? { ...row.entry, companyName: row.companyName, siteName: row.siteName } : null;
}

/** Company/site of the most recent entry – preselected in the timer and the manual form. */
export async function getLastUsed(userId: string) {
  const [row] = await db
    .select({ companyId: timeEntries.companyId, siteId: timeEntries.siteId })
    .from(timeEntries)
    .where(eq(timeEntries.userId, userId))
    .orderBy(desc(timeEntries.startAt))
    .limit(1);
  return row ?? null;
}

export type ServiceError ="notFound" | "alreadyRunning" | "notRunning" | EntryError;

export async function startTimer(
  userId: string,
  companyId: string,
  siteId: string | null,
  now = new Date(),
): Promise<ServiceError | null> {
  if (!(await getCompany(userId, companyId)) || !(await siteBelongsTo(userId, companyId, siteId))) return "notFound";
  if (await getRunningEntry(userId)) return "alreadyRunning";
  // Round down to the minute so stored times match what the user sees.
  const startAt = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  try {
    await db.insert(timeEntries).values({ userId, companyId, siteId, startAt });
  } catch {
    return "alreadyRunning"; // unique partial index: a parallel tap already started one
  }
  return null;
}

export async function stopTimer(
  userId: string,
  breakMinutes: number,
  note: string,
  now = new Date(),
): Promise<ServiceError | null> {
  const running = await getRunningEntry(userId);
  if (!running) return "notRunning";
  const endAt = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  // A timer stopped within the same minute still ends one minute after start.
  const safeEnd = endAt <= running.startAt ? new Date(running.startAt.getTime() + 60_000) : endAt;
  const gross = (safeEnd.getTime() - running.startAt.getTime()) / 60_000;
  await db
    .update(timeEntries)
    .set({ endAt: safeEnd, breakMinutes: Math.min(breakMinutes, Math.max(0, gross - 1)), note: note || running.note })
    .where(and(eq(timeEntries.id, running.id), eq(timeEntries.userId, userId)));
  return null;
}

export async function discardRunning(userId: string) {
  await db.delete(timeEntries).where(and(eq(timeEntries.userId, userId), isNull(timeEntries.endAt)));
}

type Resolved = { error: EntryError } | { error: null; startAt: Date; endAt: Date };

function resolveTimes(input: EntryInput, timeZone: string): Resolved {
  const startAt = parseLocalDateTime(input.start, timeZone);
  const endAt = parseLocalDateTime(input.end, timeZone);
  if (!startAt || !endAt) return { error: "endBeforeStart" };
  const error = validateEntryTimes(startAt, endAt, input.breakMinutes);
  return error ? { error } : { error: null, startAt, endAt };
}

export async function createEntry(userId: string, timeZone: string, input: EntryInput): Promise<ServiceError | null> {
  if (!(await getCompany(userId, input.companyId)) || !(await siteBelongsTo(userId, input.companyId, input.siteId)))
    return "notFound";
  const t = resolveTimes(input, timeZone);
  if (t.error !== null) return t.error;
  await db.insert(timeEntries).values({
    userId,
    companyId: input.companyId,
    siteId: input.siteId,
    startAt: t.startAt,
    endAt: t.endAt,
    breakMinutes: input.breakMinutes,
    note: input.note,
  });
  return null;
}

export async function getEntry(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(timeEntries)
    .where(and(eq(timeEntries.id, id), eq(timeEntries.userId, userId)))
    .limit(1);
  return row;
}

export async function updateEntry(userId: string, timeZone: string, id: string, input: EntryInput): Promise<ServiceError | null> {
  const existing = await getEntry(userId, id);
  if (!existing || !existing.endAt) return "notFound"; // running entries are edited via the timer
  if (!(await getCompany(userId, input.companyId)) || !(await siteBelongsTo(userId, input.companyId, input.siteId)))
    return "notFound";
  const t = resolveTimes(input, timeZone);
  if (t.error !== null) return t.error;
  await db
    .update(timeEntries)
    .set({
      companyId: input.companyId,
      siteId: input.siteId,
      startAt: t.startAt,
      endAt: t.endAt,
      breakMinutes: input.breakMinutes,
      note: input.note,
    })
    .where(and(eq(timeEntries.id, id), eq(timeEntries.userId, userId)));
  return null;
}

export async function deleteEntry(userId: string, id: string) {
  await db.delete(timeEntries).where(and(eq(timeEntries.id, id), eq(timeEntries.userId, userId)));
}

/** Entries that started within the period (inclusive local dates), oldest first. */
export async function listEntries(
  userId: string,
  timeZone: string,
  period: Pick<Period, "from" | "to">,
  filter: { companyId?: string } = {},
  now = new Date(),
): Promise<EntryRow[]> {
  const fromUtc = zonedToUtc(period.from, "00:00", timeZone);
  const toUtc = zonedToUtc(addDays(period.to, 1), "00:00", timeZone);
  const conds = [eq(timeEntries.userId, userId), gte(timeEntries.startAt, fromUtc), lt(timeEntries.startAt, toUtc)];
  if (filter.companyId) conds.push(eq(timeEntries.companyId, filter.companyId));
  const rows = await db
    .select({ entry: timeEntries, companyName: companies.name, siteName: sites.name })
    .from(timeEntries)
    .innerJoin(companies, eq(companies.id, timeEntries.companyId))
    .leftJoin(sites, eq(sites.id, timeEntries.siteId))
    .where(and(...conds))
    .orderBy(asc(timeEntries.startAt));
  return rows.map((r) => ({
    ...r.entry,
    companyName: r.companyName,
    siteName: r.siteName,
    date: toLocalDate(r.entry.startAt, timeZone),
    minutes: workedMinutes(r.entry, now),
  }));
}

export type CompanySummary = { company: Company; summary: PaySummary };

/** Pay summaries per company for already listed entries (finished entries only). */
export function summarizeByCompany(entries: EntryRow[], companyList: Company[]): CompanySummary[] {
  const byId = new Map(companyList.map((c) => [c.id, c]));
  const groups = new Map<string, EntryRow[]>();
  for (const e of entries) {
    if (!e.endAt) continue;
    groups.set(e.companyId, [...(groups.get(e.companyId) ?? []), e]);
  }
  const out: CompanySummary[] = [];
  for (const [companyId, list] of groups) {
    const company = byId.get(companyId);
    if (!company) continue;
    out.push({
      company,
      summary: summarizePay(
        list.map((e) => ({ date: e.date, minutes: e.minutes })),
        {
          hourlyRateCents: company.hourlyRateCents,
          overtimeAfterMinutes: company.overtimeAfterMinutes,
          overtimeSurchargePct: company.overtimeSurchargePct,
          saturdaySurchargePct: company.saturdaySurchargePct,
          sundaySurchargePct: company.sundaySurchargePct,
        },
      ),
    });
  }
  return out.sort((a, b) => a.company.name.localeCompare(b.company.name));
}
