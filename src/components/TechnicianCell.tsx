import { User } from "lucide-react";
import { useLanguage } from "@/contexts/language.tsx";
import type { ProjectWorkOrder } from "@/api/project-work-orders.ts";

// Read-only display of technicians assigned to this work order.
// Technician assignment & scheduling is managed via the Dispatch Drawer with Job Codes.
export function TechnicianCell({
  workOrder,
}: {
  projectId?: string;
  workOrder: ProjectWorkOrder;
}) {
  const { lang } = useLanguage();

  if (!workOrder.technicians || workOrder.technicians.length === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] text-ink-faint italic py-1">
        <span>{lang === "th" ? "ยังไม่ได้จ่ายงาน" : "Unassigned"}</span>
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 py-1">
      {workOrder.technicians.map((t) => (
        <span
          key={t.id}
          className="inline-flex items-center gap-1 rounded-(--radius-sm) bg-surface px-2 py-0.5 text-[12px] font-medium text-ink border border-line/80 shadow-2xs"
          title={t.name}
        >
          <User className="h-3 w-3 text-accent shrink-0" />
          <span>{t.name}</span>
        </span>
      ))}
    </div>
  );
}
