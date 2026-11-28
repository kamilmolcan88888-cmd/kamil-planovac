"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { users } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { fieldErrors, settingsSchema } from "@/lib/validation";
import { requireUser } from "@/server/session";
import { failed, formObject, type ActionState } from "./types";

export async function saveSettingsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = settingsSchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });

  await db
    .update(users)
    .set({ name: parsed.data.name, locale: parsed.data.locale, timeZone: parsed.data.timeZone })
    .where(eq(users.id, user.id));

  // Remember the language for the next visit (read by next-intl's proxy).
  (await cookies()).set("NEXT_LOCALE", parsed.data.locale, { path: "/", maxAge: 365 * 24 * 3600, sameSite: "lax" });
  redirect({ href: { pathname: "/app/settings", query: { saved: "1" } }, locale: parsed.data.locale });
  return { ok: true };
}
