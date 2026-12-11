import type { ButtonHTMLAttributes, HTMLAttributes, MouseEvent, ReactNode } from "react";
import { useMotionTemplate, useMotionValue, motion } from "motion/react";
import { cn } from "@/lib/utils.ts";

interface SpotlightBaseProps {
  children: ReactNode;
  className?: string;
  spotlightColor?: string;
  radius?: number;
}

type SpotlightDivProps = SpotlightBaseProps &
  HTMLAttributes<HTMLDivElement> & {
    as?: "div";
  };

type SpotlightButtonProps = SpotlightBaseProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    as: "button";
  };

export type SpotlightCardProps = SpotlightDivProps | SpotlightButtonProps;

/**
 * 21st.dev-inspired Spotlight Card:
 * Tracks pointer coordinates with motion values (zero React re-renders on hover)
 * and reveals a subtle radial teal sheen along the card surface.
 */
export function SpotlightCard(props: SpotlightCardProps) {
  const {
    children,
    className,
    spotlightColor = "rgba(13, 148, 136, 0.08)",
    radius = 240,
    as = "div",
    ...rest
  } = props;

  const mouseX = useMotionValue(-radius);
  const mouseY = useMotionValue(-radius);

  const background = useMotionTemplate`radial-gradient(${radius}px circle at ${mouseX}px ${mouseY}px, ${spotlightColor}, transparent 75%)`;

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
    if (as === "button") {
      (rest as ButtonHTMLAttributes<HTMLButtonElement>).onMouseMove?.(
        e as MouseEvent<HTMLButtonElement>,
      );
    } else {
      (rest as HTMLAttributes<HTMLDivElement>).onMouseMove?.(e as MouseEvent<HTMLDivElement>);
    }
  };

  const overlay = (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute -inset-px rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      style={{ background }}
    />
  );

  if (as === "button") {
    const { type = "button", ...btnRest } = rest as ButtonHTMLAttributes<HTMLButtonElement>;
    return (
      <button
        type={type}
        {...btnRest}
        onMouseMove={handleMouseMove}
        className={cn("group relative overflow-hidden", className)}
      >
        {overlay}
        <div className="relative z-10">{children}</div>
      </button>
    );
  }

  return (
    <div
      {...(rest as HTMLAttributes<HTMLDivElement>)}
      onMouseMove={handleMouseMove}
      className={cn("group relative overflow-hidden", className)}
    >
      {overlay}
      <div className="relative z-10">{children}</div>
    </div>
  );
}
