import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
}

/**
 * Accessible pill-shaped segmented control with a sliding Deep Navy liquid pill indicator
 * and roving arrow-key navigation.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [pill, setPill] = useState<{ left: number; width: number; top: number; height: number; ready: boolean }>({
    left: 0,
    width: 0,
    top: 0,
    height: 0,
    ready: false,
  });

  const measurePill = useCallback(() => {
    const activeIdx = options.findIndex((o) => o.value === value);
    const activeEl = btnRefs.current[activeIdx];
    if (!activeEl) return;
    setPill({
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      ready: true,
    });
  }, [options, value]);

  useLayoutEffect(() => {
    measurePill();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measurePill());
    ro.observe(container);
    return () => ro.disconnect();
  }, [measurePill]);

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
      ref={containerRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex flex-wrap items-center gap-1 rounded-(--radius-lg) border border-line bg-surface p-1 shadow-2xs",
        className,
      )}
    >
      {pill.ready && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 rounded-(--radius-md) bg-navbar shadow-xs transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            width: pill.width,
            height: pill.height,
            transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
          }}
        />
      )}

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
              "relative z-10 inline-flex items-center gap-1.5 rounded-(--radius-md) px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
              isActive
                ? "text-white"
                : "text-ink-muted hover:text-ink",
            )}
          >
            {Icon && (
              <Icon
                className={cn(
                  "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
                  isActive ? "scale-110 text-[#2DD4BF]" : "text-ink-faint",
                )}
                aria-hidden="true"
              />
            )}
            <span>{opt.label}</span>
            {typeof opt.count === "number" && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.2 font-mono text-[10.5px] font-semibold tabular-nums transition-colors duration-200",
                  isActive ? "bg-white/15 text-white" : "bg-chrome text-ink-muted",
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
