import { ChevronRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { formatMinutes } from "@/lib/domain/hours";
import { toLocalDate, toLocalTime } from "@/lib/domain/time";
import type { EntryRow } from "@/server/services/entries";

/** Compact list of entries (one day or several). */
export async function EntryList({ entries, timeZone, emptyText }: { entries: EntryRow[]; timeZone: string; emptyText: string }) {
  const t = await getTranslations("entries");
  if (entries.length === 0) {
    return <p className="rounded-xl border border-dashed border-border p-4 text-center text-muted-foreground">{emptyText}</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {entries.map((e) => {
        const start = toLocalTime(e.startAt, timeZone);
        const end = e.endAt ? toLocalTime(e.endAt, timeZone) : null;
        const nextDay = e.endAt && toLocalDate(e.endAt, timeZone) !== e.date;
        const content = (
          <>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold tabular-nums">
                {start} – {end ?? t("runningShort")}
                {nextDay ? <sup className="ml-0.5 text-xs text-muted-foreground">+1</sup> : null}
              </span>
              <span className="truncate text-sm text-muted-foreground">
                {e.companyName}
                {e.siteName ? ` · ${e.siteName}` : ""}
                {e.breakMinutes > 0 ? ` · ${t("breakShort", { minutes: e.breakMinutes })}` : ""}
              </span>
              {e.note ? <span className="truncate text-sm">{e.note}</span> : null}
            </div>
            <span className="font-mono font-semibold tabular-nums">{formatMinutes(e.minutes)}</span>
          </>
        );
        return (
          <li key={e.id}>
            {e.endAt ? (
              <Link href={`/app/entries/${e.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-muted" aria-label={t("editEntry", { start, end: end ?? "" })}>
                {content}
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
            ) : (
              <div className="flex min-h-16 items-center gap-3 bg-success/10 px-4 py-2">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
