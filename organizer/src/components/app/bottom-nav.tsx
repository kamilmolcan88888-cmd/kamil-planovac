"use client";

import { Building2, ListChecks, Settings, Timer } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const items = [
  { href: "/app", icon: Timer, key: "timer" },
  { href: "/app/entries", icon: ListChecks, key: "entries" },
  { href: "/app/companies", icon: Building2, key: "companies" },
  { href: "/app/settings", icon: Settings, key: "settings" },
] as const;

/** Bottom tab bar on phones; inline links in the header on desktop. */
export function BottomNav({ variant }: { variant: "bottom" | "top" }) {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/app" ? pathname === "/app" : pathname.startsWith(href));

  if (variant === "top") {
    return (
      <nav aria-label={t("label")} className="hidden gap-1 md:flex">
        {items.map(({ href, key }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? "page" : undefined}
            className={cn(
              "flex min-h-12 items-center rounded-lg px-3 font-medium",
              isActive(href) ? "bg-primary/10 text-primary" : "hover:bg-muted",
            )}
          >
            {t(key)}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="mx-auto grid max-w-3xl grid-cols-4">
        {items.map(({ href, icon: Icon, key }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isActive(href) ? "page" : undefined}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-medium",
                isActive(href) ? "text-primary" : "text-muted-foreground",
              )}
            >
              <Icon className="size-6" aria-hidden />
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
