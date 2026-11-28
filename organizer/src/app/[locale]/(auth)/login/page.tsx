import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { enabledProviders } from "@/auth";
import { LoginForms } from "@/components/app/auth-forms";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("loginTitle") };
}

// Auth.js redirects here with ?error=<type> when something fails (expired link, account conflict, …).
const KNOWN_ERRORS = ["Verification", "OAuthAccountNotLinked", "AccessDenied", "Configuration"];

export default async function LoginPage({ params, searchParams }: PageProps<"/[locale]/login">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("auth");
  const sp = await searchParams;
  const rawError = typeof sp.error === "string" ? sp.error : undefined;
  const error = rawError ? (KNOWN_ERRORS.includes(rawError) ? `auth${rawError}` : "authFailed") : undefined;

  return (
    <>
      <h1 className="text-2xl font-bold">{t("loginTitle")}</h1>
      <LoginForms providers={enabledProviders()} initialError={error} />
      <p className="text-center text-muted-foreground">
        {t("noAccount")}{" "}
        <Link href="/register" className="font-semibold text-primary underline-offset-4 hover:underline">
          {t("registerLink")}
        </Link>
      </p>
    </>
  );
}
