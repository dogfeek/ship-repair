import { useMemo, useState } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronRight,
  FileText,
  Package,
  Ship,
} from "lucide-react";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import {
  extractWorkOrderNumberFromNote,
  getEffectiveRequestStatus,
  useInventoryRequisitions,
} from "@/api/inventory-requisitions.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { hasAnyPermission, isTechnicianOnlyUser, PERMISSIONS } from "@/lib/permissions.ts";
import { cn } from "@/lib/utils.ts";

type AlertCategory = "all" | "urgent" | "parts" | "reports";

type OperationalAlert = {
  id: string;
  category: Exclude<AlertCategory, "all">;
  severity: "critical" | "warning" | "info";
  tag: string;
  title: string;
  actor?: string;
  context?: string;
  date?: string;
  preview?: string;
  to: string;
  icon: typeof Bell;
};

const SEVERITY_STYLES: Record<
  OperationalAlert["severity"],
  {
    bar: string;
    iconBox: string;
    tag: string;
    rowHover: string;
  }
> = {
  critical: {
    bar: "bg-rose-500",
    iconBox: "bg-rose-50 text-rose-600 border-rose-200",
    tag: "bg-rose-50 text-rose-700 border-rose-200",
    rowHover: "hover:bg-rose-50/40",
  },
  warning: {
    bar: "bg-amber-500",
    iconBox: "bg-amber-50 text-amber-600 border-amber-200",
    tag: "bg-amber-50 text-amber-700 border-amber-200",
    rowHover: "hover:bg-amber-50/40",
  },
  info: {
    bar: "bg-teal-500",
    iconBox: "bg-teal-50 text-teal-700 border-teal-200",
    tag: "bg-teal-50 text-teal-700 border-teal-200",
    rowHover: "hover:bg-teal-50/35",
  },
};

