import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils.ts";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "icon";

const VARIANT: Record<Variant, string> = {
  primary:
    "bg-accent text-accent-ink hover:bg-accent-hover shadow-[0_1px_2px_0_rgba(11,31,58,0.08)] disabled:bg-ink-faint focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-2",
  secondary:
    "bg-surface text-ink border border-line-strong shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] hover:bg-[#F8FAFC] hover:border-ink-faint/70 disabled:opacity-50",
  ghost: "text-ink-muted hover:bg-chrome hover:text-ink disabled:opacity-50",
  danger: "bg-danger-tint text-danger border border-[#FECACA] hover:bg-danger hover:text-white disabled:opacity-50",
};

const SIZE: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5",
  md: "h-[38px] px-4 text-sm gap-2",
  icon: "h-8 w-8",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }>(
  ({ className, variant = "secondary", size = "md", type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-[6px] font-semibold tracking-[0.01em] transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 shrink-0",
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = "Button";
