"use server";

import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { companySchema, fieldErrors, LOGO_MAX_BYTES, LOGO_TYPES, siteSchema } from "@/lib/validation";
import {
  createCompany,
  createSite,
  getSite,
  setCompanyArchived,
  setSiteArchived,
  updateCompany,
  updateSite,
} from "@/server/services/companies";
import { requireUser } from "@/server/session";
import { failed, formObject, type ActionState } from "./types";

/** undefined = keep current logo, null = remove, string = new data URL, "invalid" on error. */
async function readLogo(fd: FormData): Promise<string | null | undefined | "invalid"> {
  if (fd.get("removeLogo") === "on") return null;
  const file = fd.get("logo");
  if (!(file instanceof File) || file.size === 0) return undefined;
  if (file.size > LOGO_MAX_BYTES || !(LOGO_TYPES as readonly string[]).includes(file.type)) return "invalid";
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  return `data:${file.type};base64,${base64}`;
}

export async function saveCompanyAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = companySchema.safeParse(formObject(fd));
  const logo = await readLogo(fd);
  const errors = parsed.success ? {} : fieldErrors(parsed.error);
  if (logo === "invalid") errors.logo = "invalidLogo";
  if (!parsed.success || logo === "invalid") return failed(fd, { errors });

  const id = String(fd.get("id") ?? "");
  const saved = id ? await updateCompany(user.id, id, parsed.data, logo) : await createCompany(user.id, parsed.data, logo);
  if (!saved) return failed(fd, { formError: "notFound" });

  const locale = await getLocale();
  redirect({ href: `/app/companies/${saved.id}`, locale });
  return { ok: true };
}

export async function archiveCompanyAction(id: string, archived: boolean) {
  const user = await requireUser();
  await setCompanyArchived(user.id, id, archived);
  refresh();
}

export async function saveSiteAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = siteSchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });

  const id = String(fd.get("id") ?? "");
  if (id) {
    const site = await getSite(user.id, id);
    if (!site) return failed(fd, { formError: "notFound" });
    await updateSite(user.id, id, parsed.data);
  } else if (!(await createSite(user.id, parsed.data))) {
    return failed(fd, { formError: "notFound" });
  }
  refresh();
  return { ok: true };
}

export async function archiveSiteAction(id: string, archived: boolean) {
  const user = await requireUser();
  await setSiteArchived(user.id, id, archived);
  refresh();
}
