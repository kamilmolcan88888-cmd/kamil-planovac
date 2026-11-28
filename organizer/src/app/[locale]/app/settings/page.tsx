import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SettingsForm } from "@/components/app/settings-form";
import { SubmitButton } from "@/components/submit-button";
import { ThemeSwitch } from "@/components/theme";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { signOutAction } from "@/server/actions/auth";
import { requireUser } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav");
  return { title: t("settings") };
}

export default async function SettingsPage({ params, searchParams }: PageProps<"/[locale]/app/settings">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("settings");
  const saved = (await searchParams).saved === "1";

  return (
    <>
      <h1 className="text-2xl font-bold">{t("title")}</h1>
      {saved ? (
        <p role="status" className="rounded-lg bg-success/10 p-3 font-medium text-success">
          {t("saved")}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("profileTitle")}</CardTitle>
          <p className="text-sm text-muted-foreground">{user.email}</p>
        </CardHeader>
        <CardContent>
          <SettingsForm user={{ name: user.name ?? "", locale: user.locale, timeZone: user.timeZone }} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("themeTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ThemeSwitch />
        </CardContent>
      </Card>

      <form action={signOutAction}>
        <SubmitButton variant="outline" className="w-full">
          <LogOut aria-hidden />
          {t("signOut")}
        </SubmitButton>
      </form>
    </>
  );
}
