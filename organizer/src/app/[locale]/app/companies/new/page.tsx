import { getTranslations, setRequestLocale } from "next-intl/server";
import { CompanyForm } from "@/components/app/company-form";
import { requireUser } from "@/server/session";

export default async function NewCompanyPage({ params }: PageProps<"/[locale]/app/companies/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();
  const t = await getTranslations("companyForm");
  return (
    <>
      <h1 className="text-2xl font-bold">{t("newTitle")}</h1>
      <CompanyForm />
    </>
  );
}
