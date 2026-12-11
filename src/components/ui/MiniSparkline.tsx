import { useId } from "react";
import { cn } from "@/lib/utils.ts";

/**
 * 21st.dev-inspired minimal inline SVG sparkline for KPI stat cards.
 * Returns null if fewer than 2 points or all values are 0 (no fake data).
 */
export function MiniSparkline({
  data,
  strokeColor,
  className,
}: {
  data: number[];
  strokeColor: string;
  className?: string;
}) {
  const gradId = useId();
  if (!Array.isArray(data) || data.length < 2) return null;

  const clean = data.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));
  const max = Math.max(...clean);
  if (max <= 0) return null;

  const width = 64;
  const height = 24;
  const padY = 3;
  const innerH = height - padY * 2;
  const stepX = width / (clean.length - 1);

  const coords = clean.map((v, i) => {
    const x = Number((i * stepX).toFixed(2));
    const y = Number((height - padY - (v / max) * innerH).toFixed(2));
    return { x, y };
  });

  const polylinePoints = coords.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPath = `M 0,${height} L ${coords.map((p) => `${p.x},${p.y}`).join(" L ")} L ${width},${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
      className={cn("shrink-0 overflow-visible", className)}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.22" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
      />
    </svg>
  );
}
