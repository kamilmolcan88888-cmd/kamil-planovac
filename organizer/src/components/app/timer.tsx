"use client";

import { Minus, Play, Plus, Square } from "lucide-react";
import { useTranslations } from "next-intl";
import { useActionState, useEffect, useState, useTransition } from "react";
import { FormError } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { discardTimerAction, startTimerAction, stopTimerAction } from "@/server/actions/entries";
import { initialState } from "@/server/actions/types";

type Props = {
  companies: { id: string; name: string }[];
  sites: { id: string; name: string; companyId: string }[];
  running: { startAt: string; startTime: string; companyName: string; siteName: string | null; note: string } | null;
  defaultCompanyId?: string;
  defaultSiteId?: string;
};

function formatElapsed(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function Elapsed({ startAt }: { startAt: string }) {
  const start = new Date(startAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <p className="text-center font-mono text-6xl font-bold tabular-nums" aria-live="off" suppressHydrationWarning>
      {formatElapsed(now - start)}
    </p>
  );
}

function RunningTimer({ running }: { running: NonNullable<Props["running"]> }) {
  const t = useTranslations("timer");
  const [state, action] = useActionState(stopTimerAction, initialState);
  const [breakMinutes, setBreak] = useState(0);
  const [discarding, startDiscard] = useTransition();

  return (
    <Card className="border-success/50">
      <CardContent className="flex flex-col gap-4 pt-4">
        <div className="text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-success">{t("running")}</p>
          <p className="font-medium">
            {running.companyName}
            {running.siteName ? ` · ${running.siteName}` : ""}
          </p>
          <p className="text-sm text-muted-foreground">{t("since", { time: running.startTime })}</p>
        </div>
        <Elapsed startAt={running.startAt} />

        <form action={action} className="flex flex-col gap-4">
          <FormError error={state.formError} />
          <input type="hidden" name="breakMinutes" value={breakMinutes} />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium" id="break-label">
              {t("break")}
            </span>
            <div className="flex items-center gap-2" role="group" aria-labelledby="break-label">
              <Button type="button" variant="outline" size="icon" aria-label={t("breakLess")} onClick={() => setBreak((b) => Math.max(0, b - 15))}>
                <Minus />
              </Button>
              <output className="flex-1 text-center text-xl font-semibold tabular-nums" aria-live="polite">
                {t("minutes", { count: breakMinutes })}
              </output>
              <Button type="button" variant="outline" size="icon" aria-label={t("breakMore")} onClick={() => setBreak((b) => Math.min(720, b + 15))}>
                <Plus />
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="timer-note">{t("note")}</Label>
            <Input id="timer-note" name="note" defaultValue={running.note} maxLength={500} />
          </div>
          <SubmitButton variant="destructive" size="xl" className="w-full">
            <Square className="size-8!" aria-hidden />
            {t("stop")}
          </SubmitButton>
        </form>
        <Button
          type="button"
          variant="ghost"
          className="text-muted-foreground"
          disabled={discarding}
          onClick={() => {
            if (confirm(t("discardConfirm"))) startDiscard(() => discardTimerAction());
          }}
        >
          {t("discard")}
        </Button>
      </CardContent>
    </Card>
  );
}

function StartTimer({ companies, sites, defaultCompanyId, defaultSiteId }: Omit<Props, "running">) {
  const t = useTranslations("timer");
  const [state, action] = useActionState(startTimerAction, initialState);
  const [companyId, setCompanyId] = useState(defaultCompanyId ?? companies[0]?.id ?? "");
  const companySites = sites.filter((s) => s.companyId === companyId);
  const initialSite = companySites.some((s) => s.id === defaultSiteId) ? defaultSiteId : "";

  return (
    <Card>
      <CardContent className="pt-4">
        <form action={action} className="flex flex-col gap-4">
          <FormError error={state.formError} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="timer-company">{t("company")}</Label>
            <Select id="timer-company" name="companyId" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="timer-site">{t("site")}</Label>
            {/* key resets the default when the company changes */}
            <Select id="timer-site" name="siteId" key={companyId} defaultValue={initialSite}>
              <option value="">{t("noSite")}</option>
              {companySites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>
          <SubmitButton variant="success" size="xl" className="w-full">
            <Play className="size-8!" aria-hidden />
            {t("start")}
          </SubmitButton>
        </form>
      </CardContent>
    </Card>
  );
}

export function Timer(props: Props) {
  return props.running ? <RunningTimer running={props.running} /> : <StartTimer {...props} />;
}
