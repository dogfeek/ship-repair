import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

// Presentational with built-in back navigation support: a short turquoise rule,
// the page title in navy, an optional description, slot for actions, and intuitive back button.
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
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="min-w-0">
        <span aria-hidden="true" className="mb-2 block h-0.5 w-8 rounded-full bg-focus-ring" />
        <div className="flex items-center gap-3">
          {hasBack && (
            <button
              type="button"
              onClick={handleBack}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-(--radius-md) border border-line bg-surface text-ink-muted transition hover:border-focus-ring/60 hover:bg-chrome hover:text-ink cursor-pointer shadow-2xs"
              title={backTitle ?? (lang === "th" ? "ย้อนกลับ" : "Back")}
              aria-label={backTitle ?? (lang === "th" ? "ย้อนกลับ" : "Back")}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="flex items-center gap-2.5 font-display text-[28px] sm:text-[32px] font-bold leading-tight text-ink">
              {leading}
              {title}
            </h1>
          </div>
        </div>
        {description && <p className={cn("mt-1 text-sm text-ink-muted", hasBack && "pl-12")}>{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}
