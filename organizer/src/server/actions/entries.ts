"use server";

import { refresh } from "next/cache";
import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { toLocalDate } from "@/lib/domain/time";
import { entrySchema, fieldErrors, startTimerSchema, stopTimerSchema } from "@/lib/validation";
import { createEntry, deleteEntry, discardRunning, getEntry, startTimer, stopTimer, updateEntry } from "@/server/services/entries";
import { requireUser } from "@/server/session";
import { failed, formObject, type ActionState } from "./types";

export async function startTimerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = startTimerSchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });
  const error = await startTimer(user.id, parsed.data.companyId, parsed.data.siteId);
  if (error) return failed(fd, { formError: error });
  refresh();
  return { ok: true };
}

export async function stopTimerAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = stopTimerSchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });
  const error = await stopTimer(user.id, parsed.data.breakMinutes, parsed.data.note);
  if (error) return failed(fd, { formError: error });
  refresh();
  return { ok: true };
}

export async function discardTimerAction() {
  const user = await requireUser();
  await discardRunning(user.id);
  refresh();
}

export async function saveEntryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = entrySchema.safeParse(formObject(fd));
  if (!parsed.success) return failed(fd, { errors: fieldErrors(parsed.error) });

  const id = String(fd.get("id") ?? "");
  const error = id
    ? await updateEntry(user.id, user.timeZone, id, parsed.data)
    : await createEntry(user.id, user.timeZone, parsed.data);
  if (error) return failed(fd, error === "notFound" ? { formError: error } : { errors: { end: error } });

  // Back to the day view of the saved entry.
  const date = parsed.data.start.slice(0, 10);
  const locale = await getLocale();
  redirect({ href: { pathname: "/app/entries", query: { view: "day", from: date } }, locale });
  return { ok: true };
}

export async function deleteEntryAction(id: string) {
  const user = await requireUser();
  const entry = await getEntry(user.id, id);
  if (!entry) return;
  await deleteEntry(user.id, id);
  const locale = await getLocale();
  redirect({
    href: { pathname: "/app/entries", query: { view: "day", from: toLocalDate(entry.startAt, user.timeZone) } },
    locale,
  });
}
