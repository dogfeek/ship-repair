import {
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
  type TdHTMLAttributes,
  type ThHTMLAttributes,
} from "react";
import { AlignJustify, ArrowDown, ArrowUp, ArrowUpDown, Rows3 } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export type TableDensity = "comfortable" | "compact";

// Quiet, instrument-panel tables: a tinted header band, hairline rules and
// hover feedback on the whole row. No sort/filter behaviour lives here --
// pages keep their own data handling; this only owns the look.
export const Table = forwardRef<HTMLTableElement, HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => (
    <div className="relative w-full overflow-auto">
      <table
        ref={ref}
        className={cn("w-full caption-bottom border-collapse text-[13px]", className)}
        {...props}
      />
    </div>
  ),
);
Table.displayName = "Table";

export const TableHeader = forwardRef<
  HTMLTableSectionElement,
  HTMLAttributes<HTMLTableSectionElement> & { sticky?: boolean }
>(({ className, sticky = false, ...props }, ref) => (
  <thead
    ref={ref}
    className={cn(
      "bg-canvas/85 [&_tr]:border-b [&_tr]:border-line [&_tr:hover]:bg-transparent [&_tr:hover]:shadow-none [&_tr]:active:bg-transparent",
      sticky && "sticky top-0 z-10 bg-canvas/95 backdrop-blur-xs",
      className,
    )}
    {...props}
  />
));
TableHeader.displayName = "TableHeader";

export const TableBody = forwardRef<
  HTMLTableSectionElement,
  HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody ref={ref} className={cn("[&_tr:last-child]:border-0", className)} {...props} />
));
TableBody.displayName = "TableBody";

export const TableFooter = forwardRef<
  HTMLTableSectionElement,
  HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn(
      "border-t border-line bg-chrome/40 font-medium [&>tr]:last:border-b-0",
      className,
    )}
    {...props}
  />
));
TableFooter.displayName = "TableFooter";

export const TableRow = forwardRef<HTMLTableRowElement, HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn(
        "min-h-[52px] border-b border-line/80 transition-colors duration-120 hover:bg-canvas/80 data-[state=selected]:bg-accent-tint/60",
        className,
      )}
      {...props}
    />
  ),
);
TableRow.displayName = "TableRow";

export const TableHead = forwardRef<
  HTMLTableCellElement,
  ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    className={cn(
      "h-10 whitespace-nowrap px-3.5 text-left align-middle font-label text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-faint",
      className,
    )}
    {...props}
  />
));
TableHead.displayName = "TableHead";

export const TableCell = forwardRef<
  HTMLTableCellElement,
  TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td ref={ref} className={cn("px-3.5 py-3 align-middle", className)} {...props} />
));
TableCell.displayName = "TableCell";

export const TableCaption = forwardRef<
  HTMLTableCaptionElement,
  HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn("mt-3 text-xs text-ink-muted", className)} {...props} />
));
TableCaption.displayName = "TableCaption";

export function SortableTableHead({
  active,
  direction,
  onSort,
  align = "left",
  children,
  className,
}: {
  active: boolean;
  direction: "asc" | "desc";
  onSort: () => void;
  align?: "left" | "right";
  children: ReactNode;
  className?: string;
}) {
  return (
    <TableHead
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}
      className={cn(align === "right" && "text-right", className)}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          "inline-flex w-full items-center gap-1 font-inherit uppercase tracking-inherit transition-colors hover:text-ink cursor-pointer",
          align === "right" && "justify-end",
          active ? "text-ink" : "text-ink-faint",
        )}
      >
        <span>{children}</span>
        {active ? (
          direction === "asc" ? (
            <ArrowUp className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
          ) : (
            <ArrowDown className="h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 shrink-0 text-ink-faint/60" aria-hidden="true" />
        )}
      </button>
    </TableHead>
  );
}

export function TableDensityToggle({
  value,
  onChange,
  lang,
  className,
}: {
  value: TableDensity;
  onChange: (next: TableDensity) => void;
  lang: "th" | "en";
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={lang === "th" ? "ความหนาแน่นตาราง" : "Table density"}
      className={cn(
        "inline-flex items-center rounded-[7px] border border-line bg-canvas/70 p-0.5",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onChange("comfortable")}
        aria-pressed={value === "comfortable"}
        title={lang === "th" ? "ระยะห่างปกติ" : "Comfortable"}
        className={cn(
          "inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
          value === "comfortable"
            ? "bg-surface text-ink shadow-2xs"
            : "text-ink-faint hover:text-ink",
        )}
      >
        <Rows3 className="h-3 w-3" aria-hidden="true" />
        <span className="hidden sm:inline">{lang === "th" ? "ปกติ" : "Normal"}</span>
      </button>
      <button
        type="button"
        onClick={() => onChange("compact")}
        aria-pressed={value === "compact"}
        title={lang === "th" ? "กระชับ" : "Compact"}
        className={cn(
          "inline-flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
          value === "compact"
            ? "bg-surface text-ink shadow-2xs"
            : "text-ink-faint hover:text-ink",
        )}
      >
        <AlignJustify className="h-3 w-3" aria-hidden="true" />
        <span className="hidden sm:inline">{lang === "th" ? "กระชับ" : "Compact"}</span>
      </button>
    </div>
  );
}
