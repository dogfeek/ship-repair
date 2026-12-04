import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  ClipboardList,
  AlertTriangle,
  Search,
  X,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Wrench,
  Percent,
  ExternalLink,
  Ship,
  ArrowLeft,
} from "lucide-react";
import { Breadcrumb } from "@/components/Breadcrumb.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { Panel } from "@/components/ui/Panel.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { ConfirmDialog, type ConfirmDialogTone } from "@/components/ui/ConfirmDialog.tsx";
import { formatDeadlineTag, getEffectiveWorkOrderPriority } from "@/lib/priority-escalation.ts";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
import { InlineEnumCell } from "@/components/InlineEnumCell.tsx";
import { TechnicianCell } from "@/components/TechnicianCell.tsx";
import { Pagination } from "@/components/ui/Pagination.tsx";
import { ProjectDrawer } from "@/components/drawers/ProjectDrawer.tsx";
import { WorkOrderDrawer } from "@/components/drawers/WorkOrderDrawer.tsx";
import { useVesselProject, useDeleteVesselProject } from "@/api/vessel-projects.ts";
import { useVessel } from "@/api/vessels.ts";
import {
  useProjectWorkOrders,
  useUpdateProjectWorkOrder,
  useDeleteProjectWorkOrder,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUSES,
  JOB_SYSTEM_LABELS,
  type ProjectWorkOrder,
  type JobSystem,
} from "@/api/project-work-orders.ts";
import { useWorkTypes } from "@/api/work-types.ts";
import { useClients } from "@/api/clients.ts";
import { useVesselQuotations } from "@/api/quotations.ts";
import { useProjectJobParts } from "@/api/job-parts.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { ApiError } from "@/api/client.ts";
import { cn } from "@/lib/utils.ts";

const PAGE_SIZE = 10;

