import { useId, useRef } from "react";
import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
}

/**
 * Accessible pill-shaped segmented control with Framer Motion `layoutId` spring pill
 * and roving arrow-key navigation.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = "md",
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const pillId = useId();
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (options.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % options.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + options.length) % options.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = options.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const target = options[nextIdx];
      onChange(target.value);
      btnRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex flex-wrap items-center rounded-[8px] border border-line/90 bg-chrome/80 p-0.5",
        size === "sm" ? "gap-0.5" : "gap-1",
        className,
      )}
    >
      {options.map((opt, idx) => {
        const Icon = opt.icon;
        const isActive = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            className={cn(
              "relative inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              size === "sm" ? "px-2.5 py-1 text-[11.5px]" : "px-3.5 py-1.5 text-[12.5px]",
              isActive ? "text-ink" : "text-ink-muted hover:text-ink",
            )}
          >
            {isActive && (
              <motion.span
                layoutId={pillId}
                aria-hidden="true"
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-[6px] bg-surface shadow-[0_1px_2px_rgba(11,31,58,0.1),0_0_0_1px_rgba(11,31,58,0.04)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {Icon && (
                <Icon
                  className={cn("h-3.5 w-3.5 shrink-0", isActive ? "text-accent" : "text-ink-faint")}
                  aria-hidden="true"
                />
              )}
              <span>{opt.label}</span>
              {typeof opt.count === "number" && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.2 font-mono font-semibold tabular-nums transition-colors duration-150",
                    size === "sm" ? "text-[10px]" : "text-[10.5px]",
                    isActive ? "bg-accent-tint text-accent-hover" : "bg-surface/80 text-ink-muted",
                  )}
                >
                  {opt.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
