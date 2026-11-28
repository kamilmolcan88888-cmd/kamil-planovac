// Drizzle schema. After changing this file run: npm run db:generate && npm run db:migrate
// Conventions: snake_case columns, money in integer cents, durations in integer minutes,
// timestamps as timestamptz (UTC instants). Every user-owned row carries user_id.

import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import type { AdapterAccountType } from "next-auth/adapters";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ---------- Auth.js tables (property names are required by @auth/drizzle-adapter) ----------

export const users = pgTable("users", {
  id: id(),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: timestamp("email_verified", { mode: "date", withTimezone: true }),
  image: text("image"),
  passwordHash: text("password_hash"),
  locale: varchar("locale", { length: 5 }).notNull().default("sk"),
  timeZone: text("time_zone").notNull().default("Europe/Berlin"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const accounts = pgTable(
  "accounts",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("provider_account_id").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] }), index("accounts_user_idx").on(t.userId)],
);

// Unused with JWT sessions, but the adapter expects the table to exist.
export const sessions = pgTable("sessions", {
  sessionToken: text("session_token").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp("expires", { mode: "date", withTimezone: true }).notNull(),
});

export const verificationTokens = pgTable(
  "verification_tokens",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: timestamp("expires", { mode: "date", withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.identifier, t.token] })],
);

// ---------- Domain ----------

/** A client the user works for (the company that receives the Stundenzettel / invoice). */
export const companies = pgTable(
  "companies",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address").notNull().default(""),
    country: varchar("country", { length: 2 }).notNull().default("DE"),
    regNo: text("reg_no").notNull().default(""), // IČO / Handelsregister
    vatId: text("vat_id").notNull().default(""), // IČ DPH / USt-IdNr
    hourlyRateCents: integer("hourly_rate_cents").notNull().default(0),
    currency: varchar("currency", { length: 3 }).notNull().default("EUR"),
    /** Small logo as a data URL (png/jpeg/webp, size-limited in validation). */
    logo: text("logo"),
    overtimeAfterMinutes: integer("overtime_after_minutes"), // null = no overtime
    overtimeSurchargePct: integer("overtime_surcharge_pct").notNull().default(0),
    saturdaySurchargePct: integer("saturday_surcharge_pct").notNull().default(0),
    sundaySurchargePct: integer("sunday_surcharge_pct").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("companies_user_idx").on(t.userId)],
);

/** Construction site / project belonging to a company. */
export const sites = pgTable(
  "sites",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address").notNull().default(""),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sites_company_idx").on(t.companyId), index("sites_user_idx").on(t.userId)],
);

/** One block of work. end_at IS NULL means the timer is running (max one per user). */
export const timeEntries = pgTable(
  "time_entries",
  {
    id: id(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    siteId: text("site_id").references(() => sites.id, { onDelete: "set null" }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }),
    breakMinutes: integer("break_minutes").notNull().default(0),
    note: text("note").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("time_entries_user_start_idx").on(t.userId, t.startAt),
    index("time_entries_company_idx").on(t.companyId),
    uniqueIndex("time_entries_one_running_per_user").on(t.userId).where(sql`${t.endAt} IS NULL`),
  ],
);

export type User = typeof users.$inferSelect;
export type Company = typeof companies.$inferSelect;
export type Site = typeof sites.$inferSelect;
export type TimeEntry = typeof timeEntries.$inferSelect;