function WorkOrderRow({
  vesselId,
  projectId,
  workOrder,
  onEdit,
  canUpdate,
  canDelete,
}: {
  vesselId: string;
  projectId: string;
  workOrder: ProjectWorkOrder;
  onEdit: () => void;
  canUpdate: boolean;
  canDelete: boolean;
}) {
  const { lang, t } = useLanguage();
  const update = useUpdateProjectWorkOrder(projectId, workOrder.id);
  const del = useDeleteProjectWorkOrder(projectId);
  const { data: workTypes } = useWorkTypes();
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: ConfirmDialogTone;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const workOrderDetailPath = `/vessels/${vesselId}/projects/${projectId}/work-orders/${workOrder.id}`;

  const workTypeName = useMemo(() => {
    if (!workOrder.workTypeId || !workTypes) return null;
    return workTypes.find((wt) => wt.id === workOrder.workTypeId)?.name;
  }, [workOrder.workTypeId, workTypes]);

  const executePatch = async (field: "status" | "priority", value: string) => {
    try {
      await update.mutateAsync({ [field]: value } as never);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  const patch = async (field: "status" | "priority", value: string) => {
    if (field === "status" && value === "cancelled") {
      setConfirmState({
        title: lang === "th" ? `ยกเลิกใบสั่งงาน #${workOrder.number}?` : `Cancel work order #${workOrder.number}?`,
        description:
          lang === "th"
            ? `คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบสั่งงาน #${workOrder.number}?`
            : `Are you sure you want to cancel work order #${workOrder.number}?`,
        confirmLabel: lang === "th" ? "ยืนยันการยกเลิก" : "Cancel Work Order",
        tone: "danger",
        onConfirm: () => executePatch(field, value),
      });
      return;
    }
    await executePatch(field, value);
  };

  const handleDelete = async () => {
    try {
      await del.mutateAsync(workOrder.id);
      toast.success(lang === "th" ? `ลบใบสั่งงาน ${workOrder.number} เรียบร้อย` : `Deleted ${workOrder.number}`);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        errMsg.includes("chk_work_sessions_one_target") ||
        errMsg.includes("work_sessions") ||
        errMsg.includes("work_progress_updates") ||
        errMsg.includes("append-only") ||
        errMsg.includes("violates check constraint") ||
        errMsg.includes("foreign key")
      ) {
        setConfirmState({
          title: lang === "th" ? `ยกเลิกใบสั่งงาน ${workOrder.number} แทนการลบ?` : `Mark ${workOrder.number} as Cancelled?`,
          description:
            lang === "th"
              ? `ไม่สามารถลบใบสั่งงาน ${workOrder.number} ออกจากระบบได้ เนื่องจากมีบันทึกเวลาทำงานหรือรายงานของช่างผูกอยู่แล้วในฐานข้อมูล\n\nต้องการเปลี่ยนสถานะเป็น "ยกเลิก (Cancelled)" แทนหรือไม่?`
              : `Cannot permanently delete work order ${workOrder.number} because technician work sessions or field reports are already attached.\n\nWould you like to mark its status as "Cancelled" instead?`,
          confirmLabel: lang === "th" ? "เปลี่ยนเป็นยกเลิก" : "Mark Cancelled",
          tone: "warning",
          onConfirm: async () => {
            try {
              await update.mutateAsync({ status: "cancelled" } as never);
              toast.success(
                lang === "th"
                  ? `ยกเลิกและซ่อนใบสั่งงาน ${workOrder.number} เรียบร้อยแล้ว`
                  : `Cancelled and hidden ${workOrder.number} from the list`,
              );
            } catch (updateErr) {
              toast.error(updateErr instanceof ApiError ? updateErr.message : "Failed to cancel work order");
            }
          },
        });
        return;
      }
      toast.error(err instanceof ApiError ? err.message : "Failed to delete work order");
    }
  };

  const jobSys = workOrder.jobSystem as JobSystem | undefined;
  const jobSystemLabel = jobSys && JOB_SYSTEM_LABELS[jobSys] ? JOB_SYSTEM_LABELS[jobSys][lang] : null;

  const priorityMeta = useMemo(() => getEffectiveWorkOrderPriority(workOrder), [workOrder]);

  const priorityColorClass = useMemo(() => {
    switch (priorityMeta.priority) {
      case "urgent":
        return "border-l-[3.5px] border-l-red-600 bg-red-500/[0.03]";
      case "high":
        return "border-l-[3.5px] border-l-orange-500 bg-orange-500/[0.03]";
      case "medium":
        return "border-l-[3.5px] border-l-sky-500 bg-sky-500/[0.02]";
      case "low":
      default:
        return "border-l-[3.5px] border-l-slate-300";
    }
  }, [priorityMeta.priority]);

  return (
    <>
      <TableRow className={cn("group transition-colors", priorityColorClass)}>
      <TableCell className="pl-4 sm:pl-5">
        <div className="flex items-start gap-3 py-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius-md) border border-accent/20 bg-accent-tint text-accent mt-0.5">
            <ClipboardList className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                to={workOrderDetailPath}
                className="block truncate text-[14px] font-semibold text-ink hover:text-accent hover:underline text-left"
                title={lang === "th" ? "คลิกเพื่อดูรายละเอียดและตารางงานช่าง" : "Click to view full details and technician schedule"}
              >
                {workOrder.title}
              </Link>
              {workOrder.billable && (
                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 border border-emerald-300/40">
                  {t.projectDetail.orders.billable}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-1 text-[11px] text-ink-muted flex-wrap">
              <span className="font-mono text-ink-faint">#{workOrder.number}</span>
              {jobSystemLabel && (
                <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-accent-tint text-accent font-medium text-[10px]">
                  {jobSystemLabel}
                </span>
              )}
              {workTypeName && (
                <span className="text-ink-muted">· {workTypeName}</span>
              )}
              <Link
                to={workOrderDetailPath}
                className="inline-flex items-center gap-0.5 text-accent hover:underline text-[11px] ml-1 font-medium"
              >
                <span>{lang === "th" ? "ดูรายละเอียด & จัดเวลาช่าง" : "Details & Dispatch"}</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </TableCell>

      <TableCell>
        <InlineEnumCell
          kind="status"
          value={workOrder.status}
          options={WORK_ORDER_STATUSES}
          onChange={(v) => patch("status", v)}
          disabled={!canUpdate || update.isPending}
        />
      </TableCell>

      <TableCell className="hidden md:table-cell">
        <div className="flex flex-col items-start gap-1">
          <InlineEnumCell
            kind="priority"
            value={priorityMeta.priority}
            options={WORK_ORDER_PRIORITIES}
            onChange={(v) => patch("priority", v)}
            disabled={!canUpdate || update.isPending}
          />
          {priorityMeta.daysLeft !== null && (priorityMeta.escalated || priorityMeta.daysLeft <= 3) && (
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-1.5 py-0.2 font-mono text-[10px] font-semibold",
                priorityMeta.daysLeft <= 1
                  ? "border-rose-200 bg-rose-50 text-rose-700"
                  : "border-amber-200 bg-amber-50 text-amber-700",
              )}
              title={
                priorityMeta.escalated
                  ? lang === "th"
                    ? "ระบบปรับความสำคัญขึ้นอัตโนมัติตามกำหนดส่ง"
                    : "Auto-escalated based on remaining deadline"
                  : undefined
              }
            >
              {priorityMeta.escalated ? "⚡ " : ""}
              {formatDeadlineTag(priorityMeta.daysLeft, lang)}
            </span>
          )}
        </div>
      </TableCell>

      <TableCell className="hidden lg:table-cell font-mono text-[12px] text-ink-muted">
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-ink-faint" />
          <span>
            {workOrder.scheduleStart} → {workOrder.scheduleEnd}
          </span>
        </div>
        {(workOrder.estimatedHours || workOrder.actualHours) && (
          <div className="mt-1 flex items-center gap-1 text-[11px] text-ink-faint">
            <Clock className="h-3 w-3" />
            <span>
              {workOrder.actualHours ?? "0"}h / {workOrder.estimatedHours ?? "—"}h
            </span>
          </div>
        )}
      </TableCell>

      <TableCell className="hidden sm:table-cell">
        <TechnicianCell projectId={projectId} workOrder={workOrder} />
      </TableCell>

      <TableCell className="pr-4 text-right">
        <div className="flex items-center justify-end gap-1">
          <Link
            to={workOrderDetailPath}
            className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition hover:bg-surface hover:text-accent active:scale-90"
            aria-label={lang === "th" ? "ดูรายละเอียดและจัดเวลาช่าง" : "View Details & Dispatch"}
            title={lang === "th" ? "ดูรายละเอียดและจัดเวลาช่าง" : "View Details & Dispatch"}
          >
            <ExternalLink className="h-4 w-4" />
          </Link>
          {canUpdate && (
            <button
              onClick={onEdit}
              className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition hover:bg-surface hover:text-ink active:scale-90 cursor-pointer"
              aria-label={t.common.edit}
              title={t.common.edit}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {canDelete && (
            <ConfirmPopover
              trigger={
                <button
                  className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) p-1 text-ink-faint transition hover:bg-danger-tint hover:text-danger active:scale-90 cursor-pointer"
                  aria-label={t.common.delete}
                  title={t.common.delete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              }
              title={`${t.common.delete} ${workOrder.number}?`}
              loading={del.isPending}
              onConfirm={handleDelete}
            />
          )}
        </div>
      </TableCell>
    </TableRow>
      <ConfirmDialog
        open={confirmState !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null);
        }}
        title={confirmState?.title ?? ""}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel ?? (lang === "th" ? "ยืนยัน" : "Confirm")}
        cancelLabel={t.common.cancel}
        tone={confirmState?.tone ?? "danger"}
        loading={update.isPending}
        onConfirm={async () => {
          if (confirmState) await confirmState.onConfirm();
        }}
      />
    </>
  );
}

