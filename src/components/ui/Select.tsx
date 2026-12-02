import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export function Select({
  value,
  onValueChange,
  placeholder,
  children,
  className,
  disabled,
}: {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectPrimitive.Trigger
        className={cn(
          "flex h-10 w-full items-center justify-between rounded-[6px] border border-line-strong bg-surface px-3.5 text-[13.5px] text-ink outline-none transition-colors duration-150 hover:border-ink-faint focus:border-accent focus:ring-2 focus:ring-focus-ring/25 disabled:opacity-60 disabled:cursor-not-allowed",
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={<span className="text-ink-faint">{placeholder}</span>} />
        <SelectPrimitive.Icon>
          <ChevronDown className="h-4 w-4 text-ink-faint" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_10px_25px_-5px_rgba(11,31,58,0.12),0_4px_10px_-2px_rgba(11,31,58,0.06)]"
        >
          <SelectPrimitive.Viewport className="max-h-64 overflow-y-auto p-1">{children}</SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export function SelectOption({
  value,
  children,
  disabled,
  className,
}: {
  value: string;
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <SelectPrimitive.Item
      value={value}
      disabled={disabled}
      className={cn(
        "relative flex h-9 items-center rounded-md pl-7 pr-3 text-[13px] text-ink outline-none data-[highlighted]:bg-teal-50 data-[highlighted]:text-ink cursor-pointer data-[disabled]:pointer-events-none data-[disabled]:opacity-60",
        className,
      )}
    >
      <SelectPrimitive.ItemIndicator className="absolute left-2 inline-flex items-center">
        <Check className="h-3.5 w-3.5 text-teal-700" />
      </SelectPrimitive.ItemIndicator>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}
