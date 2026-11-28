"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { FormError, FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Input, Select } from "@/components/ui/input";
import { locales } from "@/i18n/routing";
import { saveSettingsAction } from "@/server/actions/settings";
import { initialState } from "@/server/actions/types";

// Zones relevant for SK/CZ/PL workers abroad. Entries are assigned to days in this zone.
const TIME_ZONES = [
  "Europe/Berlin",
  "Europe/Vienna",
  "Europe/Zurich",
  "Europe/Amsterdam",
  "Europe/Brussels",
  "Europe/Paris",
  "Europe/Bratislava",
  "Europe/Prague",
  "Europe/Warsaw",
  "Europe/Budapest",
  "Europe/Copenhagen",
  "Europe/Stockholm",
  "Europe/Oslo",
  "Europe/London",
  "Europe/Dublin",
  "Europe/Madrid",
];

export function SettingsForm({ user }: { user: { name: string; locale: string; timeZone: string } }) {
  const t = useTranslations("settings");
  const tl = useTranslations("language");
  const [state, action] = useActionState(saveSettingsAction, initialState);
  const v = { ...user, ...state.values };
  const zones = TIME_ZONES.includes(user.timeZone) ? TIME_ZONES : [user.timeZone, ...TIME_ZONES];

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormError error={state.formError} />
      <FormField id="s-name" label={t("name")} error={state.errors?.name}>
        <Input id="s-name" name="name" defaultValue={v.name} required maxLength={100} autoComplete="name" />
      </FormField>
      <FormField id="s-locale" label={t("language")} error={state.errors?.locale}>
        <Select id="s-locale" name="locale" defaultValue={v.locale}>
          {locales.map((l) => (
            <option key={l} value={l}>
              {tl(l)}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField id="s-tz" label={t("timeZone")} error={state.errors?.timeZone} hint={t("timeZoneHint")}>
        <Select id="s-tz" name="timeZone" defaultValue={v.timeZone}>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace("Europe/", "").replace("_", " ")}
            </option>
          ))}
        </Select>
      </FormField>
      <SubmitButton size="lg">{t("save")}</SubmitButton>
    </form>
  );
}
