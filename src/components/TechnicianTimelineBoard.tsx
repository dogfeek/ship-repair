import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, Calendar, Check, ChevronLeft, ChevronRight, ClipboardList, Clock, Eye, EyeOff, GripVertical, LayoutList, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { isTechnicianOnlyUser } from "@/lib/permissions.ts";
import type { TeamMember } from "@/api/team-members.ts";
import {
  DISPATCH_LOCATIONS,
  WORKING_HOURS,
  getAvailableTimeRanges,
  getTechnicianDayDispatches,
  type TechnicianDispatch,
} from "@/api/technician-dispatches.ts";
import type { OverviewReport, OverviewWorkOrder } from "@/api/operations-overview.ts";
import type { WorkSession } from "@/api/work-sessions.ts";
import {
  formatLeaveSummary,
  getLeaveOnDate,
  getLeavesOnDate,
  isFullDayLeaveOnDate,
  type LeaveRequest,
} from "@/api/leave-requests.ts";
import { cn } from "@/lib/utils.ts";

const STANDARD_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16];
const FULL_DAY_HOURS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toBangkokDateTime(value?: string | null): { date: string; time: string } | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

function addDays(ymd: string, delta: number): string {
  const d = new Date(`${ymd}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return toYmd(d);
}

function getMondayOfWeek(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00`);
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toYmd(d);
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || "08:00").split(":").map(Number);
  return (Number.isFinite(h) ? h : 8) * 60 + (Number.isFinite(m) ? m : 0);
}

function getBlockStyle(status: TechnicianDispatch["status"]): string {
  switch (status) {
    case "in_progress":
      return "border-[#93C5FD] border-l-[3px] border-l-[#2563EB] bg-[#EFF6FF] text-[#1E40AF] hover:border-[#2563EB]";
    case "completed":
      return "border-[#A7F3D0] border-l-[3px] border-l-[#10B981] bg-[#ECFDF5]/85 text-[#065F46] opacity-80 hover:opacity-100 hover:border-[#10B981]";
    case "cancelled":
      return "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] opacity-60";
    case "scheduled":
    default:
      return "border-[#FCD34D] border-l-[3px] border-l-[#F59E0B] bg-[#FFFBEB] text-[#92400E] hover:border-[#F59E0B]";
  }
}

