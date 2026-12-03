import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils.ts";

const LETTERS = ["c", "i", "r", "r", "u", "s"] as const;

/**
 * Framer Motion-powered "cirrus GROUP" intro splash screen on initial load/refresh,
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
        e.preventDefault();
        skipEarly();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [skipEarly]);

  return (
    <motion.div
      role="status"
      aria-label="Cirrus Group"
      onClick={skipEarly}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.85, ease: "easeOut" }}
      className={cn(
        "fixed inset-0 z-50 flex cursor-pointer select-none items-center justify-center bg-white",
        exiting && "pointer-events-none",
      )}
    >
      <motion.div
        animate={{ scale: exiting ? 1.03 : 1 }}
        transition={{ duration: 0.85, ease: "easeOut" }}
        className="flex flex-col items-center"
      >
        <div className="flex items-center gap-1.5 sm:gap-2">
          {LETTERS.map((char, idx) => (
            <motion.div
              key={`${char}-${idx}`}
              initial={{ opacity: 0, y: 20, scale: 0.86 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                type: "spring",
                stiffness: 360,
                damping: 24,
                delay: idx * 0.085,
              }}
              className="flex h-14 w-12 items-center justify-center rounded-[2px] bg-[#48A5B9] shadow-[0_2px_8px_rgba(72,165,185,0.18)] sm:h-16 sm:w-14"
            >
              <span
                className="font-display text-[36px] font-bold leading-none text-white sm:text-[42px]"
                style={{ transform: "scaleX(0.84) scaleY(1.06)" }}
              >
                {char}
              </span>
            </motion.div>
          ))}
        </div>

        <motion.span
          initial={{ opacity: 0, letterSpacing: "0.9em", y: 6 }}
          animate={{ opacity: 1, letterSpacing: "0.58em", y: 0 }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1], delay: 0.62 }}
          className="mt-3.5 pl-[0.58em] font-sans text-[12px] font-medium uppercase text-[#1e293b] sm:text-[13px]"
        >
          GROUP
        </motion.span>
      </motion.div>
    </motion.div>
  );
}
