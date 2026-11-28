import { Clock } from "lucide-react";
import { Link } from "@/i18n/navigation";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex min-h-12 items-center gap-2 text-lg font-bold">
      <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Clock className="size-5" aria-hidden />
      </span>
      <span>
        Organizer <span className="text-primary">PRO</span>
      </span>
    </Link>
  );
}
