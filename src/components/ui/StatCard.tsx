import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber.tsx";
import { cn } from "@/lib/utils.ts";

export type StatCardTone = "teal" | "sky" | "rose" | "emerald" | "amber" | "neutral";

const TONE_STYLES: Record<
  StatCardTone,
  {
    badge: string;
    value: string;
    sublabel: string;
    bar: string;
    hoverBorder: string;
    dot: string;
  }
> = {
  teal: {
    badge: "bg-teal-50 border-teal-200 text-teal-800",
    value: "text-ink",
    sublabel: "text-ink-muted",
    bar: "bg-teal-600",
    hoverBorder: "hover:border-teal-300",
    dot: "bg-teal-500",
  },
  sky: {
    badge: "bg-sky-50 border-sky-200 text-sky-800",
    value: "text-ink",
    sublabel: "text-amber-800",
    bar: "bg-sky-600",
    hoverBorder: "hover:border-sky-300",
    dot: "bg-sky-500",
  },
  rose: {
    badge: "bg-rose-50 border-rose-200 text-rose-800",
    value: "text-rose-700",
    sublabel: "text-ink-muted",
    bar: "bg-rose-600",
    hoverBorder: "hover:border-rose-300",
    dot: "bg-rose-500",
  },
  emerald: {
    badge: "bg-emerald-50 border-emerald-200 text-emerald-800",
    value: "text-emerald-700",
    sublabel: "text-ink-muted",
    bar: "bg-emerald-600",
    hoverBorder: "hover:border-emerald-300",
    dot: "bg-emerald-500",
  },
  amber: {
    badge: "bg-amber-50 border-amber-200 text-amber-800",
    value: "text-ink",
    sublabel: "text-amber-800",
    bar: "bg-amber-500",
    hoverBorder: "hover:border-amber-300",
    dot: "bg-amber-500",
  },
  neutral: {
    badge: "bg-chrome border-line text-ink-muted",
    value: "text-ink-muted",
    sublabel: "text-ink-muted",
    bar: "bg-ink-faint",
    hoverBorder: "hover:border-line-strong",
    dot: "bg-ink-faint",
  },
};

/**
 * Clean high-contrast KPI Stat Card with subtle hover lift and optional count-up number.
 */
export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "teal",
  progress,
  pulse = false,
  onClick,
  active = false,
  index,
  className,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: LucideIcon;
  tone?: StatCardTone;
  progress?: number;
  pulse?: boolean;
  onClick?: () => void;
  active?: boolean;
  index?: number;
  className?: string;
}) {
  const styles = TONE_STYLES[tone];
  const clampedProgress =
    typeof progress === "number" ? Math.max(0, Math.min(100, Math.round(progress))) : undefined;

  const staggerStyle: CSSProperties | undefined =
    typeof index === "number" ? ({ "--stagger-idx": index } as CSSProperties) : undefined;

  const baseClassName = cn(
    "group relative w-full overflow-hidden rounded-(--radius-lg) border border-line bg-surface p-4 text-left shadow-2xs card-hover-lift animate-stagger-up",
    styles.hoverBorder,
    active && "border-accent ring-2 ring-focus-ring/25",
    onClick && "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring active:scale-[0.99]",
    className,
  );

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-ink-muted">{label}</span>
        <span className={cn("relative rounded-md border p-1.5", styles.badge)}>
          {pulse && (
            <span
              aria-hidden="true"
              className={cn("live-dot-pulse absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full", styles.dot)}
            />
          )}
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-2.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <span className={cn("block font-mono text-[28px] font-bold leading-none tabular-nums", styles.value)}>
            {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
          </span>
          {sublabel && <p className={cn("mt-1.5 truncate text-[11.5px] font-medium", styles.sublabel)}>{sublabel}</p>}
        </div>
      </div>

      {clampedProgress !== undefined && (
        <div className="mt-3 h-[3px] w-full overflow-hidden rounded-full bg-chrome" aria-hidden="true">
          <div
            className={cn("h-full rounded-full transition-all duration-300", styles.bar)}
            style={{ width: `${clampedProgress}%` }}
          />
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active || undefined}
        style={staggerStyle}
        className={baseClassName}
      >
        {content}
      </button>
    );
  }

  return (
    <div style={staggerStyle} className={baseClassName}>
      {content}
    </div>
  );
}
