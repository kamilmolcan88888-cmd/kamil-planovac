import { createTranslator } from "next-intl";
import { createTransport } from "nodemailer";
import { isLocale, routing, type Locale } from "@/i18n/routing";
import { env } from "@/lib/env";

function localeFromCookie(cookieHeader: string | null): Locale {
  const match = cookieHeader?.match(/(?:^|;\s*)NEXT_LOCALE=([a-z]{2})/);
  return isLocale(match?.[1]) ? match[1] : routing.defaultLocale;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Sends the sign-in link in the visitor's language. Without EMAIL_SERVER (dev) it is logged instead. */
export async function sendMagicLink({ to, url, cookieHeader }: { to: string; url: string; cookieHeader: string | null }) {
  const locale = localeFromCookie(cookieHeader);
  const messages = (await import(`../../messages/${locale}.json`)).default;
  const t = createTranslator({ locale, messages, namespace: "email.magicLink" });
  const e = env();

  if (!e.EMAIL_SERVER) {
    console.info(`[mail] Magic link for ${to}: ${url}`);
    return;
  }

  const result = await createTransport(e.EMAIL_SERVER).sendMail({
    to,
    from: e.EMAIL_FROM,
    subject: t("subject"),
    text: `${t("intro")}\n\n${url}\n\n${t("ignore")}`,
    html: `<p>${escapeHtml(t("intro"))}</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;padding:14px 22px;background:#1d4ed8;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(t("button"))}</a></p>
<p style="color:#666">${escapeHtml(t("ignore"))}</p>`,
  });
  const failed = [...(result.rejected ?? []), ...(result.pending ?? [])].filter(Boolean);
  if (failed.length) throw new Error(`Email could not be sent to ${failed.join(", ")}`);
}
