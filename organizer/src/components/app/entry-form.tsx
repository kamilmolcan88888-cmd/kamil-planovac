"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import { FormError, FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { deleteEntryAction, saveEntryAction } from "@/server/actions/entries";
import { initialState } from "@/server/actions/types";
import { cn } from "@/lib/utils";

type Props = {
  companies: { id: string; name: string }[];
  sites: { id: string; name: string; companyId: string }[];
  entry: { id?: string; companyId: string; siteId: string | null; start: string; end: string; breakMinutes: number; note: string };
};

const BREAK_PRESETS = [0, 15, 30, 45, 60];

export function EntryForm({ companies, sites, entry }: Props) {
  const t = useTranslations("entryForm");
  const [state, action] = useActionState(saveEntryAction, initialState);
  const v = state.values;
  const [companyId, setCompanyId] = useState(v?.companyId ?? entry.companyId);
  const [breakMinutes, setBreakMinutes] = useState(v?.breakMinutes ?? String(entry.breakMinutes));
  const [deleting, startDelete] = useTransition();
  const companySites = sites.filter((s) => s.companyId === companyId);
  const e = state.errors ?? {};

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4" noValidate>
        <FormError error={state.formError} />
        {entry.id ? <input type="hidden" name="id" value={entry.id} /> : null}

        <FormField id="entry-company" label={t("company")} error={e.companyId}>
          <Select id="entry-company" name="companyId" value={companyId} onChange={(ev) => setCompanyId(ev.target.value)}>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id="entry-site" label={t("site")} error={e.siteId}>
          <Select id="entry-site" name="siteId" key={companyId} defaultValue={v?.siteId ?? (companyId === entry.companyId ? (entry.siteId ?? "") : "")}>
            <option value="">{t("noSite")}</option>
            {companySites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="entry-start" label={t("start")} error={e.start}>
            <Input id="entry-start" name="start" type="datetime-local" defaultValue={v?.start ?? entry.start} required aria-invalid={!!e.start} />
          </FormField>
          <FormField id="entry-end" label={t("end")} error={e.end} hint={t("endHint")}>
            <Input id="entry-end" name="end" type="datetime-local" defaultValue={v?.end ?? entry.end} required aria-invalid={!!e.end} />
          </FormField>
        </div>

        <FormField id="entry-break" label={t("break")} error={e.breakMinutes}>
          <div className="flex flex-wrap gap-2">
            {BREAK_PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setBreakMinutes(String(m))}
                aria-pressed={breakMinutes === String(m)}
                className={cn(
                  "min-h-12 min-w-14 rounded-lg border px-3 font-semibold tabular-nums",
                  breakMinutes === String(m) ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted",
                )}
              >
                {m}
              </button>
            ))}
            <Input
              id="entry-break"
              name="breakMinutes"
              type="number"
              inputMode="numeric"
              min={0}
              max={720}
              value={breakMinutes}
              onChange={(ev) => setBreakMinutes(ev.target.value)}
              className="w-24"
              aria-label={t("breakMinutes")}
            />
          </div>
        </FormField>

        <FormField id="entry-note" label={t("note")} error={e.note}>
          <Textarea id="entry-note" name="note" defaultValue={v?.note ?? entry.note} maxLength={500} />
        </FormField>

        <SubmitButton size="lg">{t("save")}</SubmitButton>
      </form>

      {entry.id ? (
        <Button
          type="button"
          variant="ghost"
          className="text-destructive"
          disabled={deleting}
          onClick={() => {
            if (confirm(t("deleteConfirm"))) startDelete(() => deleteEntryAction(entry.id!));
          }}
        >
          <Trash2 aria-hidden />
          {t("delete")}
        </Button>
      ) : null}
    </div>
  );
}
