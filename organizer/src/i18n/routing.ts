import { defineRouting } from "next-intl/routing";

/** Fully translated and routed. */
export const locales = ["sk", "de", "en"] as const;
/** Message files exist (keys prepared), not routed until translated. */
export const preparedLocales = ["cs", "pl", "es"] as const;

export type Locale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "sk",
  // sk has no prefix (/app), others do (/de/app, /en/app).
  localePrefix: "as-needed",
});

export function isLocale(value: string | undefined | null): value is Locale {
  return !!value && (locales as readonly string[]).includes(value);
}