export default function ProjectDetailPage() {
  const { lang, t } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canCreateOrder = hasPermission(PERMISSIONS.WORK_ORDERS_CREATE);
  const canUpdateOrder = hasPermission(PERMISSIONS.WORK_ORDERS_UPDATE);
  const canDeleteOrder = hasPermission(PERMISSIONS.WORK_ORDERS_DELETE);
  const canUpdateProject = hasPermission(PERMISSIONS.PROJECTS_UPDATE);
  const canDeleteProject = hasPermission(PERMISSIONS.PROJECTS_DELETE);
  const { vesselId, projectId } = useParams<{ vesselId: string; projectId: string }>();
  const navigate = useNavigate();
  const { data: vessel } = useVessel(vesselId);
  const { data: project, isLoading, isError, error, refetch } = useVesselProject(vesselId, projectId);
  const canReadClients = hasPermission(PERMISSIONS.CRM_READ);
  const canReadSales = hasPermission(PERMISSIONS.SALES_READ);
  const { data: clients } = useClients({ enabled: canReadClients });
  const { data: vesselQuotations = [] } = useVesselQuotations(vesselId, { enabled: canReadSales });
  const {
    data: workOrders,
    isLoading: workOrdersLoading,
    isError: workOrdersError,
    error: workOrdersErrorObj,
    refetch: refetchWorkOrders,
  } = useProjectWorkOrders(projectId);
  const { data: jobParts } = useProjectJobParts(projectId);
  const deleteProject = useDeleteVesselProject(vesselId ?? "");

  const [woSearch, setWoSearch] = useState("");
  const [woPage, setWoPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [workOrderDrawer, setWorkOrderDrawer] = useState<{ open: boolean; workOrder: ProjectWorkOrder | null }>({
    open: false,
    workOrder: null,
  });

  const client = useMemo(() => clients?.find((c) => c.id === project?.clientId), [clients, project]);

  // Project statistics calculation
  const stats = useMemo(() => {
    const list = (workOrders ?? []).filter((w) => w.status !== "cancelled");
    const totalCount = list.length;
    const completedCount = list.filter((w) => w.status === "completed").length;
    const totalProgress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    const totalEstHours = list.reduce((sum, w) => sum + (Number(w.estimatedHours) || 0), 0);
    const totalActHours = list.reduce((sum, w) => sum + (Number(w.actualHours) || 0), 0);
    const totalPartsCost = (jobParts ?? []).reduce((sum, p) => sum + (p.totalCost || 0), 0);
    const totalLaborCost = list.reduce(
      (sum, w) => sum + (Number(w.laborHours) || 0) * (Number(w.laborRate) || 0),
      0,
    );
    const totalGasCost = list.reduce((sum, w) => sum + (Number(w.gasAmount) || 0), 0);
    const totalActualCost = list.reduce((sum, w) => sum + (Number(w.actualCost) || 0), 0);

    const activeProjectQuotes = vesselQuotations.filter(
      (q) =>
        q.projectId === projectId &&
        q.status !== "rejected" &&
        q.status !== "cancelled" &&
        q.status !== "expired",
    );
    const approvedProjectQuotes = activeProjectQuotes.filter(
      (q) => q.status === "approved" || q.status === "accepted",
    );
    const quoteList = approvedProjectQuotes.length > 0 ? approvedProjectQuotes : activeProjectQuotes;
    const quotedRevenue = quoteList.reduce((sum, q) => sum + (q.total || 0), 0);

    return {
      totalCount,
      completedCount,
      totalProgress,
      totalEstHours,
      totalActHours,
      totalPartsCost,
      totalLaborCost,
      totalGasCost,
      totalActualCost,
      quotedRevenue,
    };
  }, [workOrders, jobParts, vesselQuotations, projectId]);

  // Status counts for AdminCN filter tabs
  const statusCounts = useMemo(() => {
    const allOrders = workOrders ?? [];
    const list = allOrders.filter((w) => w.status !== "cancelled");
    return {
      all: list.length,
      open: list.filter((w) => w.status === "open").length,
      in_progress: list.filter((w) => w.status === "in_progress").length,
      on_hold: list.filter((w) => w.status === "on_hold").length,
      completed: list.filter((w) => w.status === "completed").length,
      cancelled: allOrders.filter((w) => w.status === "cancelled").length,
    };
  }, [workOrders]);

  // Work orders filtering (AdminCN multi-axis filter: status + priority + search)
  // Sorted by operational importance: urgent/high priority and active (in_progress/on_hold) first
  const filteredWorkOrders = useMemo(() => {
    if (!workOrders) return [];
    let list =
      statusFilter === "cancelled"
        ? workOrders.filter((w) => w.status === "cancelled")
        : workOrders.filter((w) => w.status !== "cancelled");

    if (statusFilter !== "all" && statusFilter !== "cancelled") {
      list = list.filter((w) => w.status === statusFilter);
    }

    if (priorityFilter !== "all") {
      list = list.filter((w) => getEffectiveWorkOrderPriority(w).priority === priorityFilter);
    }

    const q = woSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (w) =>
          (w.title || "").toLowerCase().includes(q) ||
          (w.number || "").toLowerCase().includes(q) ||
          (w.status || "").toLowerCase().includes(q) ||
          getEffectiveWorkOrderPriority(w).priority.toLowerCase().includes(q) ||
          (w.jobSystem || "").toLowerCase().includes(q) ||
          (w.technicians || []).some((t) => (t?.name || "").toLowerCase().includes(q)),
      );
    }

    // Rank from most critical/urgent down to completed
    const priorityWeight: Record<string, number> = {
      urgent: 40,
      high: 30,
      medium: 20,
      low: 10,
    };
    const statusWeight: Record<string, number> = {
      in_progress: 50,
      on_hold: 40,
      open: 30,
      completed: 10,
      cancelled: 0,
    };

    return [...list].sort((a, b) => {
      const effA = getEffectiveWorkOrderPriority(a).priority;
      const effB = getEffectiveWorkOrderPriority(b).priority;
      const scoreA = (priorityWeight[effA] || 0) + (statusWeight[a.status] || 0);
      const scoreB = (priorityWeight[effB] || 0) + (statusWeight[b.status] || 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (b.number || "").localeCompare(a.number || "");
    });
  }, [workOrders, statusFilter, priorityFilter, woSearch]);

  const totalPages = Math.ceil(filteredWorkOrders.length / PAGE_SIZE) || 1;
  const safeWoPage = Math.min(woPage, totalPages);

  const paginatedWorkOrders = useMemo(() => {
    const start = (safeWoPage - 1) * PAGE_SIZE;
    return filteredWorkOrders.slice(start, start + PAGE_SIZE);
  }, [filteredWorkOrders, safeWoPage]);

  const handleDeleteProject = async () => {
    if (!project) return;
    try {
      await deleteProject.mutateAsync(project.id);
      toast.success(lang === "th" ? `ลบโครงการ ${project.name} เรียบร้อย` : `Deleted ${project.name}`);
      navigate(`/vessels/${vesselId}`);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        (err instanceof ApiError && err.statusCode === 409) ||
        errMsg.includes("fk_work_orders_project") ||
        errMsg.includes("foreign key") ||
        errMsg.includes("violates RESTRICT")
      ) {
        toast.error(
          lang === "th"
            ? "ไม่สามารถลบโครงการได้ เนื่องจากยังมีใบสั่งงานผูกอยู่ในโครงการนี้"
            : "Cannot delete project while work orders are still attached",
        );
      } else {
        toast.error(
          err instanceof ApiError
            ? err.message
            : lang === "th"
              ? "ไม่สามารถลบโครงการได้"
              : "Failed to delete project",
        );
      }
    }
  };

  if (isLoading) return <div className="h-40 animate-pulse bg-chrome" />;
  if (isError && !project) {
    return (
      <div className="mx-auto max-w-[640px] px-5 py-8">
        <EmptyState
          icon={AlertTriangle}
          title={lang === "th" ? "ไม่สามารถโหลดข้อมูลโครงการได้" : "Couldn't load project"}
          description={error instanceof ApiError ? error.message : "Check the backend connection."}
          action={
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              {t.common.tryAgain}
            </Button>
          }
        />
      </div>
    );
  }
  if (!project) return <div className="p-10 text-center text-sm text-ink-muted">Project not found.</div>;

  const currencySymbol = "฿";

  const facts: { label: string; value: React.ReactNode }[] = [
    { label: lang === "th" ? "เจ้าของเรือ" : "Owner", value: project.ownerName },
    { label: lang === "th" ? "ท่าเรือ" : "Port", value: project.portName },
    { label: lang === "th" ? "วันเข้าเทียบ" : "Berth Arrival", value: project.berthArrivalDate },
    { label: lang === "th" ? "วันออกเทียบ" : "Berth Departure", value: project.berthDepartureDate },
    { label: lang === "th" ? "ลูกค้า" : "Client", value: client?.name },
    { label: lang === "th" ? "งบประมาณ" : "Budget", value: project.budget ? `${currencySymbol}${Number(project.budget).toLocaleString()}` : undefined },
  ].filter((f) => f.value);

  return (
    <div>
      <Breadcrumb
        items={[
          { label: t.nav.vessels, to: "/vessels" },
          { label: vessel?.name ?? "Vessel", to: `/vessels/${vesselId}` },
          { label: project.name },
        ]}
      />

      <div className="mx-auto max-w-[1200px] px-4 sm:px-5 py-4 sm:py-6">
        {/* Project Command Deck Hero (30% Deep Navy, 10% Turquoise Highlights, 60% Canvas Context) */}
        <div className="mb-6 rounded-[10px] border border-[#1E3A5F] bg-gradient-to-br from-[#0B1F3A] via-[#132D52] to-[#0B1F3A] p-5 sm:p-6 text-white shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] relative overflow-hidden">
          {/* Subtle maritime decorative glow */}
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#40E0D0]/10 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-[#142945]/50 blur-2xl" />

          {/* Top Header Row: Back button, Title & Actions */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <Link
                to={`/vessels/${vesselId}`}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-(--radius-md) border border-white/15 bg-white/5 text-white/80 transition hover:border-[#40E0D0]/50 hover:bg-white/10 hover:text-white cursor-pointer shadow-xs mt-0.5 sm:mt-0"
                title={lang === "th" ? "กลับไปหน้ารายละเอียดเรือ" : "Back to vessel"}
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="h-3 w-3 shrink-0 rounded-full border border-white/20" style={{ backgroundColor: project.color }} />
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white/10 text-white/90 border border-white/15 uppercase">
                    {project.status}
                  </span>
                  <span className="font-mono text-[11px] font-medium px-2 py-0.5 rounded bg-[#40E0D0]/15 text-[#40E0D0] border border-[#40E0D0]/30 uppercase">
                    {project.priority} priority
                  </span>
                  <span className="text-[12px] text-white/60 font-medium">
                    🚢 {vessel?.name ?? "Vessel"} {client?.name ? `· ${client.name}` : ""}
                  </span>
                </div>
                <h1 className="mt-1.5 font-display text-[22px] sm:text-[26px] font-bold text-white tracking-tight leading-snug">
                  {project.name}
                </h1>
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-2.5 ml-auto sm:ml-0">
              {canCreateOrder && (
                <Button
                  size="sm"
                  onClick={() => setWorkOrderDrawer({ open: true, workOrder: null })}
                  className="gap-2 bg-[#0D9488] text-white font-semibold hover:bg-[#0F766E] shadow-xs transition-all h-9 px-4"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t.projectDetail.orders.newOrder}</span>
                </Button>
              )}

              {canUpdateProject && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditProjectOpen(true)}
                  className="gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white h-9"
                  title={t.common.edit}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.common.edit}</span>
                </Button>
              )}

              {canDeleteProject && (
                <ConfirmPopover
                  trigger={
                    <Button
                      size="sm"
                      variant="secondary"
                      className="border-white/20 bg-white/10 text-rose-300 hover:bg-rose-500/20 hover:text-rose-200 h-9"
                      title={t.common.delete}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  }
                  title={`${t.common.delete} ${project.name}?`}
                  description={
                    workOrders && workOrders.length > 0
                      ? lang === "th"
                        ? `ไม่สามารถลบโครงการได้เนื่องจากยังมีใบสั่งงานค้างอยู่ ${workOrders.length} รายการ กรุณาลบใบสั่งงานออกก่อน`
                        : `Cannot delete project: It still has ${workOrders.length} work order(s) attached. Please delete them first.`
                      : "A project with work orders still attached can't be deleted."
                  }
                  confirmDisabled={Boolean(workOrders && workOrders.length > 0)}
                  loading={deleteProject.isPending}
                  onConfirm={handleDeleteProject}
                />
              )}
            </div>
          </div>

          {/* Project Facts Strip */}
          {facts.length > 0 && (
            <div className="relative z-10 mt-4 flex flex-wrap gap-x-5 gap-y-2 rounded-(--radius-md) border border-white/10 bg-white/5 px-3.5 py-2 text-white/80 text-[12px]">
              {facts.map((f) => (
                <div key={f.label} className="flex items-center gap-1.5">
                  <span className="text-white/40 uppercase tracking-wider text-[10.5px] font-semibold">{f.label}:</span>
                  <span className="font-semibold text-white">{f.value}</span>
                </div>
              ))}
            </div>
          )}

          {project.description && (
            <p className="relative z-10 mt-3 text-[12.5px] text-white/70 leading-relaxed max-w-3xl">
              {project.description}
            </p>
          )}

          {/* 4 KPI Metrics Deck inside Navy Card */}
          <div className="relative z-10 mt-5 pt-4.5 border-t border-white/10 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {/* KPI 1: Work Orders */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-white/60">
                <ClipboardList className="h-4 w-4 text-[#40E0D0]" />
                <span className="text-[10.5px] font-bold uppercase tracking-wider">{t.projectDetail.kpi.workOrders}</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-white">{stats.totalCount}</span>
                <span className="text-[11px] text-white/50">
                  {t.projectDetail.kpi.completed} {stats.completedCount}
                </span>
              </div>
            </div>

            {/* KPI 2: Overall Progress */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-white/60">
                <Percent className="h-4 w-4 text-[#40E0D0]" />
                <span className="text-[10.5px] font-bold uppercase tracking-wider">{t.projectDetail.kpi.overallProgress}</span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-2xl font-bold text-white">{stats.totalProgress}%</span>
                <div className="h-2 w-16 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full bg-[#40E0D0] transition-all duration-500 shadow-[0_0_8px_rgba(64,224,208,0.5)]"
                    style={{ width: `${stats.totalProgress}%` }}
                  />
                </div>
              </div>
            </div>

            {/* KPI 3: Labor Hours */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-white/60">
                <Clock className="h-4 w-4 text-[#40E0D0]" />
                <span className="text-[10.5px] font-bold uppercase tracking-wider">{t.projectDetail.kpi.hours}</span>
              </div>
              <div className="mt-2 flex items-baseline gap-1.5 font-mono">
                <span className="text-2xl font-bold text-white">{stats.totalActHours}</span>
                <span className="text-[11px] text-white/50">/ {t.projectDetail.kpi.est} {stats.totalEstHours}</span>
              </div>
            </div>

            {/* KPI 4: Budget & Actual Cost */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <div className="flex items-center justify-between text-white/60">
                <div className="flex items-center gap-1.5 min-w-0">
                  <DollarSign className="h-4 w-4 text-[#40E0D0] shrink-0" />
                  <span className="text-[10.5px] font-bold uppercase tracking-wider truncate">
                    {project.budget
                      ? (lang === "th" ? "งบ / ต้นทุนจริง" : "Budget / Actual")
                      : (lang === "th" ? "ต้นทุนรวม" : "Total Cost")}
                  </span>
                </div>
                {canUpdateProject && (
                  <button
                    type="button"
                    onClick={() => setEditProjectOpen(true)}
                    className="text-[10px] font-semibold text-[#40E0D0] hover:underline shrink-0 cursor-pointer ml-1"
                  >
                    {project.budget ? (lang === "th" ? "แก้" : "Edit") : (lang === "th" ? "+ ตั้งงบ" : "+ Set")}
                  </button>
                )}
              </div>
              {(() => {
                const effectiveSpent =
                  stats.totalActualCost > 0 ? stats.totalActualCost : stats.totalPartsCost;
                const budgetNum = project.budget ? Number(project.budget) : 0;
                const effectiveRevenue = stats.quotedRevenue > 0 ? stats.quotedRevenue : budgetNum;
                const grossProfit = effectiveRevenue - effectiveSpent;
                const marginPct =
                  effectiveRevenue > 0 ? Math.round((grossProfit / effectiveRevenue) * 100) : 0;
                const remaining = budgetNum - effectiveSpent;
                const hasBreakdown = stats.totalLaborCost > 0 || stats.totalGasCost > 0;
                return (
                  <>
                    <div className="mt-2 flex items-baseline gap-1.5 truncate">
                      {budgetNum > 0 ? (
                        <>
                          <span className="text-xl font-bold text-[#40E0D0]">
                            {currencySymbol}{budgetNum.toLocaleString()}
                          </span>
                          {effectiveSpent > 0 && (
                            <span
                              className={cn(
                                "text-[10.5px] font-mono font-semibold truncate",
                                remaining >= 0 ? "text-emerald-300" : "text-rose-300",
                              )}
                            >
                              ({currencySymbol}{effectiveSpent.toLocaleString()})
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-xl font-bold text-[#40E0D0]">
                          {effectiveSpent > 0 ? `${currencySymbol}${effectiveSpent.toLocaleString()}` : "—"}
                        </span>
                      )}
                    </div>
                    {effectiveRevenue > 0 && effectiveSpent > 0 && (
                      <div
                        className={cn(
                          "mt-1 truncate text-[10.5px] font-mono font-semibold",
                          grossProfit >= 0 ? "text-emerald-300" : "text-rose-300",
                        )}
                      >
                        {grossProfit >= 0
                          ? `${lang === "th" ? "กำไร" : "Profit"} +${currencySymbol}${grossProfit.toLocaleString()} (${marginPct}%)`
                          : `${lang === "th" ? "ขาดทุน" : "Loss"} -${currencySymbol}${Math.abs(grossProfit).toLocaleString()} (${marginPct}%)`}
                        {stats.quotedRevenue > 0 ? ` · QT ${currencySymbol}${stats.quotedRevenue.toLocaleString()}` : ""}
                      </div>
                    )}
                    {hasBreakdown && (
                      <div className="mt-0.5 truncate text-[10px] font-mono text-white/55">
                        {lang === "th" ? "แรง" : "L"} {currencySymbol}{stats.totalLaborCost.toLocaleString()} · Gas {currencySymbol}{stats.totalGasCost.toLocaleString()}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>

        {/* WORK ORDERS LIST (AdminCN Data Table & Interactive Filter Bar) */}
        <div className="space-y-3.5">
          {/* AdminCN Segmented Status Pills & Multi-Filter Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-line pb-3">
            {/* Status Pills: Ranked from most operationally important down to completed */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
              <SegmentedControl
                size="sm"
                ariaLabel={lang === "th" ? "กรองสถานะใบสั่งงาน" : "Filter work orders by status"}
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setWoPage(1);
                }}
                options={[
                  { value: "all", label: lang === "th" ? "ทั้งหมด" : "All", count: statusCounts.all },
                  { value: "in_progress", label: lang === "th" ? "กำลังปฏิบัติงาน" : "In Progress", count: statusCounts.in_progress },
                  { value: "on_hold", label: lang === "th" ? "รอตรวจ QC / พักงาน" : "Under QC / Hold", count: statusCounts.on_hold },
                  { value: "open", label: lang === "th" ? "รอดำเนินการ" : "Open", count: statusCounts.open },
                  { value: "completed", label: lang === "th" ? "เสร็จสิ้น" : "Completed", count: statusCounts.completed },
                  ...(statusCounts.cancelled > 0 || statusFilter === "cancelled"
                    ? [{ value: "cancelled", label: lang === "th" ? "ยกเลิกแล้ว" : "Cancelled", count: statusCounts.cancelled }]
                    : []),
                ]}
              />
            </div>

            {/* Right side controls: Search + Priority Dropdown */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[160px] sm:flex-none sm:w-60">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                <Input
                  data-page-search="true"
                  className="h-8.5 pl-8 pr-7 text-xs bg-surface"
                  placeholder={lang === "th" ? "ค้นหาชื่องาน, รหัส, ช่าง..." : t.projectDetail.orders.searchOrders}
                  value={woSearch}
                  onChange={(e) => {
                    setWoSearch(e.target.value);
                    setWoPage(1);
                  }}
                />
                {woSearch ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWoSearch("");
                      setWoPage(1);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink cursor-pointer"
                    aria-label={t.common.clearSearch}
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none hidden sm:inline-flex absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-canvas px-1 py-0.2 font-mono text-[10px] text-ink-faint">
                    /
                  </kbd>
                )}
              </div>

              <select
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value);
                  setWoPage(1);
                }}
                className="h-8.5 rounded-(--radius-md) border border-line bg-surface px-2.5 text-[12px] text-ink outline-none cursor-pointer focus:border-focus-ring"
              >
                <option value="all">{lang === "th" ? "ทุกระดับความสำคัญ" : "All Priorities"}</option>
                <option value="urgent">{lang === "th" ? "เร่งด่วน (Urgent)" : "Urgent"}</option>
                <option value="high">{lang === "th" ? "สูง (High)" : "High"}</option>
                <option value="medium">{lang === "th" ? "ปานกลาง (Medium)" : "Medium"}</option>
                <option value="low">{lang === "th" ? "ต่ำ (Low)" : "Low"}</option>
              </select>
            </div>
          </div>

            {workOrdersLoading ? (
              <div className="h-32 animate-pulse rounded-(--radius-lg) bg-chrome" />
            ) : workOrdersError ? (
              <Panel>
                <EmptyState
                  icon={AlertTriangle}
                  title="Couldn't load work orders"
                  description={workOrdersErrorObj instanceof ApiError ? workOrdersErrorObj.message : "Check the backend connection."}
                  action={
                    <Button size="sm" variant="secondary" onClick={() => refetchWorkOrders()}>
                      {t.common.tryAgain}
                    </Button>
                  }
                />
              </Panel>
            ) : filteredWorkOrders.length === 0 ? (
              <Panel>
                <EmptyState
                  icon={ClipboardList}
                  title={
                    woSearch.trim() || statusFilter !== "all" || priorityFilter !== "all"
                      ? lang === "th"
                        ? "ไม่พบใบสั่งงานที่ตรงกับตัวกรอง"
                        : "No matching work orders"
                      : t.projectDetail.orders.noOrders
                  }
                  description={
                    woSearch.trim() || statusFilter !== "all" || priorityFilter !== "all"
                      ? lang === "th"
                        ? "ลองล้างตัวกรองหรือค้นหาด้วยคำอื่น"
                        : "Try resetting filters or searching with a different keyword."
                      : t.projectDetail.orders.noOrdersDesc
                  }
                  action={
                    woSearch.trim() || statusFilter !== "all" || priorityFilter !== "all" ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setWoSearch("");
                          setStatusFilter("all");
                          setPriorityFilter("all");
                          setWoPage(1);
                        }}
                      >
                        {lang === "th" ? "ล้างตัวกรอง" : "Reset filters"}
                      </Button>
                    ) : (
                      canCreateOrder && (
                        <Button size="sm" variant="primary" onClick={() => setWorkOrderDrawer({ open: true, workOrder: null })}>
                          <Plus className="h-4 w-4" />
                          {t.projectDetail.orders.newOrder}
                        </Button>
                      )
                    )
                  }
                />
              </Panel>
            ) : (
              <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-4 sm:pl-5">{t.projectDetail.orders.orderTitle}</TableHead>
                      <TableHead>{t.common.status}</TableHead>
                      <TableHead className="hidden md:table-cell">{t.common.priority}</TableHead>
                      <TableHead className="hidden lg:table-cell">{t.common.schedule}</TableHead>
                      <TableHead className="hidden sm:table-cell">{t.projectDetail.orders.technicians}</TableHead>
                      <TableHead className="pr-4 text-right">
                        <span className="sr-only">{t.common.actions}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedWorkOrders.map((w) => (
                      <WorkOrderRow
                        key={w.id}
                        vesselId={vesselId!}
                        projectId={projectId!}
                        workOrder={w}
                        onEdit={() => setWorkOrderDrawer({ open: true, workOrder: w })}
                        canUpdate={canUpdateOrder}
                        canDelete={canDeleteOrder}
                      />
                    ))}
                  </TableBody>
                </Table>
                <Pagination
                  currentPage={safeWoPage}
                  totalPages={totalPages}
                  totalItems={filteredWorkOrders.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setWoPage}
                />
              </div>
            )}
          </div>
        </div>

      <ProjectDrawer open={editProjectOpen} onOpenChange={setEditProjectOpen} vesselId={vesselId!} project={project} />
      <WorkOrderDrawer
        open={workOrderDrawer.open}
        onOpenChange={(open) => setWorkOrderDrawer((prev) => ({ ...prev, open }))}
        projectId={projectId!}
        workOrder={workOrderDrawer.workOrder}
        projectStartDate={project?.startDate || project?.berthArrivalDate}
        projectEndDate={project?.dueDate || project?.berthDepartureDate}
      />
    </div>
  );
}
