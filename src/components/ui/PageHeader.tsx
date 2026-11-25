import type { ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

// Presentational only: a short turquoise rule, the page title in navy, an
// optional description and a slot for actions. No data or behaviour here.
export function PageHeader({
  title,
  description,
  actions,
  leading,
  className,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  leading?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <span aria-hidden="true" className="mb-2 block h-0.5 w-8 rounded-full bg-focus-ring" />
        <h1 className="flex items-center gap-2.5 font-display text-[38px] font-normal leading-none tracking-[0.01em] text-ink">
          {leading}
          {title}
        </h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
