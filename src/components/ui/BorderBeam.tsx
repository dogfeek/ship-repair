import type { CSSProperties } from "react";
import { cn } from "@/lib/utils.ts";

/**
 * 21st.dev-inspired Border Beam:
 * Renders an architectural 1px perimeter light trace using a masked rotating conic gradient.
 * Automatically disabled when `prefers-reduced-motion: reduce` is active.
 */
export function BorderBeam({
  className,
  duration = 10,
  colorFrom = "#2dd4bf",
  colorTo = "#0d9488",
}: {
  className?: string;
  duration?: number;
  colorFrom?: string;
  colorTo?: string;
}) {
  return (
    <div
      aria-hidden="true"
      style={
        {
          "--beam-duration": `${duration}s`,
          "--beam-from": colorFrom,
          "--beam-to": colorTo,
        } as CSSProperties
      }
      className={cn(
        "pointer-events-none absolute inset-0 rounded-[inherit] p-[1px]",
        "[mask:linear-gradient(#fff_0_0)_content-box,linear-gradient(#fff_0_0)]",
        "[-webkit-mask:linear-gradient(#fff_0_0)_content-box,linear-gradient(#fff_0_0)]",
        "[mask-composite:exclude] [-webkit-mask-composite:xor]",
        className,
      )}
    >
      <div
        className="animate-border-beam absolute left-1/2 top-1/2 aspect-square w-[200%] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            "conic-gradient(from 0deg, transparent 0deg 290deg, var(--beam-to) 325deg, var(--beam-from) 348deg, transparent 360deg)",
        }}
      />
    </div>
  );
}
