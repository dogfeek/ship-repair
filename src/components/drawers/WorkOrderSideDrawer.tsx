import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  Calendar,
  ExternalLink,
  FileText,
  Lock,
  Package,
  Pencil,
  Plus,
  Trash2,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { StatusTag, PriorityTag } from "@/components/ui/Tag.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { isTechnicianOnlyUser, PERMISSIONS } from "@/lib/permissions.ts";
import type { OverviewWorkOrder } from "@/api/operations-overview.ts";
import {
  useWorkOrderDispatches,
  useDeleteDispatch,
  type TechnicianDispatch,
} from "@/api/technician-dispatches.ts";
import { useProjectJobParts } from "@/api/job-parts.ts";
import { useProjectTechnicianReports, parseTechnicianReportDescription } from "@/api/project-qc.ts";
import { cn } from "@/lib/utils.ts";

function formatDispatchStatusLabel(status: TechnicianDispatch["status"], lang: "th" | "en"): string {
  switch (status) {
    case "completed":
      return lang === "th" ? "เสร็จสิ้น" : "Completed";
    case "in_progress":
      return lang === "th" ? "กำลังทำ" : "In Progress";
    case "cancelled":
      return lang === "th" ? "ยกเลิก" : "Cancelled";
    case "scheduled":
    default:
      return lang === "th" ? "ตามกำหนดการ" : "Scheduled";
  }
}

