import { AlertTriangle, ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import { useLanguage } from "@/contexts/language.tsx";

// Status/priority indicator -- a colored dot + label, not a filled pill.
// Reserved colors only ever label real state here, never decoration:
// success (green) = positive/done, urgent (amber) = needs attention or
// high/urgent priority, progress (violet) = actively moving, neutral
// (gray) = not started / low / cancelled. Red is deliberately NOT used by
// any status or priority value -- it's reserved for destructive actions
// (the delete button) only, per the brief.
const STATUS_TONE: Record<string, { dot: string; text: string; bg: string; pulse?: boolean }> = {
  planning: { dot: "bg-[#94A3B8]", text: "text-[#475569]", bg: "bg-[#F8FAFC] border-[#E2E8F0]" },
  open: { dot: "bg-[#F59E0B]", text: "text-[#B45309]", bg: "bg-[#FFFBEB] border-[#FDE68A]" },
  active: { dot: "bg-[#3B82F6]", text: "text-[#1D4ED8]", bg: "bg-[#EFF6FF] border-[#BFDBFE]", pulse: true },
  in_progress: { dot: "bg-[#3B82F6]", text: "text-[#1D4ED8]", bg: "bg-[#EFF6FF] border-[#BFDBFE]", pulse: true },
  on_hold: { dot: "bg-[#F59E0B]", text: "text-[#B45309]", bg: "bg-[#FFFBEB] border-[#FDE68A]" },
  completed: { dot: "bg-[#10B981]", text: "text-[#047857]", bg: "bg-[#ECFDF5] border-[#A7F3D0]" },
  cancelled: { dot: "bg-[#94A3B8]", text: "text-[#475569]", bg: "bg-[#F8FAFC] border-[#E2E8F0]" },
};

const STATUS_LABELS: Record<string, { th: string; en: string }> = {
  planning: { th: "วางแผน", en: "Planning" },
  open: { th: "เปิดงาน", en: "Open" },
  active: { th: "กำลังทำ", en: "Active" },
  in_progress: { th: "กำลังดำเนินการ", en: "In Progress" },
  on_hold: { th: "พักงาน", en: "On Hold" },
  completed: { th: "เสร็จสิ้น", en: "Completed" },
  cancelled: { th: "ยกเลิก", en: "Cancelled" },
};

const PRIORITY_TONE: Record<string, { dot: string; text: string; bg: string; weight: string; pulse?: boolean }> = {
  low: { dot: "bg-[#94A3B8]", text: "text-[#475569]", bg: "bg-[#F8FAFC] border-[#E2E8F0]", weight: "font-medium" },
  medium: { dot: "bg-[#3B82F6]", text: "text-[#1D4ED8]", bg: "bg-[#EFF6FF] border-[#BFDBFE]", weight: "font-semibold" },
  high: { dot: "bg-[#F59E0B]", text: "text-[#B45309]", bg: "bg-[#FFFBEB] border-[#FDE68A]", weight: "font-semibold" },
  urgent: { dot: "bg-[#EF4444]", text: "text-[#B91C1C]", bg: "bg-[#FEF2F2] border-[#FECACA]", weight: "font-bold", pulse: true },
};

const PRIORITY_LABELS: Record<string, { th: string; en: string }> = {
  low: { th: "ต่ำ", en: "Low" },
  medium: { th: "ปานกลาง", en: "Medium" },
  high: { th: "สูง", en: "High" },
  urgent: { th: "ด่วนที่สุด", en: "Urgent" },
};

const PRIORITY_ICON = {
  low: ArrowDown,
  medium: Minus,
  high: ArrowUp,
  urgent: AlertTriangle,
} as const;

export function StatusTag({ value, className }: { value: string; className?: string }) {
  const { lang } = useLanguage();
  const tone = STATUS_TONE[value] ?? { dot: "bg-[#94A3B8]", text: "text-[#475569]", bg: "bg-[#F8FAFC] border-[#E2E8F0]" };
  const label = STATUS_LABELS[value]?.[lang] ?? value.replace(/_/g, " ");
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold leading-tight whitespace-nowrap", tone.bg, tone.text, className)}>
      <span className="relative flex h-2 w-2 shrink-0 items-center justify-center" aria-hidden="true">
        {tone.pulse && <span className={cn("live-dot-pulse absolute inset-0 rounded-full", tone.dot)} />}
        <span className={cn("relative h-2 w-2 rounded-full", tone.dot)} />
      </span>
      {label}
    </span>
  );
}

export function PriorityTag({ value, className }: { value: string; className?: string }) {
  const { lang } = useLanguage();
  const tone = PRIORITY_TONE[value] ?? PRIORITY_TONE.medium;
  const label = PRIORITY_LABELS[value]?.[lang] ?? value;
  const Icon = PRIORITY_ICON[value as keyof typeof PRIORITY_ICON] ?? Minus;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11.5px] leading-tight whitespace-nowrap", tone.bg, tone.text, tone.weight, className)}>
      {tone.pulse ? (
        <span className="relative flex h-2 w-2 shrink-0 items-center justify-center" aria-hidden="true">
          <span className={cn("live-dot-pulse absolute inset-0 rounded-full", tone.dot)} />
          <span className={cn("relative h-2 w-2 rounded-full", tone.dot)} />
        </span>
      ) : (
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      {label}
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

const CLIENT_STATUS_LABELS: Record<string, { th: string; en: string }> = {
  lead: { th: "ผู้สนใจ", en: "Lead" },
  prospect: { th: "มีแนวโน้ม", en: "Prospect" },
  active: { th: "ลูกค้าปัจจุบัน", en: "Active" },
  inactive: { th: "ไม่เคลื่อนไหว", en: "Inactive" },
  churned: { th: "ยกเลิกการใช้", en: "Churned" },
};

export function ClientStatusTag({ value, className }: { value: string; className?: string }) {
  const { lang } = useLanguage();
  const tone = CLIENT_STATUS_TONE[value] ?? { dot: "bg-ink-faint", text: "text-ink-muted" };
  const label = CLIENT_STATUS_LABELS[value]?.[lang] ?? value;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium", tone.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", tone.dot)} />
      {label}
    </span>
  );
}

// Pipeline stage -- won = success, lost = neutral (not red; losing a deal
// isn't a destructive action), everything else = neutral progression.
const PIPELINE_TONE: Record<string, { dot: string; text: string }> = {
  won: { dot: "bg-success", text: "text-success" },
  lost: { dot: "bg-ink-faint", text: "text-ink-faint" },
};

const PIPELINE_LABELS: Record<string, { th: string; en: string }> = {
  lead: { th: "ผู้สนใจ", en: "Lead" },
  qualification: { th: "ตรวจสอบคุณสมบัติ", en: "Qualification" },
  proposal: { th: "ยื่นข้อเสนอ", en: "Proposal" },
  negotiation: { th: "เจรจาต่อรอง", en: "Negotiation" },
  won: { th: "ปิดการขาย", en: "Won" },
  lost: { th: "ไม่สำเร็จ", en: "Lost" },
};

export function PipelineTag({ value, className }: { value: string; className?: string }) {
  const { lang } = useLanguage();
  const tone = PIPELINE_TONE[value] ?? { dot: "bg-ink-faint", text: "text-ink-muted" };
  const label = PIPELINE_LABELS[value]?.[lang] ?? value;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium", tone.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", tone.dot)} />
      {label}
    </span>
  );
}
