import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils.ts";

const LETTERS = ["c", "i", "r", "r", "u", "s"] as const;

/**
 * Razor-sharp vector-style "cirrus GROUP" intro splash screen on initial load/refresh,
 * fading slowly into the login screen.
 */
export function CirrusIntroSplash({
  onRevealStart,
  onComplete,
}: {
  onRevealStart?: () => void;
  onComplete: () => void;
}) {
  const [exiting, setExiting] = useState(false);
  const doneRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  const skipEarly = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    clearTimers();
    setExiting(true);
    onRevealStart?.();
    const id = window.setTimeout(() => {
      onComplete();
    }, 300);
    timersRef.current.push(id);
  }, [onRevealStart, onComplete]);

  useEffect(() => {
    const revealTimer = window.setTimeout(() => {
      if (doneRef.current) return;
      setExiting(true);
      onRevealStart?.();
    }, 1950);

    const completeTimer = window.setTimeout(() => {
      if (doneRef.current) return;
      doneRef.current = true;
      onComplete();
    }, 2800);

    timersRef.current.push(revealTimer, completeTimer);
    return () => clearTimers();
  }, [onRevealStart, onComplete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        skipEarly();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [skipEarly]);

  return (
    <div
      role="status"
      aria-label="Cirrus Group"
      onClick={skipEarly}
      className={cn(
        "fixed inset-0 z-50 flex cursor-pointer select-none items-center justify-center bg-white transition-opacity duration-[850ms] ease-out",
        exiting ? "pointer-events-none opacity-0" : "opacity-100",
      )}
    >
      <div
        className={cn(
          "flex flex-col items-center transition-transform duration-[850ms] ease-out",
          exiting ? "scale-[1.03]" : "scale-100",
        )}
      >
        <div className="flex items-center gap-1.5 sm:gap-2">
          {LETTERS.map((char, idx) => (
            <div
              key={`${char}-${idx}`}
              style={{ "--tile-idx": idx } as CSSProperties}
              className="animate-cirrus-tile flex h-14 w-12 items-center justify-center rounded-[2px] bg-[#48A5B9] shadow-[0_2px_8px_rgba(72,165,185,0.18)] sm:h-16 sm:w-14"
            >
              <span
                className="font-display text-[36px] font-bold leading-none text-white sm:text-[42px]"
                style={{ transform: "scaleX(0.84) scaleY(1.06)" }}
              >
                {char}
              </span>
            </div>
          ))}
        </div>

        <span
          className="animate-cirrus-group mt-3.5 pl-[0.58em] font-sans text-[12px] font-medium uppercase text-[#1e293b] sm:text-[13px]"
          style={{ letterSpacing: "0.58em" }}
        >
          GROUP
        </span>
      </div>
    </div>
  );
}
