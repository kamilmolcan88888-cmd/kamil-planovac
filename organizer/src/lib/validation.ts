// zod schemas for every user input. Messages are i18n keys under "errors.*" (translated in the UI).
// Shared by server actions today and by JSON API routes for the mobile app later.

import { z } from "zod";
import { CURRENCIES, parseMoneyToCents } from "./domain/money";
import { isValidTimeZone } from "./domain/time";
import { locales } from "@/i18n/routing";

const trimmed = (max: number) => z.string().trim().max(max, "tooLong");
const required = (max: number) => trimmed(max).min(1, "required");
const email = z.string().trim().toLowerCase().max(254, "tooLong").email("invalidEmail");
const idField = z.string().trim().min(1, "required").max(64);
const optionalId = z
  .string()
  .trim()
  .max(64)
  .optional()
  .transform((v) => (v ? v : null));

const percent = z.coerce.number({ message: "invalidNumber" }).int("invalidNumber").min(0, "outOfRange").max(300, "outOfRange");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "required").max(200, "tooLong"),
});

export const registerSchema = z.object({
  name: required(100),
  email,
  password: z.string().min(8, "passwordTooShort").max(200, "tooLong"),
});

export const magicLinkSchema = z.object({ email });

export const companySchema = z.object({
  name: required(120),
  address: trimmed(500).default(""),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, "invalidCountry"),
  regNo: trimmed(40).default(""),
  vatId: trimmed(40).default(""),
  hourlyRate: z.string().transform((v, ctx) => {
    const cents = parseMoneyToCents(v);
    if (cents === null || cents > 100_000_00) {
      ctx.addIssue({ code: "custom", message: "invalidMoney" });
      return z.NEVER;
    }
    return cents;
  }),
  currency: z.enum(CURRENCIES, { message: "required" }),
  // Empty = no overtime; otherwise hours per day (e.g. "8" or "8,5").
  overtimeAfterHours: z
    .string()
    .trim()
    .default("")
    .transform((v, ctx) => {
      if (v === "") return null;
      const h = Number(v.replace(",", "."));
      if (!Number.isFinite(h) || h <= 0 || h > 24) {
        ctx.addIssue({ code: "custom", message: "outOfRange" });
        return z.NEVER;
      }
      return Math.round(h * 60);
    }),
  overtimeSurchargePct: percent,
  saturdaySurchargePct: percent,
  sundaySurchargePct: percent,
});
export type CompanyInput = z.infer<typeof companySchema>;

export const LOGO_MAX_BYTES = 300 * 1024;
export const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export const siteSchema = z.object({
  companyId: idField,
  name: required(120),
  address: trimmed(500).default(""),
});
export type SiteInput = z.infer<typeof siteSchema>;

const dateTimeLocal = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "invalidDateTime");

export const entrySchema = z.object({
  companyId: idField,
  siteId: optionalId,
  start: dateTimeLocal,
  end: dateTimeLocal,
  breakMinutes: z.coerce.number({ message: "invalidNumber" }).int("invalidNumber").min(0, "outOfRange").max(720, "outOfRange"),
  note: trimmed(500).default(""),
});
export type EntryInput = z.infer<typeof entrySchema>;

export const startTimerSchema = z.object({
  companyId: idField,
  siteId: optionalId,
});

export const stopTimerSchema = z.object({
  breakMinutes: z.coerce.number({ message: "invalidNumber" }).int().min(0, "outOfRange").max(720, "outOfRange").default(0),
  note: trimmed(500).default(""),
});

export const settingsSchema = z.object({
  name: required(100),
  locale: z.enum(locales),
  timeZone: z.string().refine(isValidTimeZone, "invalidTimeZone"),
});

/** Flattens zod issues to { field: errorKey } (first error per field). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_form");
    out[key] ??= issue.message;
  }
  return out;
}
