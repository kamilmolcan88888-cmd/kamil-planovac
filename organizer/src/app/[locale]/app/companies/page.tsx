import { ChevronRight, Plus } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { formatMoney } from "@/lib/domain/money";
import { listCompanies, listSites } from "@/server/services/companies";
import { requireUser } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("companies") };
}

export default async function CompaniesPage({ params, searchParams }: PageProps<"/[locale]/app/companies">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("companies");
  const showArchived = (await searchParams).archived === "1";

  const [all, siteList] = await Promise.all([listCompanies(user.id, { includeArchived: true }), listSites(user.id)]);
  const list = all.filter((c) => c.archived === showArchived);
  const archivedCount = all.filter((c) => c.archived).length;
  const siteCount = (id: string) => siteList.filter((s) => s.companyId === id).length;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{showArchived ? t("archivedTitle") : t("title")}</h1>
        <Link href="/app/companies/new" className={buttonVariants({ size: "sm" })}>
          <Plus aria-hidden />
          {t("add")}
        </Link>
      </div>

      {list.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
          {showArchived ? t("noArchived") : t("empty")}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {list.map((c) => (
            <li key={c.id}>
              <Link href={`/app/companies/${c.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-muted">
                {c.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- small data-URL logo
                  <img src={c.logo} alt="" className="size-10 rounded object-contain" />
                ) : (
                  <span className="flex size-10 items-center justify-center rounded bg-muted font-bold">{c.name.slice(0, 1)}</span>
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-semibold">{c.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {c.country}
                    {c.hourlyRateCents > 0 ? ` · ${t("perHour", { amount: formatMoney(c.hourlyRateCents, c.currency, locale) })}` : ""}
                    {` · ${t("siteCount", { count: siteCount(c.id) })}`}
                  </span>
                </div>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {showArchived ? (
        <Link href="/app/companies" className="min-h-12 py-3 text-center font-medium text-primary">
          {t("showActive")}
        </Link>
      ) : archivedCount > 0 ? (
        <Link href={{ pathname: "/app/companies", query: { archived: "1" } }} className="min-h-12 py-3 text-center font-medium text-primary">
          {t("showArchived", { count: archivedCount })}
        </Link>
      ) : null}
    </>
  );
}