export function WorkOrderSideDrawer({
  workOrder,
  focusedTechnician,
  open,
  onOpenChange,
  onDispatch,
  onEditDispatch,
}: {
  workOrder: OverviewWorkOrder | null;
  focusedTechnician?: { id: string; name: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDispatch?: (wo: OverviewWorkOrder, techId?: string) => void;
  onEditDispatch?: (wo: OverviewWorkOrder, dispatch: TechnicianDispatch) => void;
}) {
  const { lang } = useLanguage();
  const { permissions, roles, hasPermission } = useCurrentUser();
  const isTechOnly = isTechnicianOnlyUser(permissions, roles);
  const canCreateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_CREATE);
  const canUpdateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_UPDATE);
  const canDeleteDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_DELETE);
  const [showAllCrew, setShowAllCrew] = useState(false);

  useEffect(() => {
    setShowAllCrew(false);
  }, [open, workOrder?.id, focusedTechnician?.id]);

  const { data: dispatches = [] } = useWorkOrderDispatches(open ? workOrder?.id : undefined);
  const deleteDispatch = useDeleteDispatch();
  const scheduledJobIds = Array.from(
    new Set(dispatches.map((d) => d.scheduledJobId).filter((id): id is string => Boolean(id))),
  );
  const { data: jobParts = [] } = useProjectJobParts(
    open ? workOrder?.projectId : undefined,
    open ? workOrder?.id : undefined,
  );
  const { data: reports = [] } = useProjectTechnicianReports(
    open ? workOrder?.projectId : undefined,
    open ? workOrder?.id : undefined,
    workOrder?.number,
    { enabled: open && Boolean(workOrder), scheduledJobIds },
  );

  const detailUrl = workOrder
    ? `/vessels/${workOrder.vesselId}/projects/${workOrder.projectId}/work-orders/${workOrder.id}`
    : "/dashboard";

  const sortedDispatches = [...dispatches].sort((a, b) => {
    const dateCmp = (a.date || "").localeCompare(b.date || "");
    if (dateCmp !== 0) return dateCmp;
    return (a.startTime || "").localeCompare(b.startTime || "");
  });

  const isScopedToTech = Boolean(focusedTechnician && !showAllCrew);
  const visibleDispatches = isScopedToTech
    ? sortedDispatches.filter((d) => d.technicianId === focusedTechnician!.id)
    : sortedDispatches;
  const visibleReports = isScopedToTech
    ? reports.filter(
        (r) =>
          r.technicianId === focusedTechnician!.id ||
          r.technicianName === focusedTechnician!.name,
      )
    : reports;

  const findLinkedReport = (d: TechnicianDispatch) => {
    if (d.scheduledJobId) {
      const bySj = reports.find(
        (r) => r.scheduledJobId && r.scheduledJobId.toLowerCase() === d.scheduledJobId!.toLowerCase(),
      );
      if (bySj) return bySj;
    }
    const candidates = reports.filter(
      (r) => r.technicianId && r.technicianId === d.technicianId && (!r.workOrderId || r.workOrderId === d.workOrderId),
    );
    return candidates.length === 1 ? candidates[0] : undefined;
  };

  const woParts = jobParts.filter((p) => !workOrder || p.workOrderId === workOrder.id);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[#0B1F3A]/25 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out" />
        <DialogPrimitive.Content
          className="fixed right-0 top-0 bottom-0 z-50 flex w-full max-w-[520px] flex-col border-l border-line bg-surface shadow-[-12px_0_40px_rgba(11,31,58,0.16)] focus:outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right duration-200"
        >
          {workOrder && (
            <>
              {/* Deep Navy Header */}
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 bg-[#0B1F3A] px-6 py-4 text-white">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11.5px] font-mono text-[#2DD4BF]">
                    <span>#{workOrder.number}</span>
                    <span className="text-white/40">·</span>
                    <span className="truncate text-white/75 font-sans">
                      {workOrder.vesselName} · {workOrder.projectName}
                    </span>
                  </div>
                  <DialogPrimitive.Title className="mt-1 font-display text-[17px] font-semibold leading-snug text-white flex items-center gap-2 flex-wrap">
                    <span>{workOrder.title}</span>
                    {focusedTechnician && (
                      <span className="rounded-full border border-[#2DD4BF]/40 bg-[#2DD4BF]/15 px-2 py-0.5 text-[11px] font-medium text-[#2DD4BF]">
                        {focusedTechnician.name}
                      </span>
                    )}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">
                    {lang === "th" ? "รายละเอียดใบสั่งงาน" : "Work order details"}
                  </DialogPrimitive.Description>
                </div>

                <DialogPrimitive.Close className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-white/15 bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white cursor-pointer">
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto bg-canvas p-5 space-y-4">
                {/* Status, Priority, Schedule & Quick Actions */}
                <div className="rounded-[10px] border border-line bg-surface p-4 shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusTag value={workOrder.status} />
                      <PriorityTag value={workOrder.priority} />
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[12px] text-ink-muted">
                      <Calendar className="h-3.5 w-3.5 text-ink-faint" />
                      <span>
                        {workOrder.scheduleStart?.slice(0, 10)} → {workOrder.scheduleEnd?.slice(0, 10)}
                      </span>
                    </div>
                  </div>

                  {workOrder.description && (
                    <p className="rounded-[6px] border border-line bg-canvas px-3 py-2 text-[13px] leading-relaxed text-ink-muted whitespace-pre-wrap">
                      {workOrder.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {canCreateDispatch && onDispatch && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => onDispatch(workOrder, focusedTechnician?.id)}
                        className="gap-1.5"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{lang === "th" ? "จ่ายงานให้ช่าง" : "Dispatch Technician"}</span>
                      </Button>
                    )}
                    {!isTechOnly && (
                      <Link to={detailUrl} onClick={() => onOpenChange(false)}>
                        <Button size="sm" variant="secondary" className="gap-1.5">
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{lang === "th" ? "เปิดหน้าใบสั่งงานเต็ม" : "Open Full Page"}</span>
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Crew & Shifts (Chronological + Direct Actions) */}
                <div className="rounded-[10px] border border-line bg-surface p-4 shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                      <Users className="h-4 w-4 text-accent" />
                      <span>
                        {isScopedToTech
                          ? lang === "th"
                            ? `กะงานของ ${focusedTechnician!.name}`
                            : `${focusedTechnician!.name}'s Shifts`
                          : lang === "th"
                            ? "ทีมช่าง & กะงานที่มอบหมาย"
                            : "Assigned Crew & Shifts"}
                      </span>
                      <span className="rounded-full bg-chrome px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-muted">
                        {visibleDispatches.length}
                      </span>
                    </div>
                    {focusedTechnician && sortedDispatches.length > visibleDispatches.length && (
                      <button
                        type="button"
                        onClick={() => setShowAllCrew(true)}
                        className="cursor-pointer text-[11.5px] font-semibold text-accent hover:underline"
                      >
                        {lang === "th" ? `ดูทุกคน (${sortedDispatches.length})` : `All crew (${sortedDispatches.length})`}
                      </button>
                    )}
                    {focusedTechnician && showAllCrew && (
                      <button
                        type="button"
                        onClick={() => setShowAllCrew(false)}
                        className="cursor-pointer text-[11.5px] font-semibold text-ink-muted hover:text-ink hover:underline"
                      >
                        {lang === "th" ? `เฉพาะ ${focusedTechnician.name}` : `Only ${focusedTechnician.name}`}
                      </button>
                    )}
                  </div>

                  {visibleDispatches.length === 0 ? (
                    <p className="text-[12.5px] text-ink-faint py-2">
                      {lang === "th" ? "ยังไม่มีกะงานที่มอบหมายในใบสั่งงานนี้" : "No technician shifts scheduled yet."}
                    </p>
                  ) : (
                    <div className="divide-y divide-line">
                      {visibleDispatches.map((d) => {
                        const linkedReport = findLinkedReport(d);
                        const isLocked =
                          linkedReport?.status === "approved" || linkedReport?.status === "invoiced";

                        return (
                          <div key={d.id} className="flex items-center justify-between gap-2.5 py-2.5 text-[12.5px]">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-ink truncate">
                                  {d.technicianName || "Technician"}
                                </span>
                                {d.jobCode && (
                                  <span className="rounded bg-accent-tint/60 border border-accent/25 px-1.5 py-0.2 font-mono text-[10px] font-semibold text-accent">
                                    {d.jobCode}
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-ink-faint mt-0.5">
                                {d.date} · {d.startTime}-{d.endTime} ({d.hours}h)
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                                  d.status === "completed"
                                    ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]"
                                    : d.status === "in_progress"
                                      ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                                      : d.status === "cancelled"
                                        ? "border-slate-200 bg-slate-100 text-slate-600"
                                        : "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
                                )}
                              >
                                {formatDispatchStatusLabel(d.status, lang)}
                              </span>

                              {isLocked ? (
                                <span
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-emerald-700"
                                  title={
                                    lang === "th"
                                      ? "อนุมัติรายงานแล้ว (ล็อกการแก้ไข)"
                                      : "Report approved (locked)"
                                  }
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                </span>
                              ) : (
                                <>
                                  {canUpdateDispatch && onEditDispatch && (
                                    <button
                                      type="button"
                                      onClick={() => onEditDispatch(workOrder, d)}
                                      className="cursor-pointer rounded p-1 text-ink-faint hover:bg-accent-tint hover:text-accent transition"
                                      title={lang === "th" ? "แก้ไขกะงาน & เวลา" : "Edit shift & time"}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  {canDeleteDispatch && (
                                    <ConfirmPopover
                                      trigger={
                                        <button
                                          type="button"
                                          disabled={deleteDispatch.isPending}
                                          className="cursor-pointer rounded p-1 text-ink-faint hover:bg-danger-tint hover:text-danger transition disabled:opacity-50"
                                          title={lang === "th" ? "ลบกะงาน" : "Delete shift"}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      }
                                      title={lang === "th" ? "ลบกะงานนี้?" : "Remove this shift?"}
                                      description={
                                        lang === "th"
                                          ? `ต้องการลบกะงาน ${d.date} (${d.startTime}-${d.endTime}) ของ ${d.technicianName || "ช่าง"} ใช่หรือไม่?`
                                          : `Remove ${d.date} (${d.startTime}-${d.endTime}) shift?`
                                      }
                                      loading={deleteDispatch.isPending}
                                      onConfirm={async () => {
                                        try {
                                          await deleteDispatch.mutateAsync(d.id);
                                          toast.success(lang === "th" ? "ลบกะงานเรียบร้อยแล้ว" : "Shift removed");
                                        } catch (err) {
                                          toast.error(err instanceof Error ? err.message : "Failed to remove shift");
                                        }
                                      }}
                                    />
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Parts Summary (only shown when parts actually exist) */}
                {woParts.length > 0 && (
                  <div className="rounded-[10px] border border-line bg-surface p-4 shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                        <Package className="h-4 w-4 text-accent" />
                        <span>{lang === "th" ? "รายการเบิกอะไหล่" : "Parts & Materials"}</span>
                      </div>
                      <span className="rounded-full bg-chrome px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-muted">
                        {woParts.length}
                      </span>
                    </div>

                    <div className="divide-y divide-line">
                      {woParts.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 py-2 text-[12.5px]">
                          <div className="min-w-0">
                            <div className="font-medium text-ink truncate">{p.partName}</div>
                            <div className="font-mono text-[11px] text-ink-faint">
                              {lang === "th" ? "ขอ" : "Req"} {p.quantityRequested} · {lang === "th" ? "เบิก" : "Iss"} {p.quantityIssued} · {lang === "th" ? "ใช้" : "Used"} {p.quantityUsed} {p.unit}
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-chrome px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-muted">
                            {p.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Field Reports Preview */}
                <div className="rounded-[10px] border border-line bg-surface p-4 shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                      <FileText className="h-4 w-4 text-accent" />
                      <span>
                        {isScopedToTech
                          ? lang === "th"
                            ? `รายงานของ ${focusedTechnician!.name}`
                            : `${focusedTechnician!.name}'s Reports`
                          : lang === "th"
                            ? "รายงานช่างล่าสุด"
                            : "Field Reports"}
                      </span>
                      <span className="rounded-full bg-chrome px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-muted">
                        {visibleReports.length}
                      </span>
                    </div>
                    {!isTechOnly && visibleReports.length > 0 && (
                      <Link
                        to={`${detailUrl}?tab=qc`}
                        onClick={() => onOpenChange(false)}
                        className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-accent hover:underline"
                      >
                        <span>{lang === "th" ? "ตรวจทั้งหมด" : "Review all"}</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>

                  {visibleReports.length === 0 ? (
                    <p className="text-[12.5px] text-ink-faint py-2">
                      {lang === "th" ? "ยังไม่มีรายงานจากช่าง" : "No field reports submitted yet."}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {visibleReports.slice(0, 4).map((rep) => {
                        const parsed = parseTechnicianReportDescription(rep.workDescription);
                        const isApproved = rep.status === "approved" || rep.status === "invoiced";
                        const isDraft = rep.status === "draft";
                        const createdMs = rep.createdAt ? new Date(rep.createdAt).getTime() : NaN;
                        const updatedMs = rep.updatedAt ? new Date(rep.updatedAt).getTime() : NaN;
                        const isRevised =
                          Number.isFinite(createdMs) &&
                          Number.isFinite(updatedMs) &&
                          updatedMs - createdMs > 60_000;

                        const badge = isApproved
                          ? {
                              label: lang === "th" ? "อนุมัติแล้ว" : "Approved",
                              cls: "border-emerald-200 bg-emerald-50 text-emerald-800",
                            }
                          : isDraft
                            ? {
                                label: lang === "th" ? "รอแก้ไข" : "Draft",
                                cls: "border-amber-200 bg-amber-50 text-amber-800",
                              }
                            : isRevised
                              ? {
                                  label: lang === "th" ? "ส่งแก้ใหม่" : "Resubmitted",
                                  cls: "border-indigo-200 bg-indigo-50 text-indigo-800",
                                }
                              : {
                                  label: lang === "th" ? "รอตรวจ" : "Pending",
                                  cls: "border-sky-200 bg-sky-50 text-sky-800",
                                };

                        return (
                          <Link
                            key={rep.id}
                            to={`/reports/${rep.id}`}
                            onClick={() => onOpenChange(false)}
                            className="block rounded-[6px] border border-line bg-canvas p-2.5 text-[12px] transition-colors hover:border-accent/50 hover:bg-accent-tint/20"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-ink flex items-center gap-1.5 min-w-0">
                                <Wrench className="h-3 w-3 text-accent shrink-0" />
                                <span className="truncate">{rep.technicianName}</span>
                                {rep.jobCode && (
                                  <span className="rounded bg-surface border border-line px-1 py-0.2 font-mono text-[10px] text-ink-muted shrink-0">
                                    {rep.jobCode}
                                  </span>
                                )}
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className={cn("rounded-full border px-1.5 py-0.2 text-[10px] font-semibold", badge.cls)}>
                                  {badge.label}
                                </span>
                                <span className="font-mono text-[10.5px] text-ink-faint">
                                  {(isRevised && rep.updatedAt ? rep.updatedAt : rep.date)?.slice(0, 10)}
                                </span>
                              </div>
                            </div>
                            <p className="mt-1 text-ink-muted line-clamp-2">
                              {parsed.summary || rep.workDescription}
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
