import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export function Checkbox({
  checked,
  onCheckedChange,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
}) {
  return (
    <CheckboxPrimitive.Root
      checked={checked}
      onCheckedChange={(v) => onCheckedChange(v === true)}
      className={cn(
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-(--radius-sm) border border-line-strong bg-surface data-[state=checked]:bg-accent data-[state=checked]:border-accent",
        className,
      )}
    >
      <CheckboxPrimitive.Indicator>
        <Check className="h-3.5 w-3.5 text-accent-ink" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
