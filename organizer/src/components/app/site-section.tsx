"use client";

import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { FormError, FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { archiveSiteAction, saveSiteAction } from "@/server/actions/companies";
import { initialState } from "@/server/actions/types";

type SiteItem = { id: string; name: string; address: string; archived: boolean };

function SiteForm({ companyId, site, onDone }: { companyId: string; site?: SiteItem; onDone?: () => void }) {
  const t = useTranslations("sites");
  const [state, action] = useActionState(saveSiteAction, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const prefix = site?.id ?? "new";

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      onDone?.();
    }
  }, [state, onDone]);

  const v = state.ok ? undefined : state.values;
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3" noValidate>
      <FormError error={state.formError} />
      <input type="hidden" name="companyId" value={companyId} />
      {site ? <input type="hidden" name="id" value={site.id} /> : null}
      <FormField id={`${prefix}-name`} label={t("name")} error={state.errors?.name}>
        <Input id={`${prefix}-name`} name="name" defaultValue={v?.name ?? site?.name} required maxLength={120} aria-invalid={!!state.errors?.name} />
      </FormField>
      <FormField id={`${prefix}-address`} label={t("address")} error={state.errors?.address}>
        <Input id={`${prefix}-address`} name="address" defaultValue={v?.address ?? site?.address} maxLength={500} />
      </FormField>
      <div className="flex gap-2">
        <SubmitButton className="flex-1">{site ? t("save") : t("add")}</SubmitButton>
        {onDone && site ? (
          <Button type="button" variant="outline" onClick={onDone}>
            {t("cancel")}
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function SiteRow({ companyId, site }: { companyId: string; site: SiteItem }) {
  const t = useTranslations("sites");
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  if (editing) return <SiteForm companyId={companyId} site={site} onDone={() => setEditing(false)} />;
  return (
    <div className="flex min-h-14 items-center gap-2">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={site.archived ? "truncate font-medium text-muted-foreground line-through" : "truncate font-medium"}>{site.name}</span>
        {site.address ? <span className="truncate text-sm text-muted-foreground">{site.address}</span> : null}
      </div>
      <Button type="button" variant="ghost" size="icon" aria-label={t("edit", { name: site.name })} onClick={() => setEditing(true)}>
        <Pencil aria-hidden />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={pending}
        aria-label={site.archived ? t("unarchive", { name: site.name }) : t("archive", { name: site.name })}
        onClick={() => start(() => archiveSiteAction(site.id, !site.archived))}
      >
        {site.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
      </Button>
    </div>
  );
}

export function SiteSection({ companyId, sites }: { companyId: string; sites: SiteItem[] }) {
  const t = useTranslations("sites");
  const [adding, setAdding] = useState(false);
  const sorted = [...sites].sort((a, b) => Number(a.archived) - Number(b.archived));
  return (
    <div className="flex flex-col gap-3">
      {sorted.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
      <ul className="flex flex-col divide-y divide-border">
        {sorted.map((s) => (
          <li key={s.id}>
            <SiteRow companyId={companyId} site={s} />
          </li>
        ))}
      </ul>
      {adding ? (
        <SiteForm companyId={companyId} onDone={() => setAdding(false)} />
      ) : (
        <Button type="button" variant="outline" onClick={() => setAdding(true)}>
          <Plus aria-hidden />
          {t("add")}
        </Button>
      )}
    </div>
  );
}
