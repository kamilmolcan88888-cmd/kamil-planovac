"use client";

import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { FormError, FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { googleSignInAction, loginAction, magicLinkAction, registerAction } from "@/server/actions/auth";
import { initialState } from "@/server/actions/types";
import { cn } from "@/lib/utils";

type Providers = { google: boolean; apple: boolean; email: boolean };

function GoogleButton() {
  const t = useTranslations("auth");
  return (
    <form action={googleSignInAction}>
      <SubmitButton variant="outline" className="w-full">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
          <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
          <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
          <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
        </svg>
        {t("google")}
      </SubmitButton>
    </form>
  );
}

function Divider() {
  const t = useTranslations("auth");
  return (
    <div className="flex items-center gap-3 text-sm text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      {t("or")}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

function PasswordForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(loginAction, initialState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormError error={state.formError} />
      <FormField id="login-email" label={t("email")} error={state.errors?.email}>
        <Input id="login-email" name="email" type="email" defaultValue={state.values?.email} autoComplete="email" inputMode="email" required aria-invalid={!!state.errors?.email} />
      </FormField>
      <FormField id="login-password" label={t("password")} error={state.errors?.password}>
        <Input id="login-password" name="password" type="password" autoComplete="current-password" required aria-invalid={!!state.errors?.password} />
      </FormField>
      <SubmitButton size="lg">{t("loginButton")}</SubmitButton>
    </form>
  );
}

function MagicLinkForm() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(magicLinkAction, initialState);
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormError error={state.formError} />
      <FormField id="magic-email" label={t("email")} error={state.errors?.email} hint={t("magicLinkHint")}>
        <Input id="magic-email" name="email" type="email" defaultValue={state.values?.email} autoComplete="email" inputMode="email" required aria-invalid={!!state.errors?.email} />
      </FormField>
      <SubmitButton size="lg">{t("magicLinkButton")}</SubmitButton>
    </form>
  );
}

export function LoginForms({ providers, initialError }: { providers: Providers; initialError?: string }) {
  const t = useTranslations("auth");
  const [mode, setMode] = useState<"password" | "magic">("password");
  return (
    <div className="flex flex-col gap-5">
      <FormError error={initialError} />
      {providers.google && (
        <>
          <GoogleButton />
          <Divider />
        </>
      )}
      {providers.email && (
        <div role="tablist" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(["password", "magic"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn("min-h-12 rounded-md px-2 text-sm font-semibold", mode === m ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {m === "password" ? t("tabPassword") : t("tabMagicLink")}
            </button>
          ))}
        </div>
      )}
      {mode === "password" || !providers.email ? <PasswordForm /> : <MagicLinkForm />}
    </div>
  );
}

export function RegisterForm({ google }: { google: boolean }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(registerAction, initialState);
  return (
    <div className="flex flex-col gap-5">
      {google && (
        <>
          <GoogleButton />
          <Divider />
        </>
      )}
      <form action={action} className="flex flex-col gap-4" noValidate>
        <FormError error={state.formError} />
        <FormField id="reg-name" label={t("name")} error={state.errors?.name}>
          <Input id="reg-name" name="name" autoComplete="name" defaultValue={state.values?.name} required aria-invalid={!!state.errors?.name} />
        </FormField>
        <FormField id="reg-email" label={t("email")} error={state.errors?.email}>
          <Input id="reg-email" name="email" type="email" defaultValue={state.values?.email} autoComplete="email" inputMode="email" required aria-invalid={!!state.errors?.email} />
        </FormField>
        <FormField id="reg-password" label={t("password")} error={state.errors?.password} hint={t("passwordHint")}>
          <Input id="reg-password" name="password" type="password" autoComplete="new-password" minLength={8} required aria-invalid={!!state.errors?.password} />
        </FormField>
        <SubmitButton size="lg">{t("registerButton")}</SubmitButton>
      </form>
    </div>
  );
}
