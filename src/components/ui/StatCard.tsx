import type { MouseEvent } from "react";
import { motion, useMotionTemplate, useMotionValue } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber.tsx";
import { MiniSparkline } from "@/components/ui/MiniSparkline.tsx";
import { cn } from "@/lib/utils.ts";

export type StatCardTone = "teal" | "sky" | "rose" | "emerald" | "amber" | "neutral";

const TONE_STYLES: Record<
  StatCardTone,
  {
    icon: string;
    value: string;
    sublabel: string;
    bar: string;
    dot: string;
    stroke: string;
    spotlight: string;
  }
> = {
  teal: {
    icon: "text-teal-700",
    value: "text-ink",
    sublabel: "text-ink-muted",
    bar: "bg-teal-600",
    dot: "bg-teal-500",
    stroke: "#0d9488",
    spotlight: "rgba(13, 148, 136, 0.08)",
  },
  sky: {
    icon: "text-sky-700",
    value: "text-ink",
    sublabel: "text-amber-800",
    bar: "bg-sky-600",
    dot: "bg-sky-500",
    stroke: "#0284c7",
    spotlight: "rgba(2, 132, 199, 0.07)",
  },
  rose: {
    icon: "text-rose-600",
    value: "text-rose-700",
    sublabel: "text-ink-muted",
    bar: "bg-rose-600",
    dot: "bg-rose-500",
    stroke: "#e11d48",
    spotlight: "rgba(225, 29, 72, 0.07)",
  },
  emerald: {
    icon: "text-emerald-700",
    value: "text-emerald-700",
    sublabel: "text-ink-muted",
    bar: "bg-emerald-600",
    dot: "bg-emerald-500",
    stroke: "#059669",
    spotlight: "rgba(5, 150, 105, 0.07)",
  },
  amber: {
    icon: "text-amber-600",
    value: "text-ink",
    sublabel: "text-amber-800",
    bar: "bg-amber-500",
    dot: "bg-amber-500",
    stroke: "#d97706",
    spotlight: "rgba(217, 119, 6, 0.07)",
  },
  neutral: {
    icon: "text-ink-faint",
    value: "text-ink-muted",
    sublabel: "text-ink-muted",
    bar: "bg-ink-faint",
    dot: "bg-ink-faint",
    stroke: "#64748b",
    spotlight: "rgba(100, 116, 139, 0.06)",
  },
};

/**
 * Clean high-contrast KPI Stat Card with 21st.dev cursor spotlight and optional sparkline.
 */
export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = "teal",
  progress,
  sparkline,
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
  sparkline?: number[];
  pulse?: boolean;
  onClick?: () => void;
  active?: boolean;
  index?: number;
  className?: string;
}) {
  const styles = TONE_STYLES[tone];
  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);
  const spotlightBg = useMotionTemplate`radial-gradient(200px circle at ${mouseX}px ${mouseY}px, ${styles.spotlight}, transparent 75%)`;

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const clampedProgress =
    typeof progress === "number" && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, Math.round(progress)))
      : undefined;

  const hasTopAccent = active || tone === "rose";

  const baseClassName = cn(
    "group relative w-full overflow-hidden rounded-[10px] border border-line bg-surface p-4.5 text-left shadow-[0_1px_2px_rgba(11,31,58,0.04)] transition-[border-color,box-shadow,background-color] duration-150",
    hasTopAccent &&
      "before:absolute before:inset-x-0 before:top-0 before:z-20 before:h-[2px] before:content-['']",
    active
      ? "border-accent ring-2 ring-focus-ring/20 before:bg-accent"
      : tone === "rose"
        ? "before:bg-rose-500"
        : undefined,
    onClick &&
      "cursor-pointer hover:border-line-strong hover:shadow-[0_4px_12px_-4px_rgba(11,31,58,0.08)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
    className,
  );

  const motionProps = {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    transition: {
      duration: 0.2,
      ease: [0.16, 1, 0.3, 1] as const,
      delay: (index ?? 0) * 0.035,
    },
  };

  const content = (
    <>
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: spotlightBg }}
      />
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink-muted">
            {pulse && <span aria-hidden="true" className={cn("h-1.5 w-1.5 shrink-0 rounded-full", styles.dot)} />}
            <span>{label}</span>
          </span>
          <Icon className={cn("h-4 w-4 shrink-0", styles.icon)} aria-hidden="true" />
        </div>

        <div className="mt-2.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <span
              className={cn(
                "block font-display text-[28px] font-bold leading-none tracking-[-0.03em] tabular-nums",
                styles.value,
              )}
            >
              {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
            </span>
            {sublabel && <p className={cn("mt-2 truncate text-[11.5px] font-medium", styles.sublabel)}>{sublabel}</p>}
          </div>
          {sparkline && sparkline.length >= 2 && (
            <MiniSparkline data={sparkline} strokeColor={styles.stroke} className="mb-0.5" />
          )}
        </div>

        {clampedProgress !== undefined && (
          <div className="mt-3 h-[3px] w-full overflow-hidden rounded-full bg-chrome" aria-hidden="true">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${clampedProgress}%` }}
              transition={{ type: "spring", stiffness: 220, damping: 28, delay: 0.15 }}
              className={cn("h-full rounded-full", styles.bar)}
            />
          </div>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        onMouseMove={handleMouseMove}
        aria-pressed={active || undefined}
        className={baseClassName}
        {...motionProps}
      >
        {content}
      </motion.button>
    );
  }

  return (
    <motion.div onMouseMove={handleMouseMove} className={baseClassName} {...motionProps}>
      {content}
    </motion.div>
  );
}
