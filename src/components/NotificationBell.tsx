import { useMemo, useState } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bell, Clock, FileText, Package, Ship } from "lucide-react";
import { apiClient } from "@/api/client.ts";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import type { JobPart } from "@/api/job-parts.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { hasAnyPermission, PERMISSIONS } from "@/lib/permissions.ts";
import { cn } from "@/lib/utils.ts";

type AlertCategory = "all" | "urgent" | "parts" | "reports";

type OperationalAlert = {
  id: string;
  category: Exclude<AlertCategory, "all">;
  severity: "critical" | "warning" | "info";
  title: string;
  subtitle: string;
  preview?: string;
  to: string;
  icon: typeof Bell;
};

export function NotificationBell() {
  const { lang } = useLanguage();
  const { permissions } = useCurrentUser();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<AlertCategory>("all");

  const canReadInventory = hasAnyPermission(permissions, [
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.WORK_ORDERS_READ,
  ]);
  const { projects, workOrders, dispatches, reports } = useOperationsOverview();

  const { data: allJobParts = [] } = useQuery({
    queryKey: ["job-parts"],
    queryFn: async () => {
      const res = await apiClient.get<JobPart[]>("/job-parts");
      return Array.isArray(res) ? res : [];
    },
    enabled: canReadInventory,
    staleTime: 30_000,
  });

  const alerts = useMemo<OperationalAlert[]>(() => {
    const out: OperationalAlert[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 1. Projects near/past berth departure with unfinished work orders
    for (const p of projects) {
      if (p.status === "completed" || p.status === "cancelled" || !p.berthDepartureDate) continue;
      const dep = new Date(`${p.berthDepartureDate.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(dep.getTime())) continue;
      const daysLeft = Math.round((dep.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 2) {
        const pendingWos = workOrders.filter(
          (w) => w.projectId === p.id && w.status !== "completed" && w.status !== "cancelled",
        );
        if (pendingWos.length > 0) {
          out.push({
            id: `berth-${p.id}`,
            category: "urgent",
            severity: daysLeft < 0 ? "critical" : "warning",
            title:
              daysLeft < 0
                ? lang === "th"
                  ? `${p.vesselName} · เกินกำหนดออกท่า ${Math.abs(daysLeft)} วัน`
                  : `${p.vesselName} · Overdue departure by ${Math.abs(daysLeft)}d`
                : lang === "th"
                  ? `${p.vesselName} · ใกล้ออกท่าใน ${daysLeft} วัน`
                  : `${p.vesselName} · Departing in ${daysLeft}d`,
            subtitle:
              lang === "th"
                ? `โครงการ "${p.name}" ยังมีใบสั่งงานค้าง ${pendingWos.length} รายการ`
                : `Project "${p.name}" still has ${pendingWos.length} open work order(s)`,
            to: `/vessels/${p.vesselId}/projects/${p.id}`,
            icon: Ship,
          });
        }
      }
    }

    // 2. Urgent work orders with no technician assigned/dispatched
    const activeDispatchWoIds = new Set(
      dispatches.filter((d) => d.status !== "cancelled" && d.workOrderId).map((d) => d.workOrderId),
    );
    for (const wo of workOrders) {
      if (wo.status === "completed" || wo.status === "cancelled") continue;
      const hasTech = wo.technicians.length > 0 || Boolean(wo.assignedTo) || activeDispatchWoIds.has(wo.id);
      if (wo.priority === "urgent" && !hasTech) {
        out.push({
          id: `urgent-wo-${wo.id}`,
          category: "urgent",
          severity: "critical",
          title:
            lang === "th"
              ? `งานด่วน #${wo.number} ยังไม่มีช่าง`
              : `Urgent #${wo.number} unassigned`,
          subtitle: `${wo.vesselName} · ${wo.title}`,
          to: `/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`,
          icon: AlertTriangle,
        });
      }
    }

    // 3. Issued job parts not yet marked as used or returned
    const woById = new Map(workOrders.map((w) => [w.id, w]));
    for (const part of allJobParts) {
      const issued = Number(part.quantityIssued) || 0;
      const used = Number(part.quantityUsed) || 0;
      const returned = Number(part.quantityReturned) || 0;
      const pendingReturn = Math.max(0, issued - used - returned);
      if (pendingReturn > 0 && part.status !== "cancelled") {
        const wo = part.workOrderId ? woById.get(part.workOrderId) : undefined;
        out.push({
          id: `part-${part.id}`,
          category: "parts",
          severity: "warning",
          title:
            lang === "th"
              ? `อะไหล่ค้างสรุปใช้/คืน: ${part.partName}`
              : `Unreconciled part: ${part.partName}`,
          subtitle:
            lang === "th"
              ? `คงค้าง ${pendingReturn} ${part.unit}${wo ? ` · #${wo.number}` : ""}`
              : `${pendingReturn} ${part.unit} pending use/return${wo ? ` · #${wo.number}` : ""}`,
          to: wo
            ? `/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}?tab=parts`
            : "/dashboard",
          icon: Package,
        });
      }
    }

    // 4. Technician reports waiting for approval
    for (const rep of reports) {
      if (rep.status === "submitted") {
        const wo = rep.matchedWorkOrder;
        const contextParts = [
          wo ? `#${wo.number} ${wo.title}` : rep.jobCode || null,
          wo?.vesselName || null,
          rep.date ? rep.date.slice(0, 10) : null,
        ].filter(Boolean);
        out.push({
          id: `rep-${rep.id}`,
          category: "reports",
          severity: "info",
          title:
            lang === "th"
              ? `รายงานจาก ${rep.resolvedTechnicianName} รอตรวจอนุมัติ`
              : `Report from ${rep.resolvedTechnicianName} awaiting approval`,
          subtitle: contextParts.join(" · ") || (lang === "th" ? "คลิกเพื่อตรวจสอบรายงาน" : "Click to review report"),
          preview: rep.parsed?.summary || undefined,
          to: wo
            ? `/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}?tab=qc`
            : "/reports",
          icon: FileText,
        });
      }
    }

    return out;
  }, [projects, workOrders, dispatches, allJobParts, reports, lang]);

  const visibleAlerts = useMemo(
    () => (filter === "all" ? alerts : alerts.filter((a) => a.category === filter)),
    [alerts, filter],
  );

  const hasCritical = alerts.some((a) => a.severity === "critical");

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          className="relative flex h-8.5 w-8.5 items-center justify-center rounded-[6px] border border-line-strong bg-canvas text-ink-muted transition-colors duration-150 hover:border-ink-faint hover:bg-surface hover:text-ink cursor-pointer"
          aria-label={lang === "th" ? "การแจ้งเตือนงานค้าง" : "Operational Notifications"}
          title={lang === "th" ? "ศูนย์แจ้งเตือนงานค้าง" : "Operational Alerts"}
        >
          <Bell className="h-4 w-4" />
          {alerts.length > 0 && (
            <span
              className={cn(
                "absolute -right-1.5 -top-1.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold text-white shadow-xs",
                hasCritical ? "bg-[#B91C1C]" : "bg-[#B45309]",
              )}
            >
              {alerts.length > 99 ? "99+" : alerts.length}
            </span>
          )}
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[370px] max-w-[92vw] overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_10px_25px_-5px_rgba(11,31,58,0.16),0_4px_10px_-2px_rgba(11,31,58,0.08)] outline-none"
        >
          <div className="border-b border-line bg-[#0B1F3A] px-4 py-3 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#2DD4BF]" />
                <span className="font-display text-[14px] font-semibold">
                  {lang === "th" ? "ศูนย์แจ้งเตือนงานค้าง" : "Operational Alerts"}
                </span>
              </div>
              <span className="rounded-full bg-white/15 px-2 py-0.5 font-mono text-[11px] font-semibold">
                {alerts.length}
              </span>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1 border-b border-line bg-chrome/60 px-3 py-2">
            {(
              [
                { id: "all", th: "ทั้งหมด", en: "All" },
                { id: "urgent", th: "ด่วน", en: "Urgent" },
                { id: "parts", th: "อะไหล่", en: "Parts" },
                { id: "reports", th: "รายงาน", en: "Reports" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-[6px] px-2.5 py-1 text-[11.5px] font-semibold transition-colors cursor-pointer",
                  filter === tab.id ? "bg-[#0B1F3A] text-white" : "text-ink-muted hover:bg-surface hover:text-ink",
                )}
              >
                {lang === "th" ? tab.th : tab.en}
              </button>
            ))}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-line">
            {visibleAlerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center">
                <Clock className="h-6 w-6 text-emerald-600" />
                <div className="text-[13px] font-semibold text-ink">
                  {lang === "th" ? "ไม่มีรายการแจ้งเตือนค้าง" : "All clear"}
                </div>
                <div className="text-[12px] text-ink-faint">
                  {lang === "th" ? "งานทั้งหมดอยู่ในกำหนดการปกติ" : "Everything is on schedule"}
                </div>
              </div>
            ) : (
              visibleAlerts.map((item) => {
                const Icon = item.icon;
                const badgeCls =
                  item.severity === "critical"
                    ? "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]"
                    : item.severity === "warning"
                      ? "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                      : "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate(item.to);
                    }}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-150 hover:bg-accent-tint/60 cursor-pointer"
                  >
                    <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border", badgeCls)}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold text-ink leading-snug">{item.title}</div>
                      <div className="mt-0.5 truncate text-[11.5px] text-ink-muted">{item.subtitle}</div>
                      {item.preview && (
                        <div className="mt-0.5 truncate text-[11px] text-ink-faint italic">"{item.preview}"</div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
