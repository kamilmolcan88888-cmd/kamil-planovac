import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArchiveCompanyButton, CompanyForm } from "@/components/app/company-form";
import { SiteSection } from "@/components/app/site-section";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { centsToInput } from "@/lib/domain/money";
import { getCompany, listSites } from "@/server/services/companies";
import { requireUser } from "@/server/session";

export default async function CompanyPage({ params }: PageProps<"/[locale]/app/companies/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("companyForm");

  const company = await getCompany(user.id, id);
  if (!company) notFound();
  const siteList = await listSites(user.id, company.id, { includeArchived: true });

  return (
    <>
      <h1 className="text-2xl font-bold">{company.name}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t("sitesTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <SiteSection companyId={company.id} sites={siteList.map((s) => ({ id: s.id, name: s.name, address: s.address, archived: s.archived }))} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("detailsTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <CompanyForm
            company={{
              id: company.id,
              name: company.name,
              address: company.address,
              country: company.country,
              regNo: company.regNo,
              vatId: company.vatId,
              hourlyRate: locale === "en" ? centsToInput(company.hourlyRateCents) : centsToInput(company.hourlyRateCents).replace(".", ","),
              currency: company.currency,
              overtimeAfterHours: company.overtimeAfterMinutes === null ? "" : String(company.overtimeAfterMinutes / 60),
              overtimeSurchargePct: String(company.overtimeSurchargePct),
              saturdaySurchargePct: String(company.saturdaySurchargePct),
              sundaySurchargePct: String(company.sundaySurchargePct),
              logo: company.logo,
            }}
          />
        </CardContent>
      </Card>

      <ArchiveCompanyButton id={company.id} archived={company.archived} />
    </>
  );
}
