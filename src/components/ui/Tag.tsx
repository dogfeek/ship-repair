import { cn } from "@/lib/utils.ts";

// Status/priority indicator -- a colored dot + label, not a filled pill.
// Reserved colors only ever label real state here, never decoration:
// success (green) = positive/done, urgent (amber) = needs attention or
// high/urgent priority, progress (violet) = actively moving, neutral
// (gray) = not started / low / cancelled. Red is deliberately NOT used by
// any status or priority value -- it's reserved for destructive actions
// (the delete button) only, per the brief.
const STATUS_TONE: Record<string, { dot: string; text: string }> = {
  planning: { dot: "bg-ink-faint", text: "text-ink-muted" },
  open: { dot: "bg-ink-faint", text: "text-ink-muted" },
  active: { dot: "bg-progress", text: "text-progress" },
  in_progress: { dot: "bg-progress", text: "text-progress" },
  on_hold: { dot: "bg-urgent", text: "text-urgent" },
  completed: { dot: "bg-success", text: "text-success" },
  cancelled: { dot: "bg-ink-faint", text: "text-ink-faint" },
};

const PRIORITY_TONE: Record<string, { dot: string; text: string; weight: string }> = {
  low: { dot: "bg-ink-faint", text: "text-ink-faint", weight: "font-medium" },
  medium: { dot: "bg-ink-faint", text: "text-ink-muted", weight: "font-medium" },
  high: { dot: "border border-urgent bg-transparent", text: "text-urgent", weight: "font-semibold" },
  urgent: { dot: "bg-urgent", text: "text-urgent", weight: "font-bold" },
};

export function StatusTag({ value, className }: { value: string; className?: string }) {
  const tone = STATUS_TONE[value] ?? { dot: "bg-ink-faint", text: "text-ink-muted" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium", tone.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", tone.dot)} />
      {value.replace(/_/g, " ")}
    </span>
  );
}

export function PriorityTag({ value, className }: { value: string; className?: string }) {
  const tone = PRIORITY_TONE[value] ?? PRIORITY_TONE.medium;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px]", tone.text, tone.weight, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", tone.dot)} />
      {value}
    </span>
  );
}

// Client lifecycle status -- a different enum/domain from project/work-order
// status above, same visual language: active = good standing (green),
// churned = lost (gray, not red -- red stays reserved for the delete
// action only), lead/prospect/inactive = neutral.
const CLIENT_STATUS_TONE: Record<string, { dot: string; text: string }> = {
  lead: { dot: "bg-ink-faint", text: "text-ink-muted" },
  prospect: { dot: "bg-progress", text: "text-progress" },
  active: { dot: "bg-success", text: "text-success" },
  inactive: { dot: "bg-ink-faint", text: "text-ink-faint" },
  churned: { dot: "bg-ink-faint", text: "text-ink-faint" },
};

export function ClientStatusTag({ value, className }: { value: string; className?: string }) {
  const tone = CLIENT_STATUS_TONE[value] ?? { dot: "bg-ink-faint", text: "text-ink-muted" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium", tone.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", tone.dot)} />
      {value}
    </span>
  );
}

// Pipeline stage -- won = success, lost = neutral (not red; losing a deal
// isn't a destructive action), everything else = neutral progression.
const PIPELINE_TONE: Record<string, { dot: string; text: string }> = {
  won: { dot: "bg-success", text: "text-success" },
  lost: { dot: "bg-ink-faint", text: "text-ink-faint" },
};

export function PipelineTag({ value, className }: { value: string; className?: string }) {
  const tone = PIPELINE_TONE[value] ?? { dot: "bg-ink-faint", text: "text-ink-muted" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium", tone.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", tone.dot)} />
      {value}
    </span>
  );
}
