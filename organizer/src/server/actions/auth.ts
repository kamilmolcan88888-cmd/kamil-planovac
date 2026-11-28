"use server";

import { eq } from "drizzle-orm";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { signIn, signOut } from "@/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getPathname, redirect } from "@/i18n/navigation";
import { isLocale } from "@/i18n/routing";
import { fieldErrors, loginSchema, magicLinkSchema, registerSchema } from "@/lib/validation";
import { hashPassword } from "@/server/password";
import { limiters } from "@/server/rate-limit";
import { clientIp } from "@/server/request";
import { failed, formObject, type ActionState } from "./types";

async function appPath() {
  const locale = await getLocale();
  return getPathname({ href: "/app", locale });
}

function authErrorKey(error: AuthError): string {
  if (error.type === "CredentialsSignin") {
    return (error as AuthError & { code?: string }).code === "rate_limited" ? "rateLimited" : "invalidCredentials";
  }
  if (error.type === "EmailSignInError" || error.message.includes("rate_limited")) return "emailSendFailed";
  return "authFailed";
}

export async function loginAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });
  try {
    await signIn("credentials", { ...parsed.data, redirectTo: await appPath() });
  } catch (error) {
    if (error instanceof AuthError) return failed(fd, { formError: authErrorKey(error) });
    throw error; // NEXT_REDIRECT on success
  }
  return {};
}

export async function registerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = registerSchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });
  const { name, email, password } = parsed.data;

  if (!limiters.register.hit(clientIp(await headers())).allowed) return failed(fd, { formError: "rateLimited" });

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) return failed(fd, { errors: { email: "emailTaken" } });

  const locale = await getLocale();
  await db.insert(users).values({
    name,
    email,
    passwordHash: await hashPassword(password),
    locale: isLocale(locale) ? locale : "sk",
  });

  try {
    await signIn("credentials", { email, password, redirectTo: await appPath() });
  } catch (error) {
    if (error instanceof AuthError) return failed(fd, { formError: authErrorKey(error) });
    throw error;
  }
  return {};
}

export async function magicLinkAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = magicLinkSchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });
  try {
    // redirect: false – we navigate ourselves, so the address bar shows the localized page, not /api/auth/…
    await signIn("nodemailer", { email: parsed.data.email, redirectTo: await appPath(), redirect: false });
  } catch (error) {
    if (error instanceof AuthError) return failed(fd, { formError: authErrorKey(error) });
    throw error;
  }
  redirect({ href: "/login/check-email", locale: await getLocale() });
  return {};
}

export async function googleSignInAction() {
  await signIn("google", { redirectTo: await appPath() });
}

export async function signOutAction() {
  const locale = await getLocale();
  await signOut({ redirectTo: getPathname({ href: "/", locale }) });
}
