import { MailCheck } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function CheckEmailPage({ params }: PageProps<"/[locale]/login/check-email">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  return (
    <div className="flex flex-col items-center gap-4 py-8 text-center">
      <MailCheck className="size-14 text-primary" aria-hidden />
      <h1 className="text-2xl font-bold">{t("checkEmailTitle")}</h1>
      <p className="text-muted-foreground">{t("checkEmailText")}</p>
      <Link href="/login" className="min-h-12 py-3 font-semibold text-primary">
        {t("backToLogin")}
      </Link>
    </div>
  );
}
