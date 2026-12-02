import type { ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

// Lean label + error wrapper -- replaces the heavier react-hook-form
// Context/FormField abstraction. Callers pass a plain `error?: string`
// (from formState.errors) rather than threading a field name through a
// generic context.
export function Field({
  label,
  required,
  error,
  hint,
  children,
  className,
}: {
  label?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label className="block font-label text-[12px] font-semibold tracking-[0.01em] text-ink/90">
          {label}
          {required && <span className="text-danger"> *</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="text-xs text-ink-faint">{hint}</p>}
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}
