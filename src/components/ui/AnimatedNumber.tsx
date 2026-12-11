import { useEffect, useRef, useState } from "react";

/**
 * Smoothly counts up/down to `value` using requestAnimationFrame and ease-out quartic easing.
 * Respects `prefers-reduced-motion: reduce`.
 */
export function AnimatedNumber({
  value,
  duration = 650,
  className,
}: {
  value: number;
  duration?: number;
  className?: string;
}) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState<number>(safeValue);
  const prevRef = useRef<number>(safeValue);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (duration <= 0 || prefersReduced) {
      prevRef.current = safeValue;
      setDisplay(safeValue);
      return;
    }

    const from = Number.isFinite(prevRef.current) ? prevRef.current : 0;
    const to = safeValue;
    if (from === to) return;

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      const next = Math.round(from + (to - from) * eased);
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        prevRef.current = to;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [safeValue, duration]);

  return <span className={className}>{display.toLocaleString()}</span>;
}