export function TechnicianTimelineBoard({
  technicians,
  dispatches,
  workOrders,
  reports = [],
  workSessions = [],
  leaveRequests = [],
  onSelectTechnician,
  onInspectWorkOrder,
  onDropDispatch,
  canDispatch = false,
}: {
  technicians: TeamMember[];
  dispatches: TechnicianDispatch[];
  workOrders: OverviewWorkOrder[];
  reports?: OverviewReport[];
  workSessions?: WorkSession[];
  leaveRequests?: LeaveRequest[];
  onSelectTechnician: (tech: TeamMember) => void;
  onInspectWorkOrder?: (wo: OverviewWorkOrder, tech?: TeamMember) => void;
  onDropDispatch?: (payload: {
    wo: OverviewWorkOrder;
    tech: TeamMember;
    date: string;
    startTime: string;
    endTime: string;
  }) => void;
  canDispatch?: boolean;
}) {
  const { lang } = useLanguage();
  const { permissions, roles } = useCurrentUser();
  const isTechOnly = isTechnicianOnlyUser(permissions, roles);
  const navigate = useNavigate();
  const todayStr = toYmd(new Date());

  const [mode, setMode] = useState<"day" | "week">("week");
  const [anchorDate, setAnchorDate] = useState<string>(todayStr);
  const [showCompleted, setShowCompleted] = useState(true);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueFilter, setQueueFilter] = useState<"unassigned" | "all" | "urgent">("unassigned");
  const [draggedWoId, setDraggedWoId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ techId: string; date: string } | null>(null);

  const workOrderMap = useMemo(() => {
    const map = new Map<string, OverviewWorkOrder>();
    for (const wo of workOrders) {
      map.set(wo.id, wo);
    }
    return map;
  }, [workOrders]);

  const draggedWo = useMemo(
    () => (draggedWoId ? workOrderMap.get(draggedWoId) ?? null : null),
    [draggedWoId, workOrderMap],
  );

  const weekDates = useMemo(() => {
    const mon = getMondayOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  }, [anchorDate]);

  const mergedDispatches = useMemo(() => {
    const completedReportStatuses = new Set(["submitted", "approved", "invoiced"]);
    const usableReports = reports.filter((r) => completedReportStatuses.has(r.status));
    const matchedReportIds = new Set<string>();
    const workSessionById = new Map(workSessions.map((session) => [session.id.toLowerCase(), session]));

    const scheduledDispatches = dispatches.filter((d) => d.status !== "cancelled");
    const baseDispatches = scheduledDispatches.map((d) => {
      const matched = usableReports.find((r) => {
        if (matchedReportIds.has(r.id)) return false;
        if (!r.technicianId || r.technicianId !== d.technicianId) return false;
        const reportSession = r.workSessionId ? workSessionById.get(r.workSessionId.toLowerCase()) : undefined;
        const reportScheduledJobId = r.scheduledJobId || reportSession?.scheduledJobId;
        if (reportScheduledJobId || d.scheduledJobId) {
          return Boolean(
            reportScheduledJobId &&
              d.scheduledJobId &&
              reportScheduledJobId.toLowerCase() === d.scheduledJobId.toLowerCase(),
          );
        }
        const rDate = (r.date || r.createdAt || "").slice(0, 10);
        if (rDate !== d.date) return false;
        const matchesWo = Boolean(
          d.workOrderId && (r.workOrderId === d.workOrderId || r.matchedWorkOrder?.id === d.workOrderId),
        );
        const matchesJobCode = Boolean(d.scheduledJobNumber && r.jobCode === d.scheduledJobNumber);
        if (!matchesWo && !matchesJobCode) return false;

        const matchingDispatches = scheduledDispatches.filter((candidate) => {
          if (candidate.technicianId !== r.technicianId || candidate.date !== rDate) return false;
          const candidateMatchesWo = Boolean(
            candidate.workOrderId &&
              (r.workOrderId === candidate.workOrderId || r.matchedWorkOrder?.id === candidate.workOrderId),
          );
          const candidateMatchesJobCode = Boolean(
            candidate.scheduledJobNumber && r.jobCode === candidate.scheduledJobNumber,
          );
          return candidateMatchesWo || candidateMatchesJobCode;
        });
        return matchingDispatches.length === 1 && matchingDispatches[0].id === d.id;
      });

      if (matched) {
        matchedReportIds.add(matched.id);
      }
      return d;
    });

    for (const r of usableReports) {
      if (matchedReportIds.has(r.id) || !r.technicianId) continue;
      const session = r.workSessionId ? workSessionById.get(r.workSessionId.toLowerCase()) : undefined;
      const checkoutStatus = session?.jobStatusAtCheckout;
      if (checkoutStatus !== "in_progress" && checkoutStatus !== "completed") continue;
      const startTimestamp = session?.startedAt || session?.checkInAt;
      const endTimestamp = session?.checkOutAt;
      const actualStart = toBangkokDateTime(startTimestamp);
      const actualEnd = toBangkokDateTime(endTimestamp);
      if (!startTimestamp || !endTimestamp || !actualStart || !actualEnd || actualStart.date !== actualEnd.date) continue;
      const actualDuration = (new Date(endTimestamp).getTime() - new Date(startTimestamp).getTime()) / 3_600_000;
      const hours = r.hoursWorked ?? actualDuration;
      if (!Number.isFinite(hours) || hours <= 0) continue;
      const woId = r.workOrderId || r.matchedWorkOrder?.id || "";
      const code = r.jobCode || r.matchedWorkOrder?.number;
      if (!code) continue;
      baseDispatches.push({
        id: `report-${r.id}`,
        jobCode: code,
        scheduledJobNumber: r.jobCode || r.matchedWorkOrder?.number || undefined,
        workOrderId: woId,
        workOrderNumber: r.matchedWorkOrder?.number,
        workOrderTitle: r.matchedWorkOrder?.title,
        projectId: r.projectId || r.matchedWorkOrder?.projectId || "",
        vesselId: r.matchedWorkOrder?.vesselId,
        vesselName: r.matchedWorkOrder?.vesselName,
        technicianId: r.technicianId,
        technicianName: r.resolvedTechnicianName,
        date: actualStart.date,
        startTime: actualStart.time,
        endTime: actualEnd.time,
        hours,
        slotType: "custom",
        role: "",
        location: undefined,
        taskDescription: r.parsed?.summary || r.workDescription || "",
        status: checkoutStatus,
        createdAt: r.createdAt || endTimestamp,
      });
    }

    return baseDispatches;
  }, [dispatches, reports, workSessions]);

  const activeDispatches = useMemo(
    () => mergedDispatches.filter((d) => showCompleted || d.status !== "completed"),
    [mergedDispatches, showCompleted],
  );

  const handleOpenDispatch = (d: TechnicianDispatch, tech: TeamMember) => {
    const wo = d.workOrderId ? workOrderMap.get(d.workOrderId) : undefined;
    if (wo) {
      if (onInspectWorkOrder) {
        onInspectWorkOrder(wo, tech);
      } else {
        navigate(`/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`);
      }
      return;
    }
    onSelectTechnician(tech);
  };

  const activeWoDispatchIds = useMemo(
    () => new Set(mergedDispatches.filter((d) => d.workOrderId).map((d) => d.workOrderId)),
    [mergedDispatches],
  );

  const queueWorkOrders = useMemo(() => {
    return workOrders
      .filter((wo) => wo.status !== "completed" && wo.status !== "cancelled")
      .filter((wo) => {
        if (queueFilter === "urgent") return wo.priority === "urgent" || wo.priority === "high";
        if (queueFilter === "unassigned") {
          return wo.technicians.length === 0 && !wo.assignedTo && !activeWoDispatchIds.has(wo.id);
        }
        return true;
      })
      .sort((a, b) => {
        const rank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
        return (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9);
      });
  }, [workOrders, queueFilter, activeWoDispatchIds]);

  const realDispatches = useMemo(
    () => dispatches.filter((d) => d.status !== "cancelled"),
    [dispatches],
  );

  const evaluateDropSlot = (wo: OverviewWorkOrder, tech: TeamMember, ymd: string) => {
    if (!tech.isActive) {
      return { status: "inactive" as const, freeSlot: null, bookedCount: 0 };
    }
    if (isFullDayLeaveOnDate(leaveRequests, tech.id, ymd)) {
      return { status: "on_leave" as const, freeSlot: null, bookedCount: 0 };
    }
    const woMin = wo.scheduleStart?.slice(0, 10) || "";
    const woMax = wo.scheduleEnd?.slice(0, 10) || "";
    if ((woMin && ymd < woMin) || (woMax && ymd > woMax)) {
      return { status: "out_of_range" as const, freeSlot: null, bookedCount: 0 };
    }
    const booked = getTechnicianDayDispatches({
      technicianId: tech.id,
      date: ymd,
      dispatches: realDispatches,
    });
    const leavesToday = getLeavesOnDate(leaveRequests, tech.id, ymd);
    const hasAmLeave = leavesToday.some((l) => l.dayOption === "half_morning");
    const hasPmLeave = leavesToday.some((l) => l.dayOption === "half_afternoon");
    if (hasAmLeave || hasPmLeave) {
      const openHalf = hasAmLeave
        ? { startTime: WORKING_HOURS.AFTERNOON_START, endTime: WORKING_HOURS.AFTERNOON_END }
        : { startTime: WORKING_HOURS.MORNING_START, endTime: WORKING_HOURS.MORNING_END };
      const halfFreeSlots = getAvailableTimeRanges({
        technicianId: tech.id,
        date: ymd,
        dispatches: realDispatches,
      })
        .filter((s) => s.startTime < openHalf.endTime && s.endTime > openHalf.startTime)
        .map((s) => ({
          startTime: s.startTime > openHalf.startTime ? s.startTime : openHalf.startTime,
          endTime: s.endTime < openHalf.endTime ? s.endTime : openHalf.endTime,
        }))
        .filter((s) => s.startTime < s.endTime);
      if (halfFreeSlots.length === 0) {
        return {
          status: "full_with_leave" as const,
          freeSlot: null,
          bookedCount: booked.length,
        };
      }
      return { status: "partial" as const, freeSlot: halfFreeSlots[0], bookedCount: booked.length };
    }
    const dayFreeSlots = getAvailableTimeRanges({
      technicianId: tech.id,
      date: ymd,
      dispatches: realDispatches,
    });
    if (dayFreeSlots.length > 0) {
      if (booked.length === 0) {
        return {
          status: "free" as const,
          freeSlot: { startTime: WORKING_HOURS.START, endTime: WORKING_HOURS.END },
          bookedCount: 0,
        };
      }
      return { status: "partial" as const, freeSlot: dayFreeSlots[0], bookedCount: booked.length };
    }

    const fullDayFreeSlots = getAvailableTimeRanges({
      technicianId: tech.id,
      date: ymd,
      dispatches: realDispatches,
      dayStart: "00:00",
      dayEnd: "24:00",
    });
    if (fullDayFreeSlots.length > 0) {
      return { status: "partial" as const, freeSlot: fullDayFreeSlots[0], bookedCount: booked.length };
    }
    return { status: "full" as const, freeSlot: null, bookedCount: booked.length };
  };

  const handleCellDrop = (tech: TeamMember, ymd: string) => {
    setDropTarget(null);
    const wo = draggedWo;
    setDraggedWoId(null);
    if (!wo || !onDropDispatch) return;

    const evalRes = evaluateDropSlot(wo, tech, ymd);
    if (evalRes.status === "inactive") {
      toast.error(
        lang === "th"
          ? `${tech.name} ไม่พร้อมปฏิบัติงาน (Inactive)`
          : `${tech.name} is inactive and cannot be dispatched`,
      );
      return;
    }
    if (evalRes.status === "on_leave") {
      toast.error(
        lang === "th"
          ? `${tech.name} ลางานในวันที่ ${ymd}`
          : `${tech.name} is on approved leave on ${ymd}`,
      );
      return;
    }
    if (evalRes.status === "out_of_range") {
      const startLabel = wo.scheduleStart?.slice(0, 10) || "—";
      const endLabel = wo.scheduleEnd?.slice(0, 10) || "—";
      toast.error(
        lang === "th"
          ? `วันที่ ${ymd} อยู่นอกช่วงใบสั่งงาน #${wo.number} (${startLabel} → ${endLabel})`
          : `${ymd} is outside Work Order #${wo.number} schedule (${startLabel} → ${endLabel})`,
      );
      return;
    }
    if (evalRes.status === "full_with_leave") {
      toast.error(
        lang === "th"
          ? `${tech.name} ลางานครึ่งวันและมีคิวงานเต็มช่วงเวลาที่เหลือในวันที่ ${ymd}`
          : `${tech.name} is on half-day leave and already booked for the remaining shift on ${ymd}`,
      );
      return;
    }
    if (evalRes.status === "full" || !evalRes.freeSlot) {
      toast.error(
        lang === "th"
          ? `${tech.name} คิวเต็มครบ 24 ชม. แล้วในวันที่ ${ymd} (00:00–24:00)`
          : `${tech.name} is fully booked on ${ymd} (00:00–24:00)`,
      );
      return;
    }

    onDropDispatch({
      wo,
      tech,
      date: ymd,
      startTime: evalRes.freeSlot.startTime,
      endTime: evalRes.freeSlot.endTime,
    });
  };

  const resolveLocation = (loc?: string) => {
    if (!loc) return "";
    return DISPATCH_LOCATIONS.find((l) => l.value === loc)?.[lang] ?? loc;
  };

  const dayHasOffHours = useMemo(() => {
    return activeDispatches.some(
      (d) =>
        d.date === anchorDate &&
        (hhmmToMinutes(d.startTime) < 8 * 60 || hhmmToMinutes(d.endTime) > 17 * 60),
    );
  }, [activeDispatches, anchorDate]);

  const dayStartHour = dayHasOffHours ? 0 : 8;
  const dayEndHour = dayHasOffHours ? 24 : 17;
  const dayTotalMinutes = (dayEndHour - dayStartHour) * 60;
  const dayHourCols = dayHasOffHours ? FULL_DAY_HOURS : STANDARD_HOURS;

  const dayHeaderLabel = useMemo(() => {
    const locale = lang === "th" ? "th-TH" : "en-US";
    if (mode === "day") {
      return new Date(`${anchorDate}T00:00:00`).toLocaleDateString(locale, {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
    const startObj = new Date(`${weekDates[0]}T00:00:00`);
    const endObj = new Date(`${weekDates[6]}T00:00:00`);
    const startStr = startObj.toLocaleDateString(locale, { day: "numeric", month: "short" });
    const endStr = endObj.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
    return `${startStr} – ${endStr}`;
  }, [mode, anchorDate, weekDates, lang]);

  return (
    <div className="flex flex-col lg:flex-row gap-4 items-start">
      {/* Left 300px Unassigned Work Orders Queue (Jobber + ServiceTitan Hybrid) */}
      {queueOpen ? (
        <aside className="w-full lg:w-[300px] shrink-0 overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_1px_2px_0_rgba(11,31,58,0.05)]">
          <div className="flex items-center justify-between gap-2 border-b border-line bg-[#0B1F3A] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2 min-w-0">
              <ClipboardList className="h-4 w-4 text-[#2DD4BF] shrink-0" />
              <span className="font-display text-[13.5px] font-semibold truncate">
                {lang === "th" ? "คิวใบสั่งงาน" : "Work Order Queue"}
              </span>
              <span className="rounded-full bg-white/15 px-1.5 py-0.2 font-mono text-[11px] font-semibold">
                {queueWorkOrders.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setQueueOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-[4px] text-white/70 hover:bg-white/15 hover:text-white cursor-pointer"
              title={lang === "th" ? "ย่อคิวงาน" : "Collapse queue"}
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 border-b border-line bg-chrome/60 px-2.5 py-2">
            {(
              [
                { id: "unassigned", th: "ไม่มีช่าง", en: "Unassigned" },
                { id: "urgent", th: "ด่วน", en: "Urgent" },
                { id: "all", th: "ทั้งหมด", en: "All" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setQueueFilter(pill.id)}
                className={cn(
                  "flex-1 rounded-[4px] px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                  queueFilter === pill.id ? "bg-[#0B1F3A] text-white" : "text-ink-muted hover:bg-surface hover:text-ink",
                )}
              >
                {lang === "th" ? pill.th : pill.en}
              </button>
            ))}
          </div>

          <div className="border-b border-line bg-accent-tint/50 px-3 py-1.5 text-[11px] text-accent font-medium">
            {canDispatch
              ? lang === "th"
                ? "ลากไปวางบนช่องวันของช่างเพื่อจ่ายงาน หรือคลิกเปิดใบงาน"
                : "Drag onto a technician's day cell to dispatch, or click to open"
              : lang === "th"
                ? "คลิกที่ใบสั่งงานเพื่อเปิดหน้าใบงานและมอบหมายช่าง"
                : "Click a work order to open it and assign technicians"}
          </div>

          <div className="max-h-[540px] overflow-y-auto p-2.5 space-y-2">
            {queueWorkOrders.length === 0 ? (
              <div className="rounded-[6px] border border-dashed border-line px-3 py-8 text-center text-[12px] text-ink-faint">
                {lang === "th" ? "ไม่มีใบสั่งงานค้างในหมวดนี้" : "No work orders in this queue"}
              </div>
            ) : (
              queueWorkOrders.map((wo) => {
                const isDragging = draggedWoId === wo.id;
                const prioBadge =
                  wo.priority === "urgent"
                    ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                    : wo.priority === "high"
                      ? "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]";

                return (
                  <div
                    key={wo.id}
                    draggable={Boolean(canDispatch)}
                    onDragStart={() => setDraggedWoId(wo.id)}
                    onDragEnd={() => {
                      setDraggedWoId(null);
                      setDropTarget(null);
                    }}
                    onClick={() => {
                      if (!isTechOnly) {
                        navigate(`/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`);
                      } else {
                        onInspectWorkOrder?.(wo);
                      }
                    }}
                    className={cn(
                      "group rounded-[6px] border border-line bg-surface p-2.5 transition-all duration-150 cursor-pointer hover:border-[#0D9488] hover:bg-accent-tint/40",
                      canDispatch && "active:cursor-grabbing",
                      isDragging && "scale-[1.02] border-[#0D9488] shadow-[0_10px_25px_-5px_rgba(11,31,58,0.16)] opacity-85",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-accent">
                        {canDispatch && <GripVertical className="h-3.5 w-3.5 text-ink-faint group-hover:text-accent" />}
                        #{wo.number}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={cn("rounded-full border px-1.5 py-0.2 text-[10px] font-semibold uppercase", prioBadge)}>
                          {wo.priority}
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-ink-faint group-hover:text-accent transition-colors shrink-0" />
                      </div>
                    </div>
                    <div className="mt-1 text-[12.5px] font-semibold text-ink line-clamp-1">{wo.title}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-ink-faint">
                      <span className="truncate">{wo.vesselName}</span>
                      <span className="font-mono shrink-0">{wo.scheduleStart?.slice(5, 10)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      ) : (
        <button
          type="button"
          onClick={() => setQueueOpen(true)}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-line-strong bg-surface px-3 text-[12.5px] font-semibold text-ink hover:bg-chrome/60 cursor-pointer shadow-[0_1px_2px_0_rgba(11,31,58,0.05)]"
          title={lang === "th" ? "เปิดคิวใบสั่งงาน" : "Show work order queue"}
        >
          <PanelLeftOpen className="h-4 w-4 text-accent" />
          <span>{lang === "th" ? `คิวงาน (${queueWorkOrders.length})` : `Queue (${queueWorkOrders.length})`}</span>
        </button>
      )}

      {/* Main Timeline Container */}
      <div className="min-w-0 flex-1 w-full overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_1px_2px_0_rgba(11,31,58,0.05)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-chrome/60 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Day / Week Segmented Switch */}
          <div className="inline-flex h-9 items-center rounded-[6px] border border-line-strong bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setMode("day")}
              className={cn(
                "inline-flex h-full items-center gap-1.5 rounded-[4px] px-3 text-[12.5px] font-semibold transition-colors cursor-pointer",
                mode === "day" ? "bg-[#0B1F3A] text-white" : "text-ink-muted hover:text-ink",
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{lang === "th" ? "รายวัน" : "Day"}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("week")}
              className={cn(
                "inline-flex h-full items-center gap-1.5 rounded-[4px] px-3 text-[12.5px] font-semibold transition-colors cursor-pointer",
                mode === "week" ? "bg-[#0B1F3A] text-white" : "text-ink-muted hover:text-ink",
              )}
            >
              <LayoutList className="h-3.5 w-3.5" />
              <span>{lang === "th" ? "รายสัปดาห์" : "Week"}</span>
            </button>
          </div>

          {/* Connected < | Today | > Stepper */}
          <div className="inline-flex h-9 items-center overflow-hidden rounded-[6px] border border-line-strong bg-surface divide-x divide-line">
            <button
              type="button"
              onClick={() => setAnchorDate((d) => addDays(d, mode === "day" ? -1 : -7))}
              aria-label={lang === "th" ? "ก่อนหน้า" : "Previous"}
              className="flex h-full w-8.5 items-center justify-center text-ink-muted transition-colors hover:bg-chrome/60 hover:text-ink cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(todayStr)}
              className={cn(
                "h-full px-3 text-[12.5px] font-semibold transition-colors cursor-pointer",
                anchorDate === todayStr
                  ? "bg-accent-tint text-accent"
                  : "text-ink hover:bg-chrome/60",
              )}
            >
              {lang === "th" ? "วันนี้" : "Today"}
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate((d) => addDays(d, mode === "day" ? 1 : 7))}
              aria-label={lang === "th" ? "ถัดไป" : "Next"}
              className="flex h-full w-8.5 items-center justify-center text-ink-muted transition-colors hover:bg-chrome/60 hover:text-ink cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Friendly Date Range Label + Quick Date Jump */}
          <label className="relative inline-flex h-9 items-center gap-2 rounded-[6px] border border-line bg-surface px-3 text-[13px] font-semibold text-ink cursor-pointer hover:border-line-strong transition-colors">
            <Calendar className="h-3.5 w-3.5 text-accent shrink-0" />
            <span>{dayHeaderLabel}</span>
            <input
              type="date"
              value={anchorDate}
              onChange={(e) => {
                if (e.target.value) setAnchorDate(e.target.value);
              }}
              aria-label={lang === "th" ? "เลือกวันที่" : "Jump to date"}
              className="absolute inset-0 h-full w-full opacity-0 cursor-pointer"
            />
          </label>
        </div>

        {/* Legend + Show/Hide Completed Toggle */}
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-semibold">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[#92400E]">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
            {lang === "th" ? "ตามกำหนด" : "Scheduled"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 text-[#1E40AF]">
            <span className="relative flex h-2 w-2 items-center justify-center">
              <span className="live-dot-pulse absolute inset-0 rounded-full bg-[#2563EB]" />
              <span className="relative h-2 w-2 rounded-full bg-[#2563EB]" />
            </span>
            {lang === "th" ? "กำลังทำ" : "In Progress"}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[#065F46]">
            <Check className="h-3 w-3 text-[#10B981]" />
            {lang === "th" ? "เสร็จสิ้น" : "Completed"}
          </span>

          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className={cn(
              "ml-1 inline-flex h-7 items-center gap-1.5 rounded-[6px] border px-2.5 text-[11.5px] font-semibold transition-colors cursor-pointer",
              showCompleted
                ? "border-line-strong bg-surface text-ink hover:bg-chrome/60"
                : "border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]",
            )}
            title={lang === "th" ? "เปิด/ปิดการแสดงงานที่เสร็จแล้ว" : "Toggle completed shifts"}
          >
            {showCompleted ? <Eye className="h-3.5 w-3.5 text-ink-muted" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>
              {showCompleted
                ? (lang === "th" ? "ซ่อนงานเสร็จ" : "Hide Completed")
                : (lang === "th" ? "แสดงงานเสร็จ" : "Show Completed")}
            </span>
          </button>
        </div>
      </div>

      {/* Day Timeline View */}
      {mode === "day" ? (
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Hour Header */}
            <div className="grid grid-cols-[220px_1fr] border-b border-line bg-chrome">
              <div className="px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted border-r border-line">
                {lang === "th" ? "ช่างเทคนิค" : "Technician"}
              </div>
              <div className={cn("grid", dayHasOffHours ? "grid-cols-12" : "grid-cols-9")}>
                {dayHourCols.map((h) => (
                  <div
                    key={h}
                    className={cn(
                      "px-2 py-2.5 text-center font-mono text-[11px] font-semibold text-ink-muted border-r border-line/60 last:border-r-0",
                      h === 12 && "bg-slate-200/45 text-ink-faint",
                    )}
                  >
                    {String(h).padStart(2, "0")}:00
                  </div>
                ))}
              </div>
            </div>

            {/* Technician Rows */}
            <div className="divide-y divide-line">
              {technicians.map((tech) => {
                const dayItems = activeDispatches.filter(
                  (d) => d.technicianId === tech.id && d.date === anchorDate,
                );
                const totalHours = Math.round(dayItems.reduce((acc, d) => acc + d.hours, 0) * 10) / 10;
                const isBusy = dayItems.some((d) => d.status === "in_progress" || d.status === "scheduled");
                const isDayHover = Boolean(
                  draggedWo && canDispatch && dropTarget?.techId === tech.id && dropTarget?.date === anchorDate,
                );
                const dayEval = isDayHover && draggedWo ? evaluateDropSlot(draggedWo, tech, anchorDate) : null;

                return (
                  <div
                    key={tech.id}
                    onDragOver={(e) => {
                      if (!draggedWo || !canDispatch) return;
                      e.preventDefault();
                      if (dropTarget?.techId !== tech.id || dropTarget?.date !== anchorDate) {
                        setDropTarget({ techId: tech.id, date: anchorDate });
                      }
                    }}
                    onDragLeave={(e) => {
                      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                      if (dropTarget?.techId === tech.id && dropTarget?.date === anchorDate) {
                        setDropTarget(null);
                      }
                    }}
                    onDrop={(e) => {
                      if (!draggedWo || !canDispatch) return;
                      e.preventDefault();
                      handleCellDrop(tech, anchorDate);
                    }}
                    className={cn(
                      "grid grid-cols-[220px_1fr] min-h-[60px] transition-colors",
                      dayEval?.status === "free"
                        ? "bg-[#F0FDFA] outline-[1.5px] -outline-offset-2 outline-dashed outline-[#0D9488]"
                        : dayEval?.status === "partial"
                          ? "bg-[#FFFBEB] outline-[1.5px] -outline-offset-2 outline-dashed outline-[#D97706]"
                          : dayEval?.status === "full" || dayEval?.status === "full_with_leave"
                            ? "bg-[#FEF2F2] outline-[1.5px] -outline-offset-2 outline-dashed outline-[#DC2626]"
                            : dayEval?.status === "on_leave"
                              ? "bg-purple-50 outline-[1.5px] -outline-offset-2 outline-dashed outline-purple-400"
                              : dayEval?.status === "inactive" || dayEval?.status === "out_of_range"
                                ? "bg-[#FEF2F2]/80 outline-[1.5px] -outline-offset-2 outline-dashed outline-[#94A3B8]"
                                : "hover:bg-accent-tint/30",
                    )}
                  >
                    {/* Left Tech Cell */}
                    <button
                      type="button"
                      onClick={() => onSelectTechnician(tech)}
                      className="flex items-center justify-between gap-2 px-4 py-2.5 text-left border-r border-line cursor-pointer hover:bg-chrome/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B1F3A] text-[12px] font-bold text-white">
                          {(tech.name || "?").slice(0, 1).toUpperCase()}
                          <span
                            className={cn(
                              "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white",
                              !tech.isActive ? "bg-slate-400" : isBusy ? "bg-[#3B82F6]" : "bg-[#10B981]",
                            )}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-ink">{tech.name}</div>
                          <div className="truncate text-[11px] text-ink-faint flex items-center gap-1.5">
                            <span className="truncate">
                              {tech.profile?.roleTitle?.[lang] ?? (lang === "th" ? "ช่างเทคนิค" : "Technician")}
                            </span>
                            {getLeaveOnDate(leaveRequests, tech.id, anchorDate) && (
                              <span className="shrink-0 rounded bg-purple-100 border border-purple-300 px-1 py-0 text-[9.5px] font-bold text-purple-800">
                                {lang === "th" ? "ลางาน" : "On Leave"}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {totalHours > 0 && (
                        <span className="shrink-0 rounded bg-chrome px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
                          {totalHours}h
                        </span>
                      )}
                    </button>

                    {/* Right Timeline Track */}
                    <div
                      onClick={() => onSelectTechnician(tech)}
                      className={cn("relative grid cursor-pointer", dayHasOffHours ? "grid-cols-12" : "grid-cols-9")}
                      title={lang === "th" ? "คลิกเพื่อดูตารางของช่างคนนี้" : "Click to inspect technician schedule"}
                    >
                      {dayHourCols.map((h) => (
                        <div
                          key={h}
                          className={cn(
                            "border-r border-line/50 last:border-r-0",
                            h === 12 && "bg-chrome/50",
                          )}
                        />
                      ))}

                      {dayEval && (
                        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                          <span
                            className={cn(
                              "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow-sm",
                              dayEval.status === "free" && "border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]",
                              dayEval.status === "partial" && "border-[#D97706] bg-[#FFFBEB] text-[#B45309]",
                              dayEval.status === "full" && "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]",
                              dayEval.status === "full_with_leave" && "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]",
                              (dayEval.status === "inactive" || dayEval.status === "out_of_range" || dayEval.status === "on_leave") &&
                                "border-[#94A3B8] bg-white text-[#475569]",
                            )}
                          >
                            {dayEval.status === "free" &&
                              (lang === "th" ? "ว่าง 08:00–17:00" : "Free 08:00–17:00")}
                            {dayEval.status === "partial" &&
                              dayEval.freeSlot &&
                              (lang === "th"
                                ? `ว่าง ${dayEval.freeSlot.startTime}–${dayEval.freeSlot.endTime}`
                                : `Free ${dayEval.freeSlot.startTime}–${dayEval.freeSlot.endTime}`)}
                            {dayEval.status === "full" &&
                              (lang === "th" ? "คิวเต็ม (เวลาชน)" : "Fully booked (Overlap)")}
                            {dayEval.status === "full_with_leave" &&
                              (lang === "th" ? "ลาครึ่งวัน · เต็มแล้ว" : "Half-day leave · Full")}
                            {dayEval.status === "inactive" &&
                              (lang === "th" ? "ช่างไม่พร้อมงาน (Inactive)" : "Technician inactive")}
                            {dayEval.status === "on_leave" &&
                              (lang === "th" ? "ช่างลางานวันนี้" : "Technician on leave")}
                            {dayEval.status === "out_of_range" &&
                              (lang === "th" ? "นอกช่วงวันใบงาน" : "Outside WO dates")}
                          </span>
                        </div>
                      )}

                      {dayItems.map((d) => {
                        const startMin = Math.max(dayStartHour * 60, hhmmToMinutes(d.startTime));
                        const endMin = Math.min(dayEndHour * 60, hhmmToMinutes(d.endTime));
                        if (endMin <= startMin) return null;
                        const leftPct = ((startMin - dayStartHour * 60) / dayTotalMinutes) * 100;
                        const widthPct = Math.min(
                          100 - leftPct,
                          Math.max(6, ((endMin - startMin) / dayTotalMinutes) * 100),
                        );
                        const wo = d.workOrderId ? workOrderMap.get(d.workOrderId) : undefined;
                        const code = d.scheduledJobNumber || wo?.number || d.workOrderNumber || d.jobCode;

                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenDispatch(d, tech);
                            }}
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            className={cn(
                              "absolute top-1.5 bottom-1.5 z-10 flex flex-col justify-center overflow-hidden rounded-[6px] border px-2 text-left shadow-2xs transition-all cursor-pointer",
                              getBlockStyle(d.status),
                            )}
                            title={`${code} (${d.startTime}-${d.endTime}) ${wo?.vesselName || d.vesselName || ""}`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px] font-bold leading-tight truncate">
                              <span className="flex items-center gap-1 font-mono truncate">
                                {d.status === "completed" && <Check className="h-3 w-3 shrink-0 text-[#059669]" />}
                                {d.status === "in_progress" && (
                                  <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                                    <span className="live-dot-pulse absolute inset-0 rounded-full bg-[#2563EB]" />
                                    <span className="relative h-2 w-2 rounded-full bg-[#2563EB]" />
                                  </span>
                                )}
                                <span className="truncate">{code}</span>
                              </span>
                              <span className="font-mono text-[10px] opacity-80 shrink-0">
                                {d.startTime}-{d.endTime}
                              </span>
                            </div>
                            <div className="truncate text-[10.5px] opacity-85 leading-tight">
                              {wo?.vesselName || d.vesselName || resolveLocation(d.location)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        /* Week Calendar View */
        <div className="overflow-x-auto">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[156px_repeat(7,minmax(0,1fr))] border-b border-line bg-chrome">
              <div className="px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted border-r border-line">
                {lang === "th" ? "ช่างเทคนิค" : "Technician"}
              </div>
              {weekDates.map((ymd) => {
                const isToday = ymd === todayStr;
                const dObj = new Date(`${ymd}T00:00:00`);
                const locale = lang === "th" ? "th-TH" : "en-US";
                return (
                  <div
                    key={ymd}
                    className={cn(
                      "px-2 py-2 text-center border-r border-line/60 last:border-r-0",
                      isToday && "bg-accent-tint text-accent",
                    )}
                  >
                    <div className="flex items-center justify-center gap-1 text-[10.5px] font-semibold uppercase">
                      <span>{dObj.toLocaleDateString(locale, { weekday: "short" })}</span>
                      {isToday && (
                        <span className="rounded bg-accent px-1 py-0.2 text-[9px] font-bold text-white">
                          {lang === "th" ? "วันนี้" : "Today"}
                        </span>
                      )}
                    </div>
                    <div className="text-[12px] font-bold">
                      {dObj.toLocaleDateString(locale, { day: "numeric", month: "short" })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="divide-y divide-line">
              {technicians.map((tech) => {
                const weekItems = activeDispatches.filter(
                  (d) => d.technicianId === tech.id && weekDates.includes(d.date),
                );
                const weekHours = Math.round(weekItems.reduce((acc, d) => acc + d.hours, 0) * 10) / 10;

                return (
                  <div
                    key={tech.id}
                    className="grid grid-cols-[156px_repeat(7,minmax(0,1fr))] min-h-[56px] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTechnician(tech)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-left border-r border-line hover:bg-chrome/40 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-ink">{tech.name}</div>
                        <div className="truncate text-[11px] text-ink-faint">
                          {tech.profile?.roleTitle?.[lang] ?? (lang === "th" ? "ช่างเทคนิค" : "Technician")}
                        </div>
                      </div>
                      {weekHours > 0 && (
                        <span className="shrink-0 rounded bg-chrome px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-ink">
                          {weekHours}h
                        </span>
                      )}
                    </button>

                    {weekDates.map((ymd) => {
                      const items = weekItems
                        .filter((d) => d.date === ymd)
                        .sort((a, b) => a.startTime.localeCompare(b.startTime));
                      const isToday = ymd === todayStr;
                      const dayLeaves = getLeavesOnDate(leaveRequests, tech.id, ymd);
                      const leave = dayLeaves[0];
                      const isCellHover = Boolean(
                        draggedWo && canDispatch && dropTarget?.techId === tech.id && dropTarget?.date === ymd,
                      );
                      const cellEval = isCellHover && draggedWo ? evaluateDropSlot(draggedWo, tech, ymd) : null;

                      return (
                        <div
                          key={ymd}
                          onDragOver={(e) => {
                            if (!draggedWo || !canDispatch) return;
                            e.preventDefault();
                            if (dropTarget?.techId !== tech.id || dropTarget?.date !== ymd) {
                              setDropTarget({ techId: tech.id, date: ymd });
                            }
                          }}
                          onDragLeave={(e) => {
                            if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                            if (dropTarget?.techId === tech.id && dropTarget?.date === ymd) {
                              setDropTarget(null);
                            }
                          }}
                          onDrop={(e) => {
                            if (!draggedWo || !canDispatch) return;
                            e.preventDefault();
                            handleCellDrop(tech, ymd);
                          }}
                          className={cn(
                            "min-w-0 flex flex-col justify-center p-1 space-y-1 border-r border-line/50 last:border-r-0 transition-colors",
                            leave && !cellEval && "bg-purple-50/50",
                            isToday && !leave && !cellEval && "bg-accent-tint/30",
                            cellEval?.status === "free" &&
                              "bg-[#F0FDFA] outline-[1.5px] -outline-offset-2 outline-dashed outline-[#0D9488]",
                            cellEval?.status === "partial" &&
                              "bg-[#FFFBEB] outline-[1.5px] -outline-offset-2 outline-dashed outline-[#D97706]",
                            (cellEval?.status === "full" || cellEval?.status === "full_with_leave") &&
                              "bg-[#FEF2F2] outline-[1.5px] -outline-offset-2 outline-dashed outline-[#DC2626]",
                            (cellEval?.status === "inactive" || cellEval?.status === "out_of_range" || cellEval?.status === "on_leave") &&
                              "bg-[#FEF2F2]/80 outline-[1.5px] -outline-offset-2 outline-dashed outline-[#94A3B8]",
                          )}
                        >
                          {dayLeaves.map((lv) => (
                            <div
                              key={lv.id}
                              className="rounded-[4px] border border-purple-200 bg-purple-100/80 px-1.5 py-0.5 text-[10px] font-semibold text-purple-800 truncate"
                              title={lv.cleanReason || `${lv.startDate} → ${lv.endDate}`}
                            >
                              {lang === "th" ? "ลางาน" : "On Leave"} · {formatLeaveSummary(lv, lang)}
                            </div>
                          ))}
                          {items.map((d) => {
                            const wo = d.workOrderId ? workOrderMap.get(d.workOrderId) : undefined;
                            const code = d.scheduledJobNumber || wo?.number || d.workOrderNumber || d.jobCode;
                            return (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => handleOpenDispatch(d, tech)}
                                className={cn(
                                  "w-full rounded-[4px] border px-1.5 py-1 text-left text-[10.5px] transition cursor-pointer",
                                  getBlockStyle(d.status),
                                )}
                                title={`${code} (${d.startTime}-${d.endTime})`}
                              >
                                <div className="flex items-center gap-1 font-mono font-bold text-[10px] leading-tight">
                                  {d.status === "completed" && <Check className="h-3 w-3 shrink-0 text-[#059669]" />}
                                  {d.status === "in_progress" && (
                                    <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                                      <span className="live-dot-pulse absolute inset-0 rounded-full bg-[#2563EB]" />
                                      <span className="relative h-2 w-2 rounded-full bg-[#2563EB]" />
                                    </span>
                                  )}
                                  <span className="break-all">{code}</span>
                                </div>
                                <div className="font-mono text-[10px] opacity-85">
                                  {d.startTime}-{d.endTime}
                                </div>
                              </button>
                            );
                          })}
                          {cellEval && (
                            <div
                              className={cn(
                                "pointer-events-none rounded border px-1.5 py-0.5 text-center text-[10px] font-semibold",
                                cellEval.status === "free" && "border-[#0D9488] bg-[#F0FDFA] text-[#0F766E]",
                                cellEval.status === "partial" && "border-[#D97706] bg-[#FFFBEB] text-[#B45309]",
                                cellEval.status === "full" && "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]",
                                cellEval.status === "full_with_leave" && "border-[#DC2626] bg-[#FEF2F2] text-[#B91C1C]",
                                cellEval.status === "on_leave" && "border-purple-400 bg-purple-50 text-purple-800",
                                (cellEval.status === "inactive" || cellEval.status === "out_of_range") &&
                                  "border-[#94A3B8] bg-white text-[#475569]",
                              )}
                            >
                              {cellEval.status === "free" &&
                                (lang === "th" ? "ว่าง 08-17" : "Free 08-17")}
                              {cellEval.status === "partial" &&
                                cellEval.freeSlot &&
                                `${lang === "th" ? "ว่าง" : "Free"} ${cellEval.freeSlot.startTime}-${cellEval.freeSlot.endTime}`}
                              {cellEval.status === "full" &&
                                (lang === "th" ? "คิวเต็ม" : "Full")}
                              {cellEval.status === "full_with_leave" &&
                                (lang === "th" ? "ลาครึ่งวัน·เต็ม" : "Leave · Full")}
                              {cellEval.status === "on_leave" &&
                                (lang === "th" ? "ลางาน" : "On Leave")}
                              {cellEval.status === "inactive" &&
                                (lang === "th" ? "ไม่พร้อมงาน" : "Inactive")}
                              {cellEval.status === "out_of_range" &&
                                (lang === "th" ? "นอกช่วงวัน" : "Out of range")}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
