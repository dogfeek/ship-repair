import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

/**
 * Subtle top-of-viewport route transition progress bar.
 */
export function RouteProgressBar() {
  const location = useLocation();
  const [runKey, setRunKey] = useState(0);
  const [active, setActive] = useState(false);

  useEffect(() => {
    setRunKey((k) => k + 1);
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), 420);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.search]);

  if (!active) return null;

  return (
    <div
      key={runKey}
      aria-hidden="true"
      className="animate-route-bar pointer-events-none fixed left-0 right-0 top-0 z-[60] h-[2px] origin-left bg-accent print:hidden"
    />
  );
}
