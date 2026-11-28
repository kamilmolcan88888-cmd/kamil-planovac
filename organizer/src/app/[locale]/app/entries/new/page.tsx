import { getTranslations, setRequestLocale } from "next-intl/server";
import { EntryForm } from "@/components/app/entry-form";
import { redirect } from "@/i18n/navigation";
import { isValidLocalDate, toLocalDate } from "@/lib/domain/time";
import { listCompanies, listSites } from "@/server/services/companies";
import { getLastUsed } from "@/server/services/entries";
import { requireUser } from "@/server/session";

export default async function NewEntryPage({ params, searchParams }: PageProps<"/[locale]/app/entries/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("entryForm");
  const sp = await searchParams;

  const [companyList, siteList, lastUsed] = await Promise.all([listCompanies(user.id), listSites(user.id), getLastUsed(user.id)]);
  if (companyList.length === 0) redirect({ href: "/app/companies/new", locale });

  const date = typeof sp.date === "string" && isValidLocalDate(sp.date) ? sp.date : toLocalDate(new Date(), user.timeZone);
  const companyId = companyList.some((c) => c.id === lastUsed?.companyId) ? lastUsed!.companyId : companyList[0].id;

  return (
    <>
      <h1 className="text-2xl font-bold">{t("newTitle")}</h1>
      <EntryForm
        companies={companyList.map((c) => ({ id: c.id, name: c.name }))}
        sites={siteList.map((s) => ({ id: s.id, name: s.name, companyId: s.companyId }))}
        // Default working day; the user adjusts the times.
        entry={{ companyId, siteId: lastUsed?.siteId ?? null, start: `${date}T07:00`, end: `${date}T16:00`, breakMinutes: 30, note: "" }}
      />
    </>
  );
}
