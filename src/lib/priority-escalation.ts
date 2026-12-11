import type { WorkOrderPriority } from "@/api/project-work-orders.ts";
import { toLocalDateKey } from "@/lib/date-utils.ts";

const PRIORITY_RANK: Record<WorkOrderPriority, number> = {
  low: 0,
  medium: 1,
  high: 2,
  urgent: 3,
};

export type EffectivePriorityResult = {
  priority: WorkOrderPriority;
  escalated: boolean;
  daysLeft: number | null;
};

/**
 * Escalates priority automatically based on remaining calendar days until `scheduleEnd`.
 * Never downgrades a higher manually-chosen priority and leaves completed/cancelled WOs as-is.
 */
export function getEffectiveWorkOrderPriority(wo: {
  priority: WorkOrderPriority;
  status: string;
  scheduleEnd?: string | null;
}): EffectivePriorityResult {
  if (wo.status === "completed" || wo.status === "cancelled" || !wo.scheduleEnd) {
    return { priority: wo.priority, escalated: false, daysLeft: null };
  }

  const endDateStr = toLocalDateKey(wo.scheduleEnd);
  const end = new Date(`${endDateStr}T00:00:00`);
  if (Number.isNaN(end.getTime())) {
    return { priority: wo.priority, escalated: false, daysLeft: null };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysLeft = Math.round((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  let minPriority: WorkOrderPriority = "low";
  if (daysLeft <= 1) {
    minPriority = "urgent";
  } else if (daysLeft <= 3) {
    minPriority = "high";
  }

  if (PRIORITY_RANK[minPriority] > PRIORITY_RANK[wo.priority]) {
    return { priority: minPriority, escalated: true, daysLeft };
  }

  return { priority: wo.priority, escalated: false, daysLeft };
}

export function formatDeadlineTag(daysLeft: number, lang: "th" | "en"): string {
  if (daysLeft < 0) {
    const overdue = Math.abs(daysLeft);
    return lang === "th" ? `เลยกำหนด ${overdue} วัน` : `Overdue ${overdue}d`;
  }
  if (daysLeft === 0) {
    return lang === "th" ? "ครบกำหนดวันนี้" : "Due today";
  }
  return lang === "th" ? `เหลือ ${daysLeft} วัน` : `${daysLeft}d left`;
}
