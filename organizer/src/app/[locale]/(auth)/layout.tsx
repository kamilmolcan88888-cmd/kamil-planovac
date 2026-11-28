import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeToggle } from "@/components/theme";
import { redirect } from "@/i18n/navigation";
import { currentUser } from "@/server/session";

export default async function AuthLayout({ children }: LayoutProps<"/[locale]">) {
  if (await currentUser()) redirect({ href: "/app", locale: await getLocale() });
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-4 py-2">
        <Brand />
        <div className="flex items-center">
          <Suspense>
            <LanguageSwitcher />
          </Suspense>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">{children}</main>
    </div>
  );
}
