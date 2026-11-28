import { CalendarClock, FileText, Timer } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { currentUser } from "@/server/session";

// Simple start page. The full landing page (pricing, FAQ, SEO) comes in phase 6.
export default async function Home({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const user = await currentUser();

  const features = [
    { icon: Timer, title: t("f1Title"), text: t("f1Text") },
    { icon: CalendarClock, title: t("f2Title"), text: t("f2Text") },
    { icon: FileText, title: t("f3Title"), text: t("f3Text") },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 px-4 py-2">
        <Brand />
        <div className="flex items-center">
          <Suspense>
            <LanguageSwitcher />
          </Suspense>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-10">
        <section className="flex flex-col gap-4">
          <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{t("title")}</h1>
          <p className="text-lg text-muted-foreground">{t("subtitle")}</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            {user ? (
              <Link href="/app" className={buttonVariants({ size: "lg" })}>
                {t("openApp")}
              </Link>
            ) : (
              <>
                <Link href="/register" className={buttonVariants({ size: "lg" })}>
                  {t("register")}
                </Link>
                <Link href="/login" className={buttonVariants({ size: "lg", variant: "outline" })}>
                  {t("login")}
                </Link>
              </>
            )}
          </div>
        </section>
        <section className="grid gap-4 sm:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-xl border border-border p-4">
              <Icon className="mb-2 size-6 text-primary" aria-hidden />
              <h2 className="font-semibold">{title}</h2>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
