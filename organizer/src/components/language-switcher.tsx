"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link, usePathname } from "@/i18n/navigation";
import { locales } from "@/i18n/routing";
import { cn } from "@/lib/utils";

/** SK / DE / EN links to the same page in another language. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const t = useTranslations("language");
  const locale = useLocale();
  const pathname = usePathname();
  const search = useSearchParams();
  const query = Object.fromEntries(search.entries());
  return (
    <nav aria-label={t("label")} className={cn("flex gap-1", className)}>
      {locales.map((l) => (
        <Link
          key={l}
          href={{ pathname, query }}
          locale={l}
          aria-current={l === locale ? "true" : undefined}
          title={t(l)}
          className={cn(
            "flex min-h-12 min-w-12 items-center justify-center rounded-lg px-2 text-sm font-semibold uppercase",
            l === locale ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted",
          )}
        >
          {l}
        </Link>
      ))}
    </nav>
  );
}
