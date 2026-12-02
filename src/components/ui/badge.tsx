import * as React from "react";
import { cn } from "@/lib/utils.ts";

type BadgeVariant = "default" | "secondary" | "destructive" | "outline";

const VARIANT_CLASS: Record<BadgeVariant, string> = {
  default: "border-teal-200 bg-teal-50 text-teal-800",
  secondary: "border-line bg-chrome text-ink-muted",
  destructive: "border-rose-200 bg-rose-50 text-rose-800",
  outline: "border-line text-ink",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: BadgeVariant;
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors",
        VARIANT_CLASS[variant],
        className,
      )}
      {...props}
    />
  );
}
