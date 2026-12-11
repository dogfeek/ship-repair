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
        "animate-stagger-up mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5",
        className,
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-3">
          {hasBack && (
            <button
              type="button"
              onClick={handleBack}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border border-line bg-surface text-ink-muted transition hover:border-line-strong hover:bg-canvas hover:text-ink cursor-pointer shadow-2xs"
              title={backTitle ?? (lang === "th" ? "ย้อนกลับ" : "Back")}
              aria-label={backTitle ?? (lang === "th" ? "ย้อนกลับ" : "Back")}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="flex items-center gap-2.5 font-display text-[22px] sm:text-[25px] font-bold leading-tight tracking-[-0.02em] text-ink">
              {leading}
              {title}
            </h1>
            {description && <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{description}</p>}
          </div>
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