export function NotificationBell() {
  const { lang } = useLanguage();
  const { permissions, roles } = useCurrentUser();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<AlertCategory>("all");

  const isTechOnly = isTechnicianOnlyUser(permissions, roles);
  const canReadOfficeOps =
    !isTechOnly && hasAnyPermission(permissions, [PERMISSIONS.PROJECTS_READ, PERMISSIONS.WORK_ORDERS_READ]);
  const canReadRequisitions =
    !isTechOnly && hasAnyPermission(permissions, [PERMISSIONS.REQUISITIONS_READ]);
  const { projects, workOrders, dispatches, reports } = useOperationsOverview();

  const { data: requisitions = [] } = useInventoryRequisitions({
    enabled: canReadRequisitions,
  });

  const alerts = useMemo<OperationalAlert[]>(() => {
    const out: OperationalAlert[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 1. Projects near/past berth departure with unfinished work orders
    if (canReadOfficeOps) {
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
          const isOverdue = daysLeft < 0;
          out.push({
            id: `berth-${p.id}`,
            category: "urgent",
            severity: isOverdue ? "critical" : "warning",
            tag: isOverdue
              ? lang === "th"
                ? `เกินกำหนด ${Math.abs(daysLeft)} วัน`
                : `Overdue ${Math.abs(daysLeft)}d`
              : lang === "th"
                ? `ออกท่าใน ${daysLeft} วัน`
                : `Due in ${daysLeft}d`,
            title: `${p.vesselName} · ${p.name}`,
            context:
              lang === "th"
                ? `ยังมีใบสั่งงานค้าง ${pendingWos.length} รายการ`
                : `${pendingWos.length} open work order(s) remaining`,
            date: p.berthDepartureDate.slice(0, 10),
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
            tag: lang === "th" ? "ด่วน · ยังไม่มีช่าง" : "Urgent · Unassigned",
            title: `#${wo.number} ${wo.title}`,
            context: wo.vesselName,
            to: `/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`,
            icon: AlertTriangle,
          });
        }
      }
    }

    // 3. Pending warehouse requisitions awaiting approval
    if (canReadRequisitions) {
      const woByNumber = new Map(
        workOrders
          .filter((w) => Boolean(w.number))
          .map((w) => [w.number.trim().toUpperCase(), w]),
      );
      const firstActiveWo = workOrders.find(
        (w) => w.status !== "completed" && w.status !== "cancelled",
      );
      for (const req of requisitions) {
        if (getEffectiveRequestStatus(req) === "pending") {
          const code = `REQ-${req.id.slice(0, 8).toUpperCase()}`;
          const woNum = extractWorkOrderNumberFromNote(req.note);
          const matchedWo = woNum ? woByNumber.get(woNum) : undefined;
          const targetWo = matchedWo ?? firstActiveWo;
          const baseContext =
            lang === "th" ? "รอฝ่ายคลังอนุมัติจ่ายของ" : "Awaiting warehouse approval";
          out.push({
            id: `req-${req.id}`,
            category: "parts",
            severity: "warning",
            tag: lang === "th" ? "รออนุมัติเบิกอะไหล่" : "Parts Approval",
            title: code,
            actor: req.requestedByName || undefined,
            context: matchedWo
              ? `${matchedWo.vesselName} · #${matchedWo.number} · ${baseContext}`
              : baseContext,
            date: req.createdAt ? req.createdAt.slice(0, 10) : undefined,
            to: targetWo
              ? `/vessels/${targetWo.vesselId}/projects/${targetWo.projectId}/work-orders/${targetWo.id}?tab=parts`
              : "/dashboard",
            icon: Package,
          });
        }
      }
    }

    // 4. Technician reports waiting for approval
    for (const rep of reports) {
      if (rep.status === "submitted") {
        const wo = rep.matchedWorkOrder;
        const woTitle = wo
          ? `#${wo.number} ${wo.title}`
          : rep.jobCode || (lang === "th" ? "รายงานภาคสนาม" : "Field Report");
        out.push({
          id: `rep-${rep.id}`,
          category: "reports",
          severity: "info",
          tag: lang === "th" ? "รอตรวจรายงาน" : "Report Review",
          title: woTitle,
          actor: rep.resolvedTechnicianName,
          context: wo?.vesselName || undefined,
          date: rep.date ? rep.date.slice(0, 10) : undefined,
          preview: rep.parsed?.summary || undefined,
          to: !isTechOnly && wo
            ? `/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}?tab=qc`
            : `/reports/${rep.id}`,
          icon: FileText,
        });
      }
    }

    return out;
  }, [canReadOfficeOps, canReadRequisitions, isTechOnly, projects, workOrders, dispatches, requisitions, reports, lang]);

  const urgentCount = useMemo(() => alerts.filter((a) => a.category === "urgent").length, [alerts]);
  const partsCount = useMemo(() => alerts.filter((a) => a.category === "parts").length, [alerts]);
  const reportsCount = useMemo(() => alerts.filter((a) => a.category === "reports").length, [alerts]);
  const criticalCount = useMemo(() => alerts.filter((a) => a.severity === "critical").length, [alerts]);

  const visibleAlerts = useMemo(
    () => (filter === "all" ? alerts : alerts.filter((a) => a.category === filter)),
    [alerts, filter],
  );

  const hasAlerts = alerts.length > 0;

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          className={cn(
            "relative flex h-8.5 w-8.5 items-center justify-center rounded-[8px] border transition-all duration-150 cursor-pointer",
            hasAlerts
              ? open
                ? "border-rose-300 bg-rose-100/80 text-rose-700 shadow-[0_0_0_2px_rgba(244,63,94,0.14)]"
                : "border-rose-200 bg-rose-50/80 text-rose-600 shadow-[0_0_0_2px_rgba(244,63,94,0.10)] hover:border-rose-300 hover:bg-rose-100/80"
              : "border-line-strong bg-canvas text-ink-muted hover:border-ink-faint hover:bg-surface hover:text-ink",
          )}
          aria-label={lang === "th" ? "การแจ้งเตือนงานค้าง" : "Operational Notifications"}
          title={lang === "th" ? "ศูนย์แจ้งเตือนงานค้าง" : "Operational Alerts"}
        >
          <motion.span
            className="inline-flex origin-top"
            animate={
              hasAlerts && !open
                ? { rotate: [0, -14, 14, -10, 10, 0] }
                : { rotate: 0 }
            }
            transition={
              hasAlerts && !open
                ? { duration: 0.7, repeat: Infinity, repeatDelay: 4.5, ease: "easeInOut" }
                : { duration: 0.15 }
            }
          >
            <Bell className="h-4 w-4" />
          </motion.span>
          {hasAlerts && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-gradient-to-tr from-rose-600 to-red-500 px-1 font-mono text-[10px] font-bold text-white ring-2 ring-surface shadow-sm">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500/60" />
              <span className="relative">{alerts.length > 99 ? "99+" : alerts.length}</span>
            </span>
          )}
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[410px] max-w-[94vw] overflow-hidden rounded-[12px] border border-line bg-surface shadow-[0_14px_34px_-6px_rgba(11,31,58,0.22),0_4px_12px_-2px_rgba(11,31,58,0.1)] outline-none"
        >
          {/* Marine Header */}
          <div className="bg-gradient-to-r from-[#0B1F3A] via-[#102A4C] to-[#133A5E] px-4 py-3 text-white">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <Bell className="h-4 w-4 text-[#2DD4BF]" />
                </span>
                <div>
                  <div className="font-display text-[14px] font-semibold leading-tight">
                    {lang === "th" ? "ศูนย์แจ้งเตือนงานค้าง" : "Operational Alerts"}
                  </div>
                  <div className="text-[11px] text-white/70">
                    {alerts.length === 0
                      ? lang === "th"
                        ? "ทุกระบบปกติ ไม่มีรายการค้าง"
                        : "All clear · nothing pending"
                      : criticalCount > 0
                        ? lang === "th"
                          ? `เร่งด่วน ${criticalCount} · รอตรวจสอบ ${alerts.length - criticalCount} รายการ`
                          : `${criticalCount} critical · ${alerts.length - criticalCount} pending review`
                        : lang === "th"
                          ? `มี ${alerts.length} รายการรอตรวจสอบ`
                          : `${alerts.length} item${alerts.length === 1 ? "" : "s"} awaiting review`}
                  </div>
                </div>
              </div>

              <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#2DD4BF] ring-1 ring-white/10">
                {alerts.length}
              </span>
            </div>
          </div>

          {/* Segmented Filter Tabs */}
          <div className="border-b border-line bg-chrome/50 px-3 py-2">
            <SegmentedControl
              size="sm"
              ariaLabel={lang === "th" ? "กรองประเภทการแจ้งเตือน" : "Filter alert category"}
              value={filter}
              onChange={setFilter}
              className="w-full justify-between"
              options={[
                { value: "all", label: lang === "th" ? "ทั้งหมด" : "All", count: alerts.length },
                { value: "urgent", label: lang === "th" ? "ด่วน" : "Urgent", count: urgentCount },
                { value: "parts", label: lang === "th" ? "อะไหล่" : "Parts", count: partsCount },
                { value: "reports", label: lang === "th" ? "รายงาน" : "Reports", count: reportsCount },
              ]}
            />
          </div>

          {/* Alerts Feed */}
          <div className="max-h-[340px] overflow-y-auto divide-y divide-line/80">
            {visibleAlerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div className="text-[13px] font-semibold text-ink">
                  {lang === "th" ? "ไม่มีรายการแจ้งเตือนในหมวดนี้" : "All clear"}
                </div>
                <div className="text-[11.5px] text-ink-faint">
                  {lang === "th" ? "งานทั้งหมดอยู่ในกำหนดการปกติ" : "Everything is on schedule"}
                </div>
              </div>
            ) : (
              visibleAlerts.map((item) => {
                const Icon = item.icon;
                const sev = SEVERITY_STYLES[item.severity];
                const metaParts = [item.actor, item.context].filter(Boolean);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate(item.to);
                    }}
                    className={cn(
                      "group relative flex w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-150 cursor-pointer",
                      sev.rowHover,
                    )}
                  >
                    <span className={cn("absolute bottom-0 left-0 top-0 w-[3px]", sev.bar)} />

                    <span
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        sev.iconBox,
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2 py-0.2 text-[10px] font-semibold",
                            sev.tag,
                          )}
                        >
                          {item.tag}
                        </span>
                        {item.date && (
                          <span className="shrink-0 font-mono text-[10.5px] text-ink-faint">
                            {item.date}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 truncate text-[13px] font-semibold text-ink leading-snug">
                        {item.title}
                      </div>

                      {metaParts.length > 0 && (
                        <div className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                          {metaParts.join(" · ")}
                        </div>
                      )}

                      {item.preview && (
                        <div className="mt-1.5 truncate rounded bg-chrome/70 px-2 py-1 text-[11px] text-ink-muted">
                          "{item.preview}"
                        </div>
                      )}
                    </div>

                    <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-ink-faint transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-ink" />
                  </button>
                );
              })
            )}
          </div>

          {/* Quick Footer */}
          {reportsCount > 0 && (
            <div className="flex items-center justify-between border-t border-line bg-chrome/40 px-4 py-2 text-[11.5px]">
              <span className="text-ink-muted">
                {lang === "th"
                  ? `มีรายงานช่างรอตรวจ ${reportsCount} ฉบับ`
                  : `${reportsCount} field report${reportsCount === 1 ? "" : "s"} awaiting review`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate("/reports");
                }}
                className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline cursor-pointer"
              >
                <span>{lang === "th" ? "ไปหน้ารายงาน" : "View Reports"}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
