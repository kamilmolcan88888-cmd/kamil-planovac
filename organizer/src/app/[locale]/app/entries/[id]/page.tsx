import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { EntryForm } from "@/components/app/entry-form";
import { toLocalDateTimeInput } from "@/lib/domain/time";
import { listCompanies, listSites } from "@/server/services/companies";
import { getEntry } from "@/server/services/entries";
import { requireUser } from "@/server/session";

export default async function EditEntryPage({ params }: PageProps<"/[locale]/app/entries/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("entryForm");

  const entry = await getEntry(user.id, id);
  if (!entry || !entry.endAt) notFound();
  const [companyList, siteList] = await Promise.all([
    listCompanies(user.id, { includeArchived: true }),
    listSites(user.id, undefined, { includeArchived: true }),
  ]);

  return (
    <>
      <h1 className="text-2xl font-bold">{t("editTitle")}</h1>
      <EntryForm
        companies={companyList.filter((c) => !c.archived || c.id === entry.companyId).map((c) => ({ id: c.id, name: c.name }))}
        sites={siteList.filter((s) => !s.archived || s.id === entry.siteId).map((s) => ({ id: s.id, name: s.name, companyId: s.companyId }))}
        entry={{
          id: entry.id,
          companyId: entry.companyId,
          siteId: entry.siteId,
          start: toLocalDateTimeInput(entry.startAt, user.timeZone),
          end: toLocalDateTimeInput(entry.endAt, user.timeZone),
          breakMinutes: entry.breakMinutes,
          note: entry.note,
        }}
      />
    </>
  );
}
