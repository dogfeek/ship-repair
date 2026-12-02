import * as SelectPrimitive from "@radix-ui/react-select";
import { StatusTag, PriorityTag, ClientStatusTag, PipelineTag } from "@/components/ui/Tag.tsx";
import { cn } from "@/lib/utils.ts";

export type InlineEnumKind = "status" | "priority" | "client-status" | "pipeline";

function renderTag(kind: InlineEnumKind, value: string) {
  switch (kind) {
    case "status":
      return <StatusTag value={value} />;
    case "priority":
      return <PriorityTag value={value} />;
    case "client-status":
      return <ClientStatusTag value={value} />;
    case "pipeline":
      return <PipelineTag value={value} />;
  }
}

// Click a status/priority tag directly in a table row to change it --
// immediate save, no drawer needed for the routine case. The trigger IS
// the tag itself; only the open dropdown panel adds chrome.
export function InlineEnumCell({
  value,
  options,
  onChange,
  kind,
  disabled,
}: {
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  kind: InlineEnumKind;
  disabled?: boolean;
}) {
  return (
    <SelectPrimitive.Root value={value} onValueChange={onChange}>
      <SelectPrimitive.Trigger
        disabled={disabled}
        className="cursor-pointer rounded-(--radius-sm) px-1.5 py-1 -mx-1.5 outline-none hover:bg-chrome disabled:cursor-not-allowed"
      >
        {renderTag(kind, value)}
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 overflow-hidden rounded-(--radius-md) border border-line bg-surface shadow-[0_4px_16px_rgba(18,22,29,0.12)]"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((opt) => (
              <SelectPrimitive.Item
                key={opt}
                value={opt}
                className={cn(
                  "flex h-9 cursor-pointer items-center rounded-(--radius-sm) px-1.5 text-sm outline-none data-[highlighted]:bg-chrome",
                )}
              >
                <SelectPrimitive.ItemText>{renderTag(kind, opt)}</SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
