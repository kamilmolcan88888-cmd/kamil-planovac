// Money is always integer cents. Conversions only at the edges (forms, display).

export const CURRENCIES = ["EUR", "CZK", "PLN", "CHF"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** Parses user input like "25", "25,5", "25.50", "1 234,56" into cents. Returns null if invalid. */
export function parseMoneyToCents(input: string): number | null {
  const cleaned = input.replace(/[\s ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Cents to a plain decimal string for form inputs: 2550 -> "25.50". */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatMoney(cents: number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}
