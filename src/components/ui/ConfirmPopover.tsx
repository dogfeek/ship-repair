import { useState } from "react";
import { Popover, PopoverTrigger, PopoverPanel } from "./Popover.tsx";
import { Button } from "./Button.tsx";

// Inline delete confirmation anchored to its trigger -- replaces a
// centered AlertDialog with something that costs one glance, not a whole
// screen dim. Used everywhere a destructive action needs a guard.
export function ConfirmPopover({
  trigger,
  title,
  description,
  confirmLabel = "Delete",
  loading,
  confirmDisabled = false,
  onConfirm,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  confirmLabel?: string;
  loading?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverPanel className="w-64" align="end">
        <p className="text-[13px] font-semibold text-ink">{title}</p>
        {description && <p className="mt-1 text-xs text-ink-muted">{description}</p>}
        <div className="mt-3 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={loading}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={loading || confirmDisabled}
            onClick={() => {
              onConfirm();
            }}
          >
            {loading ? "Working…" : confirmLabel}
          </Button>
        </div>
      </PopoverPanel>
    </Popover>
  );
}
