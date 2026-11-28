import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { enabledProviders } from "@/auth";
import { RegisterForm } from "@/components/app/auth-forms";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("registerTitle") };
}

export default async function RegisterPage({ params }: PageProps<"/[locale]/register">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  return (
    <>
      <div>
        <h1 className="text-2xl font-bold">{t("registerTitle")}</h1>
        <p className="text-muted-foreground">{t("registerSubtitle")}</p>
      </div>
      <RegisterForm google={enabledProviders().google} />
      <p className="text-center text-muted-foreground">
        {t("haveAccount")}{" "}
        <Link href="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t("loginLink")}
        </Link>
      </p>
    </>
  );
}
