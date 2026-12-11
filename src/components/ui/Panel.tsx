import type { ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

// White surface card on the off-white canvas. Padding is left to the caller
// so existing table/list markup does not need to change.
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_1px_2px_rgba(11,31,58,0.04),0_0_0_1px_rgba(11,31,58,0.015)] transition-shadow",
        className,
      )}
    >
      {children}
    </section>
  );
}
