import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

/**
 * Floating Back-to-Top button that appears after scrolling down 360px.
 */
export function BackToTop() {
  const { lang } = useLanguage();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 360);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTop = () => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label={lang === "th" ? "กลับขึ้นด้านบน" : "Back to top"}
      title={lang === "th" ? "กลับขึ้นด้านบน" : "Back to top"}
      className={cn(
        "fixed bottom-20 right-5 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-navbar text-white shadow-[0_8px_24px_rgba(11,31,58,0.28)] transition-all duration-200 hover:bg-navy-800 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring md:bottom-6 print:hidden",
        visible ? "translate-y-0 opacity-100 pointer-events-auto" : "translate-y-3 opacity-0 pointer-events-none",
      )}
    >
      <ArrowUp className="h-4 w-4 text-[#2DD4BF]" />
    </button>
  );
}
