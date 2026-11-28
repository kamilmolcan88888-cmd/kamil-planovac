import { eq } from "drizzle-orm";
import { getLocale } from "next-intl/server";
import { cache } from "react";
import { auth } from "@/auth";
import { db } from "@/db";
import { users, type User } from "@/db/schema";
import { redirect } from "@/i18n/navigation";

/** Current user row or null. Cached per request. */
export const currentUser = cache(async (): Promise<User | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const [user] = await db.select().from(users).where(eq(users.id, session.user.id)).limit(1);
  return user ?? null;
});

/** Current user or redirect to the login page. Use in every protected page and server action. */
export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) {
    const locale = await getLocale();
    return redirect({ href: "/login", locale });
  }
  return user;
}
