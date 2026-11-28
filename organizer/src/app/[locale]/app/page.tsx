import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { EntryList } from "@/components/app/entry-list";
import { Timer } from "@/components/app/timer";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { formatMinutes } from "@/lib/domain/hours";
import { toLocalDate, toLocalTime } from "@/lib/domain/time";
import { listCompanies, listSites } from "@/server/services/companies";
import { getLastUsed, getRunningEntry, listEntries } from "@/server/services/entries";
import { requireUser } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("timer") };
}

export default async function TimerPage({ params }: PageProps<"/[locale]/app">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("timer");

  const today = toLocalDate(new Date(), user.timeZone);
  const [companyList, siteList, running, lastUsed, todays] = await Promise.all([
    listCompanies(user.id),
    listSites(user.id),
    getRunningEntry(user.id),
    getLastUsed(user.id),
    listEntries(user.id, user.timeZone, { from: today, to: today }),
  ]);
  const todayMinutes = todays.reduce((sum, e) => sum + e.minutes, 0);

  return (
    <>
      <h1 className="sr-only">{t("title")}</h1>
      {companyList.length === 0 && !running ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("noCompanyTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-muted-foreground">{t("noCompanyText")}</p>
            <Link href="/app/companies/new" className={buttonVariants({ size: "lg" })}>
              {t("addCompany")}
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Timer
          companies={companyList.map((c) => ({ id: c.id, name: c.name }))}
          sites={siteList.map((s) => ({ id: s.id, name: s.name, companyId: s.companyId }))}
          running={
            running
              ? {
                  startAt: running.startAt.toISOString(),
                  startTime: toLocalTime(running.startAt, user.timeZone),
                  companyName: running.companyName,
                  siteName: running.siteName,
                  note: running.note,
                }
              : null
          }
          defaultCompanyId={lastUsed?.companyId ?? companyList[0]?.id}
          defaultSiteId={lastUsed?.siteId ?? undefined}
        />
      )}

      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">{t("today")}</h2>
          <span className="font-mono text-lg font-semibold tabular-nums">{formatMinutes(todayMinutes)} h</span>
        </div>
        <EntryList entries={todays} timeZone={user.timeZone} emptyText={t("noEntriesToday")} />
        <Link href={{ pathname: "/app/entries/new", query: { date: today } }} className={buttonVariants({ variant: "outline" })}>
          {t("addManual")}
        </Link>
      </section>
    </>
  );
}
