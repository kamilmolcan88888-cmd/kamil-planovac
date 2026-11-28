import { setRequestLocale } from "next-intl/server";
import { BottomNav } from "@/components/app/bottom-nav";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";
import { requireUser } from "@/server/session";

// Every page under /app requires a signed-in user (server actions check again on their own).
export default async function AppLayout({ children, params }: LayoutProps<"/[locale]/app">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser();
  return (
    <div className="flex flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 px-4 py-1">
          <Brand href="/app" />
          <div className="flex items-center gap-1">
            <BottomNav variant="top" />
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4">{children}</main>
      <BottomNav variant="bottom" />
    </div>
  );
}
