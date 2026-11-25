import { Anchor } from "lucide-react";
import { cn } from "@/lib/utils.ts";

interface BrandLogoProps {
  className?: string;
  showText?: boolean;
  theme?: "dark" | "light";
  size?: "sm" | "md" | "lg";
}

export function BrandLogo({
  className,
  showText = true,
  theme = "light",
  size = "md",
}: BrandLogoProps) {
  const iconSizes = {
    sm: "h-4 w-4",
    md: "h-5 w-5",
    lg: "h-6 w-6",
  };

  const badgeSizes = {
    sm: "h-7 w-7",
    md: "h-9 w-9",
    lg: "h-11 w-11",
  };

  const textSizes = {
    sm: "text-[16px]",
    md: "text-[20px]",
    lg: "text-[24px]",
  };

  const isDark = theme === "dark";

  return (
    <div className={cn("flex items-center gap-2.5 select-none", className)}>
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full transition-transform",
          badgeSizes[size],
          isDark
            ? "border border-focus-ring/30 bg-focus-ring/15 text-focus-ring shadow-sm"
            : "border border-accent/25 bg-accent-tint text-accent shadow-xs",
        )}
      >
        <Anchor className={iconSizes[size]} strokeWidth={2.25} />
      </span>
      {showText && (
        <div className="flex flex-col">
          <span
            className={cn(
              "font-display leading-none tracking-[0.03em] font-medium",
              textSizes[size],
              isDark ? "text-white" : "text-ink",
            )}
          >
            Ship Repair
          </span>
          <span
            className={cn(
              "font-label text-[9px] uppercase tracking-[0.14em] font-semibold mt-0.5",
              isDark ? "text-focus-ring/80" : "text-accent/80",
            )}
          >
            Operations System
          </span>
        </div>
      )}
    </div>
  );
}
