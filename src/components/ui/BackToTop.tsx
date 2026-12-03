import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";

/**
 * Floating Back-to-Top button with Framer Motion spring entrance/exit.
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
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={scrollToTop}
          aria-label={lang === "th" ? "กลับขึ้นด้านบน" : "Back to top"}
          title={lang === "th" ? "กลับขึ้นด้านบน" : "Back to top"}
          initial={{ opacity: 0, scale: 0.75, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.75, y: 12 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
          className="fixed bottom-20 right-5 z-30 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-navbar text-white shadow-[0_8px_24px_rgba(11,31,58,0.28)] hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring md:bottom-6 print:hidden"
        >
          <ArrowUp className="h-4 w-4 text-[#2DD4BF]" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
