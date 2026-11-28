"use client";

import { Archive, ArchiveRestore } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useMemo, useState, useTransition } from "react";
import { FormError, FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { CURRENCIES } from "@/lib/domain/money";
import { archiveCompanyAction, saveCompanyAction } from "@/server/actions/companies";
import { initialState } from "@/server/actions/types";

export type CompanyFormValues = {
  id?: string;
  name: string;
  address: string;
  country: string;
  regNo: string;
  vatId: string;
  hourlyRate: string;
  currency: string;
  overtimeAfterHours: string;
  overtimeSurchargePct: string;
  saturdaySurchargePct: string;
  sundaySurchargePct: string;
  logo: string | null;
};

// Countries most relevant for the target group first; names come from Intl (no translation keys needed).
const COUNTRIES = ["DE", "AT", "CH", "SK", "CZ", "PL", "HU", "NL", "BE", "LU", "FR", "IT", "ES", "DK", "SE", "NO", "GB", "IE"];

const EMPTY: CompanyFormValues = {
  name: "",
  address: "",
  country: "DE",
  regNo: "",
  vatId: "",
  hourlyRate: "",
  currency: "EUR",
  overtimeAfterHours: "",
  overtimeSurchargePct: "0",
  saturdaySurchargePct: "0",
  sundaySurchargePct: "0",
  logo: null,
};

export function CompanyForm({ company = EMPTY }: { company?: CompanyFormValues }) {
  const t = useTranslations("companyForm");
  const locale = useLocale();
  const [state, action] = useActionState(saveCompanyAction, initialState);
  const [preview, setPreview] = useState<string | null>(company.logo);
  const [removeLogo, setRemoveLogo] = useState(false);
  const countryNames = useMemo(() => new Intl.DisplayNames([locale], { type: "region" }), [locale]);
  const v = { ...company, ...state.values } as Record<string, string>;
  const e = state.errors ?? {};
  const country = COUNTRIES.includes(v.country) ? v.country : COUNTRIES[0];

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormError error={state.formError} />
      {company.id ? <input type="hidden" name="id" value={company.id} /> : null}

      <FormField id="c-name" label={t("name")} error={e.name}>
        <Input id="c-name" name="name" defaultValue={v.name} required maxLength={120} aria-invalid={!!e.name} />
      </FormField>
      <FormField id="c-address" label={t("address")} error={e.address}>
        <Textarea id="c-address" name="address" defaultValue={v.address} maxLength={500} rows={3} />
      </FormField>
      <FormField id="c-country" label={t("country")} error={e.country}>
        <Select id="c-country" name="country" defaultValue={country}>
          {COUNTRIES.map((c) => (
            <option key={c} value={c}>
              {countryNames.of(c)}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="c-regno" label={t("regNo")} error={e.regNo}>
          <Input id="c-regno" name="regNo" defaultValue={v.regNo} maxLength={40} />
        </FormField>
        <FormField id="c-vat" label={t("vatId")} error={e.vatId}>
          <Input id="c-vat" name="vatId" defaultValue={v.vatId} maxLength={40} />
        </FormField>
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-4">
        <FormField id="c-rate" label={t("hourlyRate")} error={e.hourlyRate}>
          <Input id="c-rate" name="hourlyRate" inputMode="decimal" defaultValue={v.hourlyRate} placeholder="0,00" required aria-invalid={!!e.hourlyRate} />
        </FormField>
        <FormField id="c-currency" label={t("currency")} error={e.currency}>
          <Select id="c-currency" name="currency" defaultValue={v.currency}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-border p-4">
        <legend className="px-1 font-semibold">{t("surchargesTitle")}</legend>
        <p className="text-sm text-muted-foreground">{t("surchargesHint")}</p>
        <FormField id="c-ot-after" label={t("overtimeAfterHours")} error={e.overtimeAfterHours} hint={t("overtimeAfterHint")}>
          <Input id="c-ot-after" name="overtimeAfterHours" inputMode="decimal" defaultValue={v.overtimeAfterHours} placeholder="8" />
        </FormField>
        <div className="grid grid-cols-3 gap-3">
          <FormField id="c-ot-pct" label={t("overtimePct")} error={e.overtimeSurchargePct}>
            <Input id="c-ot-pct" name="overtimeSurchargePct" type="number" inputMode="numeric" min={0} max={300} defaultValue={v.overtimeSurchargePct} />
          </FormField>
          <FormField id="c-sat-pct" label={t("saturdayPct")} error={e.saturdaySurchargePct}>
            <Input id="c-sat-pct" name="saturdaySurchargePct" type="number" inputMode="numeric" min={0} max={300} defaultValue={v.saturdaySurchargePct} />
          </FormField>
          <FormField id="c-sun-pct" label={t("sundayPct")} error={e.sundaySurchargePct}>
            <Input id="c-sun-pct" name="sundaySurchargePct" type="number" inputMode="numeric" min={0} max={300} defaultValue={v.sundaySurchargePct} />
          </FormField>
        </div>
      </fieldset>

      <FormField id="c-logo" label={t("logo")} error={e.logo} hint={t("logoHint")}>
        <div className="flex items-center gap-3">
          {preview && !removeLogo ? (
            // eslint-disable-next-line @next/next/no-img-element -- local preview of a data URL
            <img src={preview} alt={t("logoPreview")} className="size-14 rounded border border-border object-contain" />
          ) : null}
          <Input
            id="c-logo"
            name="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(ev) => {
              const file = ev.target.files?.[0];
              setRemoveLogo(false);
              setPreview(file ? URL.createObjectURL(file) : company.logo);
            }}
          />
        </div>
        {company.logo ? (
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" name="removeLogo" className="size-5" checked={removeLogo} onChange={(ev) => setRemoveLogo(ev.target.checked)} />
            {t("removeLogo")}
          </label>
        ) : null}
      </FormField>

      <SubmitButton size="lg">{t("save")}</SubmitButton>
    </form>
  );
}

export function ArchiveCompanyButton({ id, archived }: { id: string; archived: boolean }) {
  const t = useTranslations("companyForm");
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="ghost"
      disabled={pending}
      className="text-muted-foreground"
      onClick={() => {
        if (archived || confirm(t("archiveConfirm"))) start(() => archiveCompanyAction(id, !archived));
      }}
    >
      {archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
      {archived ? t("unarchive") : t("archive")}
    </Button>
  );
}
