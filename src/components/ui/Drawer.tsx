import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";
import { Button } from "./Button.tsx";

type CloseApi = { requestClose: () => void };

// Slide-over from the right, not a centered modal -- the deliberate
// structural departure from ems-frontend's Dialog pattern: the list
// behind it stays visible, and closing feels like dismissing a panel
// rather than closing a popup.
export function Drawer({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  footer,
  width = "480px",
  dirty = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode | ((api: CloseApi) => React.ReactNode);
  width?: string;
  /** When true, outside-click/Escape/X/Cancel ask before throwing edits away. */
  dirty?: boolean;
}) {
  const { lang } = useLanguage();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open) setConfirmDiscard(false);
  }, [open]);

  // The discard prompt only covers closing the drawer. If the user edits and
  // then reloads or closes the tab, let the browser ask before losing it.
  useEffect(() => {
    if (!open || !dirty) return;
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [open, dirty]);

  const requestClose = () => {
    if (dirty) {
      setConfirmDiscard(true);
      return;
    }
    onOpenChange(false);
  };

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => (nextOpen ? onOpenChange(true) : requestClose())}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[#0B1F3A]/25 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[92vh] w-[95vw] -translate-x-1/2 -translate-y-1/2 flex-col rounded-[10px] border border-line bg-surface shadow-[0_20px_50px_-12px_rgba(11,31,58,0.25)] focus:outline-none overflow-hidden data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=closed]:zoom-out-95"
          style={{ maxWidth: `min(${width === "480px" ? "560px" : width}, 95vw)` }}
          onEscapeKeyDown={(event) => {
            // With the discard prompt open, Escape should dismiss the prompt
            // itself, not re-trigger it from the drawer.
            if (confirmDiscard) {
              event.preventDefault();
              setConfirmDiscard(false);
            }
          }}
        >
          {/* Signature Deep Navy Maritime Modal Header */}
          <div
            className="relative flex shrink-0 items-start justify-between overflow-hidden border-b border-white/10 bg-navbar px-6 sm:px-7 py-4.5 text-white"
            inert={confirmDiscard || undefined}
          >
            <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-accent/15 blur-2xl" />
            <div className="relative pr-4">
              <DialogPrimitive.Title className="font-display text-[18px] sm:text-[19px] font-bold text-white tracking-tight">
                {title}
              </DialogPrimitive.Title>
              {subtitle && (
                <DialogPrimitive.Description className="mt-0.5 text-[12.5px] text-white/70 leading-relaxed">
                  {subtitle}
                </DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring cursor-pointer">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex-1 overflow-y-auto bg-surface px-6 sm:px-7 py-5" inert={confirmDiscard || undefined}>
            {children}
          </div>

          {footer && (
            <div
              className="flex shrink-0 items-center justify-end gap-3 border-t border-line bg-canvas px-6 sm:px-7 py-3.5"
              inert={confirmDiscard || undefined}
            >
              {typeof footer === "function" ? footer({ requestClose }) : footer}
            </div>
          )}

          {confirmDiscard && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-navbar/35 p-5 backdrop-blur-xs">
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="drawer-discard-title"
                aria-describedby="drawer-discard-description"
                className="w-full max-w-xs rounded-xl border border-line bg-surface p-5 shadow-[0_16px_40px_rgba(11,27,51,0.22)]"
              >
                <p id="drawer-discard-title" className="font-label text-[15px] font-medium tracking-[0.01em] text-ink">
                  {lang === "th" ? "ละทิ้งการแก้ไขหรือไม่?" : "Discard changes?"}
                </p>
                <p id="drawer-discard-description" className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
                  {lang === "th"
                    ? "คุณมีการแก้ไขที่ยังไม่ได้บันทึก หากปิดตอนนี้ข้อมูลจะหายไป"
                    : "You have unsaved edits. Closing now will lose them."}
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDiscard(false)} autoFocus>
                    {lang === "th" ? "แก้ไขต่อ" : "Keep editing"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onOpenChange(false);
                    }}
                  >
                    {lang === "th" ? "ละทิ้ง" : "Discard"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
