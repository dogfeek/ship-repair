import type { ReactNode } from "react";
import { RotateCcw, Search, X } from "lucide-react";
import { Input } from "@/components/ui/Input.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

/**
 * Composable search + filter + summary toolbar for operational list pages.
 * Automatically binds `data-page-search="true"` so `/` focuses the search input.
 */
export function FilterToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  searchAriaLabel,
  filters,
  actions,
  summary,
  hasActiveFilters,
  onReset,
  className,
}: {
  searchValue: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder: string;
  searchAriaLabel?: string;
  filters?: ReactNode;
  actions?: ReactNode;
  summary?: ReactNode;
  hasActiveFilters?: boolean;
  onReset?: () => void;
  className?: string;
}) {
  const { lang } = useLanguage();

  return (
    <div
      className={cn(
        "rounded-[10px] border border-line bg-surface p-3 sm:p-3.5 shadow-[0_1px_2px_rgba(11,31,58,0.03)] space-y-3",
        className,
      )}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint"
              aria-hidden="true"
            />
            <Input
              data-page-search="true"
              className="pl-9 pr-8 bg-canvas/55 focus:bg-surface"
              aria-label={searchAriaLabel ?? searchPlaceholder}
              placeholder={searchPlaceholder}
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            {searchValue ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink cursor-pointer"
                aria-label={lang === "th" ? "ล้างคำค้นหา" : "Clear search"}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none hidden sm:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-line bg-canvas px-1.5 py-0.2 font-mono text-[10px] text-ink-faint">
                /
              </kbd>
            )}
          </div>

          {hasActiveFilters && onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-[6px] border border-line bg-canvas px-3 text-[12px] font-medium text-ink-muted transition-colors hover:border-line-strong hover:bg-chrome hover:text-ink sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === "th" ? "ล้างตัวกรอง" : "Reset"}</span>
            </button>
          )}
        </div>

        {(summary || actions) && (
          <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
            {summary && <div className="font-mono text-[12px] text-ink-muted">{summary}</div>}
            {actions}
          </div>
        )}
      </div>

      {filters && <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3.5">{filters}</div>}
    </div>
  );
}
