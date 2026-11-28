import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EntryList } from "@/components/app/entry-list";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { formatMinutes } from "@/lib/domain/hours";
import { formatMoney } from "@/lib/domain/money";
import { parsePeriod, shiftPeriod, VIEWS, type Period } from "@/lib/domain/periods";
import { isoWeekNumber, toLocalDate } from "@/lib/domain/time";
import { cn } from "@/lib/utils";
import { formatLocalDate } from "@/server/format";
import { listCompanies } from "@/server/services/companies";
import { listEntries, summarizeByCompany, type EntryRow } from "@/server/services/entries";
import { requireUser } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("entries") };
}

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
const periodQuery = (p: Period) => (p.view === "range" ? { view: p.view, from: p.from, to: p.to } : { view: p.view, from: p.from });

export default async function EntriesPage({ params, searchParams }: PageProps<"/[locale]/app/entries">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("entries");
  const sp = await searchParams;

  const today = toLocalDate(new Date(), user.timeZone);
  const period = parsePeriod({ view: one(sp.view), from: one(sp.from), to: one(sp.to) }, today);
  const companyFilter = one(sp.company);

  const [entries, companyList] = await Promise.all([
    listEntries(user.id, user.timeZone, period, { companyId: companyFilter }),
    listCompanies(user.id, { includeArchived: true }),
  ]);
  const summaries = summarizeByCompany(entries, companyList);
  const totalMinutes = entries.reduce((s, e) => s + e.minutes, 0);

  // Group by local date, newest day first.
  const byDay = new Map<string, EntryRow[]>();
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  const days = await Promise.all(
    [...byDay.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(async ([date, list]) => ({
        date,
        list,
        label: await formatLocalDate(date, { weekday: "short", day: "numeric", month: "numeric" }),
      })),
  );

  const title =
    period.view === "day"
      ? await formatLocalDate(period.from, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : period.view === "month"
        ? await formatLocalDate(period.from, { month: "long", year: "numeric" })
        : `${await formatLocalDate(period.from, { day: "numeric", month: "numeric" })} – ${await formatLocalDate(period.to, { day: "numeric", month: "numeric", year: "numeric" })}`;

  const prev = shiftPeriod(period, -1);
  const next = shiftPeriod(period, 1);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        <Link href={{ pathname: "/app/entries/new", query: { date: period.view === "day" ? period.from : today } }} className={buttonVariants({ size: "sm" })}>
          <Plus aria-hidden />
          {t("add")}
        </Link>
      </div>

      {/* View switch */}
      <nav aria-label={t("viewLabel")} className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
        {VIEWS.map((v) => (
          <Link
            key={v}
            href={{ pathname: "/app/entries", query: { view: v, from: v === "range" ? period.from : today } }}
            aria-current={period.view === v ? "page" : undefined}
            className={cn(
              "flex min-h-12 items-center justify-center rounded-md text-sm font-semibold",
              period.view === v ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {t(`view.${v}`)}
          </Link>
        ))}
      </nav>

      {/* Period navigation */}
      <div className="flex items-center justify-between gap-2">
        <Link href={{ pathname: "/app/entries", query: periodQuery(prev) }} className={buttonVariants({ variant: "outline", size: "icon" })} aria-label={t("previous")}>
          <ChevronLeft aria-hidden />
        </Link>
        <div className="text-center">
          <p className="font-semibold capitalize">{title}</p>
          {period.view === "week" ? <p className="text-sm text-muted-foreground">{t("weekNumber", { week: isoWeekNumber(period.from) })}</p> : null}
        </div>
        <Link href={{ pathname: "/app/entries", query: periodQuery(next) }} className={buttonVariants({ variant: "outline", size: "icon" })} aria-label={t("next")}>
          <ChevronRight aria-hidden />
        </Link>
      </div>

      {period.view === "range" ? (
        <form className="grid grid-cols-[1fr_1fr_auto] items-end gap-2" method="get">
          <input type="hidden" name="view" value="range" />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="range-from">{t("from")}</Label>
            <Input id="range-from" type="date" name="from" defaultValue={period.from} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="range-to">{t("to")}</Label>
            <Input id="range-to" type="date" name="to" defaultValue={period.to} required />
          </div>
          <button type="submit" className={buttonVariants({ variant: "secondary" })}>
            {t("show")}
          </button>
        </form>
      ) : null}

      {/* Summary */}
      <Card>
        <CardContent className="flex flex-col gap-3 pt-4">
          <div className="flex items-baseline justify-between">
            <span className="font-semibold">{t("total")}</span>
            <span className="font-mono text-2xl font-bold tabular-nums">{formatMinutes(totalMinutes)} h</span>
          </div>
          {summaries.map(({ company, summary }) => (
            <div key={company.id} className="flex flex-col gap-1 border-t border-border pt-3 text-sm">
              <div className="flex justify-between gap-2 text-base">
                <span className="font-medium">{company.name}</span>
                <span className="font-mono font-semibold tabular-nums">{formatMinutes(summary.totalMinutes)} h</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                {summary.overtimeMinutes > 0 ? <span>{t("overtime", { hours: formatMinutes(summary.overtimeMinutes) })}</span> : null}
                {summary.saturdayMinutes > 0 ? <span>{t("saturday", { hours: formatMinutes(summary.saturdayMinutes) })}</span> : null}
                {summary.sundayMinutes > 0 ? <span>{t("sunday", { hours: formatMinutes(summary.sundayMinutes) })}</span> : null}
                {company.hourlyRateCents > 0 ? (
                  <span className="font-medium text-foreground">{t("earned", { amount: formatMoney(summary.amountCents, company.currency, locale) })}</span>
                ) : null}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Entries by day */}
      {days.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">{t("empty")}</p>
      ) : (
        days.map(({ date, list, label }) => (
          <section key={date} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold capitalize">{label}</h2>
              <span className="font-mono text-sm font-semibold tabular-nums text-muted-foreground">
                {formatMinutes(list.reduce((s, e) => s + e.minutes, 0))} h
              </span>
            </div>
            <EntryList entries={list} timeZone={user.timeZone} emptyText="" />
          </section>
        ))
      )}
    </>
  );
}
