import { Globe } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border border-white/20 bg-white/10 p-0.5 text-xs font-semibold backdrop-blur-sm",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setLang("th")}
        className={cn(
          "flex items-center gap-1 rounded-full px-2.5 py-1 transition-all",
          lang === "th"
            ? "bg-accent text-accent-ink shadow-xs font-bold"
            : "text-white/70 hover:text-white",
        )}
        aria-label="เปลี่ยนเป็นภาษาไทย"
      >
        <span className="text-[11px]">TH</span>
      </button>

      <button
        type="button"
        onClick={() => setLang("en")}
        className={cn(
          "flex items-center gap-1 rounded-full px-2.5 py-1 transition-all",
          lang === "en"
            ? "bg-accent text-accent-ink shadow-xs font-bold"
            : "text-white/70 hover:text-white",
        )}
        aria-label="Switch to English"
      >
        <span className="text-[11px]">EN</span>
      </button>
    </div>
  );
}

export function LanguageToggleLight({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border border-line bg-surface p-0.5 text-xs font-semibold shadow-xs",
        className,
      )}
    >
      <Globe className="ml-1.5 mr-1 h-3.5 w-3.5 text-ink-faint" />
      <button
        type="button"
        onClick={() => setLang("th")}
        className={cn(
          "rounded-full px-2.5 py-1 transition-all",
          lang === "th"
            ? "bg-accent text-accent-ink font-bold shadow-xs"
            : "text-ink-muted hover:text-ink",
        )}
      >
        ไทย
      </button>

      <button
        type="button"
        onClick={() => setLang("en")}
        className={cn(
          "rounded-full px-2.5 py-1 transition-all",
          lang === "en"
            ? "bg-accent text-accent-ink font-bold shadow-xs"
            : "text-ink-muted hover:text-ink",
        )}
      >
        ENG
      </button>
    </div>
  );
}
