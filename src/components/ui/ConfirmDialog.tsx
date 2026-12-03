import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import { AlertTriangle, HelpCircle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { cn } from "@/lib/utils.ts";

export type ConfirmDialogTone = "danger" | "warning" | "default";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  loading = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  const Icon =
    tone === "danger"
      ? ShieldAlert
      : tone === "warning"
        ? AlertTriangle
        : HelpCircle;

  const iconCls =
    tone === "danger"
      ? "bg-rose-50 text-rose-600 border-rose-200"
      : tone === "warning"
        ? "bg-amber-50 text-amber-600 border-amber-200"
        : "bg-teal-50 text-teal-700 border-teal-200";

  return (
    <AlertDialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0B1F3A]/35 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
        <AlertDialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-[440px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[12px] border border-line bg-surface p-5 shadow-[0_20px_50px_-12px_rgba(11,31,58,0.28)] focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95">
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                "mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
                iconCls,
              )}
            >
              <Icon className="h-5 w-5" />
            </span>

            <div className="min-w-0 flex-1">
              <AlertDialogPrimitive.Title className="font-display text-[15px] font-semibold text-ink leading-snug">
                {title}
              </AlertDialogPrimitive.Title>
              {description && (
                <AlertDialogPrimitive.Description className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-ink-muted">
                  {description}
                </AlertDialogPrimitive.Description>
              )}
            </div>
          </div>

          <div className="mt-5 flex items-center justify-end gap-2">
            <AlertDialogPrimitive.Cancel asChild>
              <Button type="button" variant="secondary" size="sm" disabled={loading}>
                {cancelLabel}
              </Button>
            </AlertDialogPrimitive.Cancel>
            <Button
              type="button"
              variant={tone === "danger" ? "danger" : "primary"}
              size="sm"
              disabled={loading}
              onClick={async () => {
                await onConfirm();
                onOpenChange(false);
              }}
            >
              {loading ? "…" : confirmLabel}
            </Button>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
