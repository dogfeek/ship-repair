import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

// Elevated modern page header card with turquoise left accent bar,
// optional back button, crisp navy title, description, and actions slot.
export function PageHeader({
  title,
  description,
  actions,
  leading,
  className,
  onBack,
  backTo,
  backTitle,
  showBack,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  leading?: ReactNode;
  className?: string;
  onBack?: () => void;
  backTo?: string;
  backTitle?: string;
  showBack?: boolean;
}) {
  const navigate = useNavigate();
  const { lang } = useLanguage();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (backTo) {
      navigate(backTo);
    } else {
      navigate(-1);
    }
  };

  const hasBack = Boolean(showBack || onBack || backTo);

  return (
    <div
      className={cn(
        "animate-stagger-up mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line/90 border-l-4 border-l-accent bg-surface/95 px-6 py-5 shadow-[0_2px_10px_rgba(11,27,51,0.04)] backdrop-blur-xs",
        className,
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-3.5">
          {hasBack && (
            <button
              type="button"
              onClick={handleBack}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-(--radius-md) border border-line bg-canvas text-ink-muted transition hover:border-focus-ring/60 hover:bg-chrome hover:text-ink cursor-pointer shadow-2xs"
              title={backTitle ?? (lang === "th" ? "ย้อนกลับ" : "Back")}
              aria-label={backTitle ?? (lang === "th" ? "ย้อนกลับ" : "Back")}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="flex items-center gap-2.5 font-display text-[22px] sm:text-[26px] font-bold leading-tight tracking-normal text-ink">
              {leading}
              {title}
            </h1>
            {description && <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{description}</p>}
          </div>
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
