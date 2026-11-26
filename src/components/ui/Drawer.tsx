import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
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
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/25 data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
        <DialogPrimitive.Content
          className="fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-full flex-col border-l border-line bg-surface shadow-[-8px_0_24px_rgba(18,22,29,0.10)] focus:outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right"
          style={{ width: `min(${width}, 100vw)` }}
          onEscapeKeyDown={(event) => {
            // With the discard prompt open, Escape should dismiss the prompt
            // itself, not re-trigger it from the drawer.
            if (confirmDiscard) {
              event.preventDefault();
              setConfirmDiscard(false);
            }
          }}
        >
          <div
            className="flex shrink-0 items-start justify-between border-b border-line px-4 sm:px-5 py-3.5 sm:py-4"
            inert={confirmDiscard || undefined}
          >
            <div>
              <DialogPrimitive.Title className="font-label text-[15px] font-medium tracking-[0.01em] text-ink">{title}</DialogPrimitive.Title>
              {subtitle && <DialogPrimitive.Description className="mt-0.5 text-[13px] text-ink-muted">{subtitle}</DialogPrimitive.Description>}
            </div>
            <DialogPrimitive.Close className="flex h-9 w-9 shrink-0 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition-colors hover:bg-chrome hover:text-ink active:scale-90 cursor-pointer">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 sm:py-5" inert={confirmDiscard || undefined}>
            {children}
          </div>

          {footer && (
            <div
              className="flex shrink-0 items-center justify-end gap-2 border-t border-line px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              inert={confirmDiscard || undefined}
            >
              {typeof footer === "function" ? footer({ requestClose }) : footer}
            </div>
          )}

          {confirmDiscard && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink/25 p-5 backdrop-blur-[2px]">
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="drawer-discard-title"
                aria-describedby="drawer-discard-description"
                className="w-full max-w-xs rounded-(--radius-lg) border border-line bg-surface p-5 shadow-[0_16px_40px_rgba(11,27,51,0.22)]"
              >
                <p id="drawer-discard-title" className="font-label text-[15px] font-medium tracking-[0.01em] text-ink">
                  Discard changes?
                </p>
                <p id="drawer-discard-description" className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
                  You have unsaved edits. Closing now will lose them.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDiscard(false)} autoFocus>
                    Keep editing
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      setConfirmDiscard(false);
                      onOpenChange(false);
                    }}
                  >
                    Discard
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
