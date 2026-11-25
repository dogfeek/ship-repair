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
  Package,
  ShieldCheck,
  Wrench,
  Percent,
  ExternalLink,
} from "lucide-react";
import { Breadcrumb } from "@/components/Breadcrumb.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { Panel } from "@/components/ui/Panel.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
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
import { JobPartDrawer } from "@/components/drawers/JobPartDrawer.tsx";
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
import { useProjectJobParts, useDeleteJobPart, JOB_PART_STATUS_LABELS } from "@/api/job-parts.ts";
import { useProjectQcInspections, useProjectTechnicianReports, QC_STATUS_LABELS, QC_TYPE_LABELS } from "@/api/project-qc.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { ApiError } from "@/api/client.ts";
import { cn } from "@/lib/utils.ts";

const PAGE_SIZE = 10;

function WorkOrderRow({
  vesselId,
  projectId,
  workOrder,
  onEdit,
}: {
  vesselId: string;
  projectId: string;
  workOrder: ProjectWorkOrder;
  onEdit: () => void;
}) {
  const { lang, t } = useLanguage();
  const update = useUpdateProjectWorkOrder(projectId, workOrder.id);
  const del = useDeleteProjectWorkOrder(projectId);
  const { data: workTypes } = useWorkTypes();

  const workOrderDetailPath = `/vessels/${vesselId}/projects/${projectId}/work-orders/${workOrder.id}`;

  const workTypeName = useMemo(() => {
    if (!workOrder.workTypeId || !workTypes) return null;
    return workTypes.find((wt) => wt.id === workOrder.workTypeId)?.name;
  }, [workOrder.workTypeId, workTypes]);

  const patch = async (field: "status" | "priority", value: string) => {
    try {
      await update.mutateAsync({ [field]: value } as never);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  const handleDelete = async () => {
    try {
      await del.mutateAsync(workOrder.id);
      toast.success(lang === "th" ? `ลบใบสั่งงาน ${workOrder.number} เรียบร้อย` : `Deleted ${workOrder.number}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete work order");
    }
  };

  const jobSys = workOrder.jobSystem as JobSystem | undefined;
  const jobSystemLabel = jobSys && JOB_SYSTEM_LABELS[jobSys] ? JOB_SYSTEM_LABELS[jobSys][lang] : null;
  const progressVal = workOrder.progress ?? (workOrder.status === "completed" ? 100 : workOrder.status === "in_progress" ? 50 : 0);

  return (
    <TableRow className="group">
      <TableCell className="pl-5">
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
                <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40">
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
        <div className="w-28 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-ink-muted">{t.projectDetail.orders.progress}</span>
            <span className="font-semibold text-ink">{progressVal}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-chrome">
            <div
              className={cn(
                "h-full transition-all duration-300",
                progressVal === 100 ? "bg-emerald-500" : "bg-accent",
              )}
              style={{ width: `${Math.min(100, Math.max(0, progressVal))}%` }}
            />
          </div>
        </div>
      </TableCell>

      <TableCell>
        <InlineEnumCell
          kind="status"
          value={workOrder.status}
          options={WORK_ORDER_STATUSES}
          onChange={(v) => patch("status", v)}
          disabled={update.isPending}
        />
      </TableCell>

      <TableCell>
        <InlineEnumCell
          kind="priority"
          value={workOrder.priority}
          options={WORK_ORDER_PRIORITIES}
          onChange={(v) => patch("priority", v)}
          disabled={update.isPending}
        />
      </TableCell>

      <TableCell className="font-mono text-[12px] text-ink-muted">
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

      <TableCell>
        <TechnicianCell projectId={projectId} workOrder={workOrder} />
      </TableCell>

      <TableCell className="pr-4 text-right">
        <div className="flex items-center justify-end gap-1">
          <Link
            to={workOrderDetailPath}
            className="rounded-(--radius-sm) p-1.5 text-ink-faint transition hover:bg-surface hover:text-accent active:scale-90"
            aria-label={lang === "th" ? "ดูรายละเอียดและจัดเวลาช่าง" : "View Details & Dispatch"}
            title={lang === "th" ? "ดูรายละเอียดและจัดเวลาช่าง (08:00 - 17:00)" : "View Details & Dispatch"}
          >
            <ExternalLink className="h-4 w-4" />
          </Link>
          <button
            onClick={onEdit}
            className="rounded-(--radius-sm) p-1.5 text-ink-faint transition hover:bg-surface hover:text-ink active:scale-90"
            aria-label={t.common.edit}
            title={t.common.edit}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <ConfirmPopover
            trigger={
              <button
                className="rounded-(--radius-sm) p-1.5 text-ink-faint transition hover:bg-danger-tint hover:text-danger active:scale-90"
                aria-label={t.common.delete}
                title={t.common.delete}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            }
            title={`${t.common.delete} ${workOrder.number}?`}
            loading={del.isPending}
            onConfirm={handleDelete}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function ProjectDetailPage() {
  const { lang, t } = useLanguage();
  const { vesselId, projectId } = useParams<{ vesselId: string; projectId: string }>();
  const navigate = useNavigate();
  const { data: vessel } = useVessel(vesselId);
  const { data: project, isLoading, isError, error, refetch } = useVesselProject(vesselId, projectId);
  const { data: clients } = useClients();
  const {
    data: workOrders,
    isLoading: workOrdersLoading,
    isError: workOrdersError,
    error: workOrdersErrorObj,
    refetch: refetchWorkOrders,
  } = useProjectWorkOrders(projectId);
  const { data: jobParts } = useProjectJobParts(projectId);
  const { data: qcInspections } = useProjectQcInspections(projectId);
  const { data: techReports } = useProjectTechnicianReports(projectId);
  const deletePart = useDeleteJobPart(projectId ?? "");
  const deleteProject = useDeleteVesselProject(vesselId ?? "");

  const [activeTab, setActiveTab] = useState<"orders" | "parts" | "qc">("orders");
  const [woSearch, setWoSearch] = useState("");
  const [woPage, setWoPage] = useState(1);
  const [partsSearch, setPartsSearch] = useState("");
  const [partsPage, setPartsPage] = useState(1);

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [workOrderDrawer, setWorkOrderDrawer] = useState<{ open: boolean; workOrder: ProjectWorkOrder | null }>({
    open: false,
    workOrder: null,
  });
  const [partDrawerOpen, setPartDrawerOpen] = useState(false);

  const client = useMemo(() => clients?.find((c) => c.id === project?.clientId), [clients, project]);

  // Project statistics calculation
  const stats = useMemo(() => {
    const list = workOrders ?? [];
    const totalCount = list.length;
    const completedCount = list.filter((w) => w.status === "completed").length;
    const totalProgress = totalCount > 0
      ? Math.round(
          list.reduce((acc, w) => {
            const p = w.progress ?? (w.status === "completed" ? 100 : w.status === "in_progress" ? 50 : 0);
            return acc + p;
          }, 0) / totalCount,
        )
      : 0;

    const totalEstHours = list.reduce((sum, w) => sum + (Number(w.estimatedHours) || 0), 0);
    const totalActHours = list.reduce((sum, w) => sum + (Number(w.actualHours) || 0), 0);
    const totalPartsCost = (jobParts ?? []).reduce((sum, p) => sum + (p.totalCost || 0), 0);

    return {
      totalCount,
      completedCount,
      totalProgress,
      totalEstHours,
      totalActHours,
      totalPartsCost,
    };
  }, [workOrders, jobParts]);

  // Work orders filtering
  const filteredWorkOrders = useMemo(() => {
    if (!workOrders) return [];
    const q = woSearch.trim().toLowerCase();
    if (!q) return workOrders;
    return workOrders.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.number.toLowerCase().includes(q) ||
        w.status.toLowerCase().includes(q) ||
        w.priority.toLowerCase().includes(q) ||
        w.jobSystem?.toLowerCase().includes(q) ||
        w.technicians.some((t) => t.name.toLowerCase().includes(q)),
    );
  }, [workOrders, woSearch]);

  const totalPages = Math.ceil(filteredWorkOrders.length / PAGE_SIZE) || 1;

  const paginatedWorkOrders = useMemo(() => {
    const start = (woPage - 1) * PAGE_SIZE;
    return filteredWorkOrders.slice(start, start + PAGE_SIZE);
  }, [filteredWorkOrders, woPage]);

  // Job parts filtering
  const filteredParts = useMemo(() => {
    if (!jobParts) return [];
    const q = partsSearch.trim().toLowerCase();
    if (!q) return jobParts;
    return jobParts.filter(
      (p) =>
        p.partName.toLowerCase().includes(q) ||
        (p.partNo && p.partNo.toLowerCase().includes(q)) ||
        p.source.toLowerCase().includes(q),
    );
  }, [jobParts, partsSearch]);

  const partsTotalPages = Math.ceil(filteredParts.length / PAGE_SIZE) || 1;
  const paginatedParts = useMemo(() => {
    const start = (partsPage - 1) * PAGE_SIZE;
    return filteredParts.slice(start, start + PAGE_SIZE);
  }, [filteredParts, partsPage]);

  const handleDeleteProject = async () => {
    if (!project) return;
    try {
      await deleteProject.mutateAsync(project.id);
      toast.success(lang === "th" ? `ลบโครงการ ${project.name} เรียบร้อย` : `Deleted ${project.name}`);
      navigate(`/vessels/${vesselId}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete project");
    }
  };

  const handleDeletePart = async (partId: string) => {
    try {
      await deletePart.mutateAsync(partId);
      toast.success(lang === "th" ? "ลบรายการอะไหล่เรียบร้อย" : "Deleted part");
    } catch {
      toast.error(lang === "th" ? "ไม่สามารถลบอะไหล่ได้" : "Failed to delete part");
    }
  };

  if (isLoading) return <div className="h-40 animate-pulse bg-chrome" />;
  if (isError) {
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

  const currencySymbol = lang === "th" ? "฿" : "$";

  const facts: { label: string; value: React.ReactNode }[] = [
    { label: lang === "th" ? "เจ้าของเรือ (Owner)" : "Owner", value: project.ownerName },
    { label: lang === "th" ? "ท่าเรือ (Port)" : "Port", value: project.portName },
    { label: lang === "th" ? "วันเข้าเทียบ (Berth Arrival)" : "Berth Arrival", value: project.berthArrivalDate },
    { label: lang === "th" ? "วันออกเทียบ (Berth Departure)" : "Berth Departure", value: project.berthDepartureDate },
    { label: lang === "th" ? "ลูกค้า (Client)" : "Client", value: client?.name },
    { label: lang === "th" ? "งบประมาณ (Budget)" : "Budget", value: project.budget ? `${currencySymbol}${Number(project.budget).toLocaleString()}` : undefined },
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

      <div className="mx-auto max-w-[1080px] px-5 py-6">
        <PageHeader
          title={project.name}
          leading={<span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} />}
          actions={
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setEditProjectOpen(true)}
                title={t.common.edit}
                aria-label={t.common.edit}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <ConfirmPopover
                trigger={
                  <Button
                    size="sm"
                    variant="secondary"
                    className="text-danger hover:bg-danger-tint"
                    title={t.common.delete}
                    aria-label={t.common.delete}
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
            </>
          }
        />

        {facts.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 rounded-(--radius-lg) border border-line bg-surface/80 px-4 py-3 shadow-xs">
            {facts.map((f) => (
              <div key={f.label}>
                <div className="font-label text-[10px] font-medium uppercase tracking-[0.12em] text-ink-faint">{f.label}</div>
                <div className="text-[13px] font-semibold text-ink">{f.value}</div>
              </div>
            ))}
          </div>
        )}

        {project.description && <p className="mb-5 text-[13px] text-ink-muted">{project.description}</p>}

        {/* Top KPI Metrics Banner */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-ink-muted">
              <ClipboardList className="h-4 w-4 text-accent" />
              <span className="text-[12px] font-medium">{t.projectDetail.kpi.workOrders}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-xl font-bold text-ink">{stats.totalCount}</span>
              <span className="text-[11px] text-ink-muted">
                {t.projectDetail.kpi.completed} {stats.completedCount}
              </span>
            </div>
          </div>

          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-ink-muted">
              <Percent className="h-4 w-4 text-accent" />
              <span className="text-[12px] font-medium">{t.projectDetail.kpi.overallProgress}</span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xl font-bold text-ink">{stats.totalProgress}%</span>
              <div className="h-2 w-16 overflow-hidden rounded-full bg-chrome">
                <div
                  className="h-full bg-accent transition-all duration-500"
                  style={{ width: `${stats.totalProgress}%` }}
                />
              </div>
            </div>
          </div>

          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-ink-muted">
              <Clock className="h-4 w-4 text-accent" />
              <span className="text-[12px] font-medium">{t.projectDetail.kpi.hours}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-xl font-bold text-ink">{stats.totalActHours}</span>
              <span className="text-[11px] text-ink-muted">/ {t.projectDetail.kpi.est} {stats.totalEstHours}</span>
            </div>
          </div>

          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-ink-muted">
              <DollarSign className="h-4 w-4 text-accent" />
              <span className="text-[12px] font-medium">{t.projectDetail.kpi.budgetParts}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1.5 truncate">
              <span className="text-lg font-bold text-ink">
                {project.budget ? `${currencySymbol}${Number(project.budget).toLocaleString()}` : "—"}
              </span>
              {stats.totalPartsCost > 0 && (
                <span className="text-[10px] text-ink-faint truncate">
                  ({t.projectDetail.kpi.parts} {currencySymbol}{stats.totalPartsCost.toLocaleString()})
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Tab Switcher Navigation */}
        <div className="mb-5 flex border-b border-line">
          <button
            onClick={() => setActiveTab("orders")}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition -mb-px",
              activeTab === "orders"
                ? "border-accent text-accent"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <ClipboardList className="h-4 w-4" />
            <span>{t.projectDetail.tabs.orders}</span>
            <span className="rounded-full bg-chrome px-2 py-0.5 text-[11px] font-mono text-ink-muted">
              {workOrders?.length ?? 0}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("parts")}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition -mb-px",
              activeTab === "parts"
                ? "border-accent text-accent"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <Package className="h-4 w-4" />
            <span>{t.projectDetail.tabs.parts}</span>
            <span className="rounded-full bg-chrome px-2 py-0.5 text-[11px] font-mono text-ink-muted">
              {jobParts?.length ?? 0}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("qc")}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition -mb-px",
              activeTab === "qc"
                ? "border-accent text-accent"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{t.projectDetail.tabs.qc}</span>
            <span className="rounded-full bg-chrome px-2 py-0.5 text-[11px] font-mono text-ink-muted">
              {(qcInspections?.length ?? 0) + (techReports?.length ?? 0)}
            </span>
          </button>
        </div>

        {/* TAB 1: WORK ORDERS */}
        {activeTab === "orders" && (
          <div>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-label text-[13px] font-medium uppercase tracking-[0.12em] text-ink">
                  {t.projectDetail.orders.title} ({filteredWorkOrders.length})
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                  <Input
                    className="h-8 pl-8 pr-7 text-xs"
                    placeholder={t.projectDetail.orders.searchOrders}
                    value={woSearch}
                    onChange={(e) => {
                      setWoSearch(e.target.value);
                      setWoPage(1);
                    }}
                  />
                  {woSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setWoSearch("");
                        setWoPage(1);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                      aria-label={t.common.clearSearch}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <Button size="sm" variant="primary" onClick={() => setWorkOrderDrawer({ open: true, workOrder: null })}>
                  <Plus className="h-4 w-4" />
                  {t.projectDetail.orders.newOrder}
                </Button>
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
                  title={woSearch ? (lang === "th" ? "ไม่พบใบสั่งงานที่ค้นหา" : "No matching work orders") : t.projectDetail.orders.noOrders}
                  description={woSearch ? (lang === "th" ? "ลองค้นหาด้วยคำอื่น" : "Try searching with a different keyword.") : t.projectDetail.orders.noOrdersDesc}
                  action={
                    !woSearch && (
                      <Button size="sm" variant="primary" onClick={() => setWorkOrderDrawer({ open: true, workOrder: null })}>
                        <Plus className="h-4 w-4" />
                        {t.projectDetail.orders.newOrder}
                      </Button>
                    )
                  }
                />
              </Panel>
            ) : (
              <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-5 w-[28%]">{t.projectDetail.orders.orderTitle}</TableHead>
                      <TableHead className="w-[14%]">{t.projectDetail.orders.progress}</TableHead>
                      <TableHead className="w-[12%]">{t.common.status}</TableHead>
                      <TableHead className="w-[11%]">{t.common.priority}</TableHead>
                      <TableHead className="w-[16%]">{t.common.schedule}</TableHead>
                      <TableHead className="w-[12%]">{t.projectDetail.orders.technicians}</TableHead>
                      <TableHead className="w-[7%] pr-4 text-right">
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
                      />
                    ))}
                  </TableBody>
                </Table>
                <Pagination
                  currentPage={woPage}
                  totalPages={totalPages}
                  totalItems={filteredWorkOrders.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setWoPage}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 2: JOB PARTS & MATERIALS */}
        {activeTab === "parts" && (
          <div>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-label text-[13px] font-medium uppercase tracking-[0.12em] text-ink">
                  {t.projectDetail.parts.title} ({filteredParts.length})
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <div className="relative w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                  <Input
                    className="h-8 pl-8 pr-7 text-xs"
                    placeholder={t.projectDetail.parts.searchParts}
                    value={partsSearch}
                    onChange={(e) => {
                      setPartsSearch(e.target.value);
                      setPartsPage(1);
                    }}
                  />
                  {partsSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setPartsSearch("");
                        setPartsPage(1);
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <Button size="sm" variant="primary" onClick={() => setPartDrawerOpen(true)}>
                  <Plus className="h-4 w-4" />
                  {t.projectDetail.parts.newPart}
                </Button>
              </div>
            </div>

            {filteredParts.length === 0 ? (
              <Panel>
                <EmptyState
                  icon={Package}
                  title={t.projectDetail.parts.noParts}
                  description={t.projectDetail.parts.noPartsDesc}
                  action={
                    <Button size="sm" variant="primary" onClick={() => setPartDrawerOpen(true)}>
                      <Plus className="h-4 w-4" />
                      {t.projectDetail.parts.newPart}
                    </Button>
                  }
                />
              </Panel>
            ) : (
              <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-5 w-[32%]">{t.projectDetail.parts.partNameNo}</TableHead>
                      <TableHead className="w-[12%]">{t.projectDetail.parts.status}</TableHead>
                      <TableHead className="w-[15%]">{t.projectDetail.parts.qty}</TableHead>
                      <TableHead className="w-[14%] text-right">{t.projectDetail.parts.unitCost}</TableHead>
                      <TableHead className="w-[17%] text-right">{t.projectDetail.parts.totalValue}</TableHead>
                      <TableHead className="w-[10%] pr-4 text-right">
                        <span className="sr-only">{t.common.actions}</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedParts.map((part) => (
                      <TableRow key={part.id} className="group">
                        <TableCell className="pl-5">
                          <div className="py-1">
                            <span className="font-semibold text-ink text-[14px] block">
                              {part.partName}
                            </span>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-ink-muted">
                              {part.partNo && <span className="font-mono text-ink-faint">{part.partNo}</span>}
                              <span>· {part.source}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border",
                              JOB_PART_STATUS_LABELS[part.status]?.color ?? "bg-slate-100 text-slate-800",
                            )}
                          >
                            {lang === "th" ? (JOB_PART_STATUS_LABELS[part.status]?.th ?? part.status) : part.status}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-[13px] text-ink">
                          <span>
                            {part.quantityRequested} /{" "}
                            <span className="font-bold text-accent">{part.quantityUsed}</span> {part.unit}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-[13px] text-right text-ink">
                          {currencySymbol}{part.unitCost.toLocaleString()}
                        </TableCell>
                        <TableCell className="font-mono text-[13px] text-right">
                          <div className="font-bold text-ink">{currencySymbol}{part.totalCost.toLocaleString()}</div>
                          {part.totalCustomerPrice > 0 && (
                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                              ({lang === "th" ? "ขาย" : "Sell"} {currencySymbol}{part.totalCustomerPrice.toLocaleString()})
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <ConfirmPopover
                            trigger={
                              <button
                                className="rounded-(--radius-sm) p-1.5 text-ink-faint transition hover:bg-danger-tint hover:text-danger active:scale-90"
                                aria-label={t.common.delete}
                                title={t.common.delete}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            }
                            title={`${t.common.delete} ${part.partName}?`}
                            loading={deletePart.isPending}
                            onConfirm={() => handleDeletePart(part.id)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination
                  currentPage={partsPage}
                  totalPages={partsTotalPages}
                  totalItems={filteredParts.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPartsPage}
                />
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TECHNICIAN REPORTS & QC INSPECTIONS */}
        {activeTab === "qc" && (
          <div className="space-y-6">
            {/* QC Inspections Section */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-accent" />
                  <h3 className="font-semibold text-ink text-[15px]">
                    {t.projectDetail.qc.qcTitle}
                  </h3>
                </div>
                <span className="text-xs font-mono text-ink-muted">
                  {t.projectDetail.qc.tested} {qcInspections?.filter((q) => q.status === "passed").length ?? 0} /{" "}
                  {qcInspections?.length ?? 0} {t.common.items}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-1">
                {(qcInspections ?? []).map((qc) => (
                  <div
                    key={qc.id}
                    className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent-tint text-accent">
                          <CheckCircle2 className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="font-semibold text-ink text-[14px]">{qc.title}</div>
                          <div className="flex items-center gap-2 text-[11px] text-ink-muted mt-0.5">
                            <span className="font-mono text-ink-faint">#{qc.inspectionNumber}</span>
                            <span>· {QC_TYPE_LABELS[qc.type] ?? qc.type}</span>
                            <span>· {t.projectDetail.qc.inspector}: {qc.inspectorName}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {qc.overallScore !== null && (
                          <div className="text-right">
                            <div className="text-[10px] text-ink-faint font-medium">{t.projectDetail.qc.score}</div>
                            <div className="text-[15px] font-bold font-mono text-accent">
                              {qc.overallScore}%
                            </div>
                          </div>
                        )}
                        <span
                          className={cn(
                            "inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium border",
                            QC_STATUS_LABELS[qc.status]?.color ?? "bg-slate-100 text-slate-700",
                          )}
                        >
                          {lang === "th" ? (QC_STATUS_LABELS[qc.status]?.th ?? qc.status) : qc.status}
                        </span>
                      </div>
                    </div>

                    {(qc.findings || qc.correctiveActions) && (
                      <div className="mt-3 pt-3 border-t border-line/60 grid sm:grid-cols-2 gap-3 text-[12px]">
                        {qc.findings && (
                          <div className="rounded bg-chrome/60 p-2.5">
                            <div className="font-semibold text-ink mb-0.5">{t.projectDetail.qc.findings}:</div>
                            <div className="text-ink-muted">{qc.findings}</div>
                          </div>
                        )}
                        {qc.correctiveActions && (
                          <div className="rounded bg-chrome/60 p-2.5">
                            <div className="font-semibold text-ink mb-0.5">{t.projectDetail.qc.corrective}:</div>
                            <div className="text-ink-muted">{qc.correctiveActions}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Technician Reports Section */}
            <div className="pt-2">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wrench className="h-5 w-5 text-accent" />
                  <h3 className="font-semibold text-ink text-[15px]">
                    {t.projectDetail.qc.techReportTitle}
                  </h3>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {(techReports ?? []).map((tr) => (
                  <div
                    key={tr.id}
                    className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-mono text-[11px] font-semibold text-accent">
                          #{tr.reportNumber}
                        </span>
                        <span className="text-[11px] text-ink-muted flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-ink-faint" />
                          {tr.date}
                        </span>
                      </div>
                      <div className="font-semibold text-ink text-[13px]">{tr.technicianName}</div>
                      <p className="mt-2 text-[12px] text-ink-muted line-clamp-3">
                        {tr.workDescription}
                      </p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-line/60 flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 text-ink-muted font-mono">
                        <Clock className="h-3.5 w-3.5 text-ink-faint" />
                        <span>
                          {tr.hoursWorked} {t.common.hours} {tr.overtimeHours > 0 ? `(${t.projectDetail.qc.overtime} ${tr.overtimeHours} ${t.common.hours})` : ""}
                        </span>
                      </div>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        {t.projectDetail.qc.approved}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <ProjectDrawer open={editProjectOpen} onOpenChange={setEditProjectOpen} vesselId={vesselId!} project={project} />
      <WorkOrderDrawer
        open={workOrderDrawer.open}
        onOpenChange={(open) => setWorkOrderDrawer((prev) => ({ ...prev, open }))}
        projectId={projectId!}
        workOrder={workOrderDrawer.workOrder}
      />
      <JobPartDrawer open={partDrawerOpen} onOpenChange={setPartDrawerOpen} projectId={projectId!} />
    </div>
  );
}
