import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";

export function Breadcrumb({
  items,
  onBack,
  backTo,
  hideBack = false,
}: {
  items: { label: string; to?: string }[];
  onBack?: () => void;
  backTo?: string;
  hideBack?: boolean;
}) {
  const navigate = useNavigate();
  const { lang } = useLanguage();

  const previousItem = items.length >= 2 ? items[items.length - 2] : undefined;
  const targetBackTo = backTo ?? previousItem?.to;

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (targetBackTo) {
      navigate(targetBackTo);
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="flex items-center gap-2 sm:gap-2.5 border-b border-line/80 bg-surface/70 px-3 sm:px-6 py-2 text-[12px] sm:text-[13px] overflow-x-auto no-scrollbar">
      {!hideBack && (
        <>
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1 sm:gap-1.5 rounded-(--radius-sm) border border-line/80 bg-surface px-2 sm:px-2.5 py-1 text-[11px] sm:text-[12px] font-medium text-ink-muted transition hover:border-focus-ring/60 hover:bg-surface/80 hover:text-ink cursor-pointer shrink-0 shadow-2xs min-h-[30px]"
            title={lang === "th" ? "ย้อนกลับไปหน้าที่แล้ว" : "Back to previous page"}
            aria-label={lang === "th" ? "ย้อนกลับไปหน้าที่แล้ว" : "Back to previous page"}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{lang === "th" ? "ย้อนกลับ" : "Back"}</span>
          </button>
          <span className="h-3.5 w-px bg-line/80 shrink-0" />
        </>
      )}

      <div className="flex items-center gap-1.5 whitespace-nowrap">
        {items.map((item, i) => (
          <span key={i} className="flex items-center gap-1.5 shrink-0">
            {i > 0 && <ChevronRight className="h-3 w-3 text-ink-faint shrink-0" />}
            {item.to ? (
              <Link to={item.to} className="font-medium text-ink-muted hover:text-ink">
                {item.label}
              </Link>
            ) : (
              <span className="font-semibold text-ink">{item.label}</span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
