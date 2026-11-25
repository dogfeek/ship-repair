import type { ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

// White surface card on the off-white canvas. Padding is left to the caller
// so existing table/list markup does not need to change.
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        "rounded-(--radius-lg) border border-line bg-surface shadow-[0_1px_2px_rgba(11,27,51,0.05)]",
        className,
      )}
    >
      {children}
    </section>
  );
}
