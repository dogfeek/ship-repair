import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  FolderKanban,
  AlertTriangle,
  ClipboardList,
  Search,
  X,
  Calendar,
  Building2,
  DollarSign,
  Clock,
  FileText,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { Breadcrumb } from "@/components/Breadcrumb.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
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
import { Pagination } from "@/components/ui/Pagination.tsx";
import { VesselDrawer } from "@/components/drawers/VesselDrawer.tsx";
import { ProjectDrawer } from "@/components/drawers/ProjectDrawer.tsx";
import { QuotationDetailDrawer } from "@/components/drawers/QuotationDetailDrawer.tsx";
import { useVessel, useDeleteVessel } from "@/api/vessels.ts";
import { useVesselQuotations } from "@/api/quotations.ts";
import {
  useVesselProjects,
  useUpdateVesselProject,
  PROJECT_STATUSES,
  PROJECT_PRIORITIES,
  type VesselProject,
} from "@/api/vessel-projects.ts";
import { useClients, type Client } from "@/api/clients.ts";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import { useApprovedRequisitionCostByWorkOrder } from "@/api/inventory-requisitions.ts";
import { computeAutoWorkOrderDirectCost } from "@/lib/cirrus-costing.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { ApiError } from "@/api/client.ts";
import { cn } from "@/lib/utils.ts";

const PAGE_SIZE = 10;

function ProjectRow({
  vesselId,
  project,
  clients,
  actualCost = 0,
  canUpdate,
}: {
  vesselId: string;
  project: VesselProject;
  clients?: Client[];
  actualCost?: number;
  canUpdate: boolean;
}) {
  const { lang } = useLanguage();
  const update = useUpdateVesselProject(vesselId, project.id);
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);

  const client = useMemo(() => clients?.find((c) => c.id === project.clientId), [clients, project.clientId]);

  const patch = async (field: "status" | "priority", value: string) => {
    try {
      await update.mutateAsync({ [field]: value } as never);
      toast.success(`Updated ${field}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  return (
    <TableRow className="group">
      <TableCell className="pl-4 sm:pl-5">
        <button
          onClick={() => navigate(`/vessels/${vesselId}/projects/${project.id}`)}
          className="flex items-center gap-3 text-left group/btn"
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius-md) border"
            style={{
              backgroundColor: `${project.color}18`,
              borderColor: `${project.color}45`,
              color: project.color,
            }}
          >
            <FolderKanban className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-ink group-hover/btn:text-accent group-hover/btn:underline">
              {project.name}
            </span>
            <div className="flex sm:hidden items-center gap-1.5 text-[11px] text-ink-muted mt-0.5">
              {client && <span className="truncate text-accent font-medium">{client.name}</span>}
              {Number(project.budget) > 0 && <span>· ฿{Number(project.budget).toLocaleString()}</span>}
            </div>
            {project.portName && (
              <span className="block text-[11px] text-ink-muted truncate font-mono">
                ท่าเรือ: {project.portName}
              </span>
            )}
          </div>
        </button>
      </TableCell>

      <TableCell className="hidden sm:table-cell">
        {client ? (
          <div className="flex items-center gap-1.5 min-w-0">
            <Building2 className="h-3.5 w-3.5 text-accent shrink-0" />
            <span className="text-[13px] font-medium text-ink truncate" title={client.name}>
              {client.name}
            </span>
          </div>
        ) : (
          <span className="text-ink-muted text-[13px] truncate">
            {project.ownerName || "—"}
          </span>
        )}
      </TableCell>

      <TableCell>
        <InlineEnumCell
          kind="status"
          value={project.status}
          options={PROJECT_STATUSES}
          onChange={(v) => patch("status", v)}
          disabled={!canUpdate || update.isPending}
        />
      </TableCell>
      <TableCell className="hidden md:table-cell">
        <InlineEnumCell
          kind="priority"
          value={project.priority}
          options={PROJECT_PRIORITIES}
          onChange={(v) => patch("priority", v)}
          disabled={!canUpdate || update.isPending}
        />
      </TableCell>
      <TableCell className="hidden lg:table-cell font-mono text-[12px] text-ink-muted">
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-ink-faint" />
          <span>{project.berthArrivalDate ?? "—"} → {project.berthDepartureDate ?? "—"}</span>
        </div>
      </TableCell>

      <TableCell className="hidden sm:table-cell font-mono text-[13px] text-ink">
        {(() => {
          const budgetNum = Number(project.budget) || 0;
          return (
            <>
              <div>{budgetNum > 0 ? `฿${budgetNum.toLocaleString()}` : "—"}</div>
              {actualCost > 0 && (
                <div
                  className={cn(
                    "text-[11px] font-semibold",
                    budgetNum > 0 && actualCost > budgetNum
                      ? "text-rose-600"
                      : "text-emerald-700",
                  )}
                >
                  {lang === "th" ? "ใช้จริง" : "Actual"}: ฿{actualCost.toLocaleString()}
                </div>
              )}
            </>
          );
        })()}
      </TableCell>

      <TableCell className="pr-4 text-right">
        <div className="flex items-center justify-end gap-1.5">
          <button
            onClick={() => navigate(`/vessels/${vesselId}/projects/${project.id}`)}
            className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) border border-accent/25 bg-accent-tint text-accent transition hover:bg-accent hover:text-accent-ink active:scale-90 cursor-pointer"
            aria-label="View Work Orders"
            title="View Work Orders"
          >
            <ClipboardList className="h-4 w-4" />
          </button>
          {canUpdate && (
            <button
              onClick={() => setEditOpen(true)}
              className="flex h-8 w-8 items-center justify-center rounded-(--radius-sm) border border-line bg-surface text-ink-muted transition hover:bg-chrome hover:text-ink active:scale-90 cursor-pointer"
              aria-label="Edit project"
              title="Edit project"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </TableCell>
      <ProjectDrawer open={editOpen} onOpenChange={setEditOpen} vesselId={vesselId} project={project} />
    </TableRow>
  );
}

export default function VesselDetailPage() {
  const { lang, t } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canCreateProject = hasPermission(PERMISSIONS.PROJECTS_CREATE);
  const canUpdateProject = hasPermission(PERMISSIONS.PROJECTS_UPDATE);
  const canDeleteProject = hasPermission(PERMISSIONS.PROJECTS_DELETE);
  const canReadSales = hasPermission(PERMISSIONS.SALES_READ);
  const { vesselId } = useParams<{ vesselId: string }>();
  const navigate = useNavigate();
  const { data: vessel, isLoading, isError, error, refetch } = useVessel(vesselId);
  const {
    data: projects,
    isLoading: projectsLoading,
    isError: projectsError,
    error: projectsErrorObj,
    refetch: refetchProjects,
  } = useVesselProjects(vesselId);
  const { data: quotations = [], isLoading: quotationsLoading } = useVesselQuotations(vesselId, {
    enabled: canReadSales,
  });
  const canReadClients = hasPermission(PERMISSIONS.CRM_READ);
  const { data: clients } = useClients({ enabled: canReadClients });
  const { workOrders: allWorkOrders, dispatches: allDispatches, workSessions: allWorkSessions } =
    useOperationsOverview();
  const canReadRequisitions = hasPermission(PERMISSIONS.REQUISITIONS_READ);
  const vesselWoNumbers = useMemo(
    () =>
      allWorkOrders
        .filter((wo) => wo.vesselId === vesselId && wo.status !== "cancelled" && wo.number)
        .map((wo) => wo.number),
    [allWorkOrders, vesselId],
  );
  const reqCostByWo = useApprovedRequisitionCostByWorkOrder(vesselWoNumbers, {
    enabled: canReadRequisitions,
  });
  const deleteVessel = useDeleteVessel();

  const [activeTab, setActiveTab] = useState<"projects" | "quotations">("projects");
  const [selectedQuotationId, setSelectedQuotationId] = useState<string | null>(null);
  const [projectSearch, setProjectSearch] = useState("");
  const [projectPage, setProjectPage] = useState(1);
  const [editVesselOpen, setEditVesselOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);

  useEffect(() => {
    setActiveTab("projects");
    setSelectedQuotationId(null);
    setProjectSearch("");
    setProjectPage(1);
    setEditVesselOpen(false);
    setNewProjectOpen(false);
  }, [vesselId]);

  const projectPortMap = useMemo(() => {
    const map = new Map<string, string | null | undefined>();
    for (const p of projects ?? []) {
      map.set(p.id, p.portName);
    }
    return map;
  }, [projects]);

  const projectCostMap = useMemo(() => {
    const map = new Map<
      string,
      { actualCost: number; gasCost: number; partsCost: number; techHours: number }
    >();
    for (const wo of allWorkOrders) {
      if (wo.vesselId !== vesselId || wo.status === "cancelled") continue;
      const reqPartsCost = wo.number ? reqCostByWo[wo.number.trim().toUpperCase()] ?? 0 : 0;
      const auto = computeAutoWorkOrderDirectCost({
        workOrder: wo,
        portName: projectPortMap.get(wo.projectId),
        dispatches: allDispatches,
        workSessions: allWorkSessions,
        requisitionPartsCost: reqPartsCost,
      });
      const cur = map.get(wo.projectId) ?? {
        actualCost: 0,
        gasCost: 0,
        partsCost: 0,
        techHours: 0,
      };
      cur.actualCost = Math.round((cur.actualCost + auto.totalCost) * 100) / 100;
      cur.gasCost = Math.round((cur.gasCost + auto.gasCost) * 100) / 100;
      cur.partsCost = Math.round((cur.partsCost + auto.partsCost) * 100) / 100;
      cur.techHours += auto.rawTechHours;
      map.set(wo.projectId, cur);
    }
    return map;
  }, [allWorkOrders, vesselId, reqCostByWo, projectPortMap, allDispatches, allWorkSessions]);

  const vesselStats = useMemo(() => {
    const list = projects ?? [];
    const total = list.length;
    const active = list.filter((p) => p.status === "active" || p.status === "planning").length;
    const totalBudget = list.reduce((sum, p) => sum + (Number(p.budget) || 0), 0);
    let totalActualCost = 0;
    let totalGasCost = 0;
    let totalPartsCost = 0;
    let totalTechHours = 0;
    for (const c of projectCostMap.values()) {
      totalActualCost += c.actualCost;
      totalGasCost += c.gasCost;
      totalPartsCost += c.partsCost;
      totalTechHours += c.techHours;
    }
    return {
      total,
      active,
      totalBudget,
      totalActualCost: Math.round(totalActualCost * 100) / 100,
      totalGasCost: Math.round(totalGasCost * 100) / 100,
      totalPartsCost: Math.round(totalPartsCost * 100) / 100,
      totalTechHours: Math.round(totalTechHours * 10) / 10,
    };
  }, [projects, projectCostMap]);

  const profitStats = useMemo(() => {
    const activeQuotes = quotations.filter(
      (q) => q.status !== "rejected" && q.status !== "cancelled" && q.status !== "expired",
    );
    const approvedQuotes = activeQuotes.filter(
      (q) => q.status === "approved" || q.status === "accepted" || q.status === "converted",
    );
    const revenueSourceList = approvedQuotes.length > 0 ? approvedQuotes : activeQuotes;
    const quotedRevenue = revenueSourceList.reduce((sum, q) => sum + (q.total || 0), 0);
    const effectiveRevenue = quotedRevenue > 0 ? quotedRevenue : vesselStats.totalBudget;
    const sourceType: "qt" | "budget" | "none" =
      quotedRevenue > 0 ? "qt" : vesselStats.totalBudget > 0 ? "budget" : "none";
    const grossProfit = effectiveRevenue - vesselStats.totalActualCost;
    const marginPct =
      effectiveRevenue > 0 ? Math.round((grossProfit / effectiveRevenue) * 100) : 0;
    return { effectiveRevenue, sourceType, grossProfit, marginPct };
  }, [quotations, vesselStats.totalBudget, vesselStats.totalActualCost]);

  const currencySymbol = "฿";

  const filteredProjects = useMemo(() => {
    if (!projects) return [];
    const q = projectSearch.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.portName?.toLowerCase().includes(q) ||
        p.status.toLowerCase().includes(q),
    );
  }, [projects, projectSearch]);

  const totalPages = Math.ceil(filteredProjects.length / PAGE_SIZE) || 1;
  const safeProjectPage = Math.min(projectPage, totalPages);
  useEffect(() => {
    if (projectPage > totalPages) setProjectPage(totalPages);
  }, [projectPage, totalPages]);

  const paginatedProjects = useMemo(() => {
    const start = (safeProjectPage - 1) * PAGE_SIZE;
    return filteredProjects.slice(start, start + PAGE_SIZE);
  }, [filteredProjects, safeProjectPage]);

  const handleSearchChange = (val: string) => {
    setProjectSearch(val);
    setProjectPage(1);
  };

  const handleDeleteVessel = async () => {
    if (!vessel) return;
    try {
      await deleteVessel.mutateAsync(vessel.id);
      toast.success(`Deleted ${vessel.name}`);
      navigate("/vessels");
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        (err instanceof ApiError && err.statusCode === 409) ||
        errMsg.includes("projects_vessel_id_fkey") ||
        errMsg.includes("foreign key") ||
        errMsg.includes("violates RESTRICT")
      ) {
        toast.error(
          lang === "th"
            ? "ไม่สามารถลบเรือได้ เนื่องจากยังมีโครงการผูกอยู่กับเรือลำนี้"
            : "Cannot delete vessel while projects are still attached",
        );
      } else {
        toast.error(
          err instanceof ApiError
            ? err.message
            : lang === "th"
              ? "ไม่สามารถลบเรือได้"
              : "Failed to delete vessel",
        );
      }
    }
  };

  if (isLoading) {
    return <div className="h-40 animate-pulse bg-chrome" />;
  }
  if (isError && !vessel) {
    return (
      <div className="mx-auto max-w-[640px] px-5 py-8">
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load vessel"
          description={error instanceof ApiError ? error.message : "Check the backend connection."}
          action={
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }
  if (!vessel) {
    return <div className="p-10 text-center text-sm text-ink-muted">Vessel not found.</div>;
  }

  return (
    <div>
      <Breadcrumb items={[{ label: lang === "th" ? "รายชื่อเรือ" : "Vessels", to: "/vessels" }, { label: vessel.name }]} />

      <div className="mx-auto max-w-[1040px] px-4 sm:px-5 py-4 sm:py-6">
        <PageHeader
          title={vessel.name}
          backTo="/vessels"
          backTitle={lang === "th" ? "กลับไปหน้ารายชื่อเรือ" : "Back to vessels"}
          description={lang === "th" ? "โครงการซ่อมบำรุงและประวัติการเข้าอู่เรือ" : "Repair projects & maintenance visits"}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {activeTab === "projects" && (
                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                  <Input
                    data-page-search="true"
                    className="h-8 pl-8 pr-7 text-xs"
                    placeholder="Search projects…"
                    value={projectSearch}
                    onChange={(e) => handleSearchChange(e.target.value)}
                  />
                  {projectSearch && (
                    <button
                      type="button"
                      onClick={() => handleSearchChange("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                      aria-label="Clear search"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
              {canCreateProject && (
                <Button size="sm" variant="primary" onClick={() => setNewProjectOpen(true)}>
                  <Plus className="h-4 w-4" />
                  New Project
                </Button>
              )}
              {(canUpdateProject || canDeleteProject) && <div className="h-4 w-px bg-line/80 mx-0.5" />}
              {canUpdateProject && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditVesselOpen(true)}
                  title="Edit vessel"
                  aria-label="Edit vessel"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              )}
              {canDeleteProject && (
                <ConfirmPopover
                  trigger={
                    <Button
                      size="sm"
                      variant="secondary"
                      className="text-danger hover:bg-danger-tint"
                      title="Delete vessel"
                      aria-label="Delete vessel"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  }
                  title={`Delete ${vessel.name}?`}
                  description={
                    projects && projects.length > 0
                      ? `Cannot delete vessel: It still has ${projects.length} project(s) attached. Please delete or reassign them first.`
                      : "A vessel with projects still attached can't be deleted."
                  }
                  confirmDisabled={Boolean(projects && projects.length > 0)}
                  loading={deleteVessel.isPending}
                  onConfirm={handleDeleteVessel}
                />
              )}
            </div>
          }
        />

        {/* Vessel KPI Metrics */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-ink-muted">
              <FolderKanban className="h-4 w-4 text-accent" />
              <span className="text-[12px] font-medium">{t.vesselDetail.totalProjects}</span>
            </div>
            <div className="mt-1 text-xl font-bold text-ink">{vesselStats.total} {t.common.items}</div>
          </div>
          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-ink-muted">
              <Clock className="h-4 w-4 text-accent" />
              <span className="text-[12px] font-medium">{t.vesselDetail.activeProjects}</span>
            </div>
            <div className="mt-1 text-xl font-bold text-ink">{vesselStats.active} {t.common.items}</div>
          </div>
          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center gap-2 text-ink-muted">
              <DollarSign className="h-4 w-4 text-accent" />
              <span className="text-[12px] font-medium">
                {vesselStats.totalActualCost > 0
                  ? `${t.vesselDetail.totalBudget} / ${lang === "th" ? "ใช้จริง" : "Actual"}`
                  : t.vesselDetail.totalBudget}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-2 flex-wrap">
              <span className="text-xl font-bold text-ink">
                {currencySymbol}{vesselStats.totalBudget.toLocaleString()}
              </span>
              {vesselStats.totalActualCost > 0 && (
                <span
                  className={cn(
                    "font-mono text-[12px] font-semibold",
                    vesselStats.totalBudget > 0 && vesselStats.totalActualCost > vesselStats.totalBudget
                      ? "text-rose-600"
                      : "text-emerald-700",
                  )}
                >
                  ({lang === "th" ? "ใช้จริง" : "Actual"} {currencySymbol}{vesselStats.totalActualCost.toLocaleString()})
                </span>
              )}
            </div>
            {(vesselStats.totalGasCost > 0 || vesselStats.totalPartsCost > 0 || vesselStats.totalTechHours > 0) && (
              <div className="mt-0.5 text-[11px] font-mono text-ink-faint">
                Gas {currencySymbol}{vesselStats.totalGasCost.toLocaleString()} ·{" "}
                {lang === "th" ? "อะไหล่" : "Parts"} {currencySymbol}{vesselStats.totalPartsCost.toLocaleString()} ·{" "}
                {vesselStats.totalTechHours}{lang === "th" ? " ชม." : "h"}
              </div>
            )}
          </div>
          <div className="rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-xs">
            <div className="flex items-center justify-between gap-2 text-ink-muted">
              <div className="flex items-center gap-2 min-w-0">
                {profitStats.effectiveRevenue === 0 ? (
                  <TrendingUp className="h-4 w-4 text-ink-faint shrink-0" />
                ) : profitStats.grossProfit >= 0 ? (
                  <TrendingUp className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <TrendingDown className="h-4 w-4 text-rose-600 shrink-0" />
                )}
                <span className="text-[12px] font-medium truncate">
                  {lang === "th" ? "กำไรขั้นต้น (Est. Profit)" : "Est. Gross Profit"}
                </span>
              </div>
              {profitStats.effectiveRevenue > 0 && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold",
                    profitStats.grossProfit >= 0
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-rose-50 text-rose-600",
                  )}
                >
                  {profitStats.marginPct}%
                </span>
              )}
            </div>
            <div
              className={cn(
                "mt-1 text-xl font-bold font-mono",
                profitStats.effectiveRevenue === 0
                  ? "text-ink"
                  : profitStats.grossProfit >= 0
                    ? "text-emerald-700"
                    : "text-rose-600",
              )}
            >
              {profitStats.effectiveRevenue > 0
                ? `${profitStats.grossProfit >= 0 ? "" : "-"}${currencySymbol}${Math.abs(profitStats.grossProfit).toLocaleString()}`
                : "—"}
            </div>
            {profitStats.effectiveRevenue > 0 && (
              <div className="mt-0.5 truncate text-[11px] font-mono text-ink-faint">
                {profitStats.sourceType === "qt"
                  ? lang === "th"
                    ? `รายรับ (QT) ${currencySymbol}${profitStats.effectiveRevenue.toLocaleString()}`
                    : `Rev (QT) ${currencySymbol}${profitStats.effectiveRevenue.toLocaleString()}`
                  : lang === "th"
                    ? `รายรับ (งบ) ${currencySymbol}${profitStats.effectiveRevenue.toLocaleString()}`
                    : `Rev (Budget) ${currencySymbol}${profitStats.effectiveRevenue.toLocaleString()}`}
                {vesselStats.totalActualCost > 0
                  ? ` − ${currencySymbol}${vesselStats.totalActualCost.toLocaleString()}`
                  : ""}
              </div>
            )}
          </div>
        </div>

        {canReadSales && (
          <div className="mt-5 border-b border-line pb-3">
            <SegmentedControl
              ariaLabel={lang === "th" ? "หมวดหมู่ข้อมูลเรือ" : "Vessel sections"}
              value={activeTab}
              onChange={setActiveTab}
              options={[
                {
                  value: "projects",
                  label: lang === "th" ? "โครงการซ่อม" : "Projects",
                  icon: FolderKanban,
                  count: projects?.length ?? 0,
                },
                {
                  value: "quotations",
                  label: lang === "th" ? "ใบเสนอราคา" : "Quotations",
                  icon: FileText,
                  count: quotations.length,
                },
              ]}
            />
          </div>
        )}

        {activeTab === "quotations" && canReadSales ? (
          quotationsLoading ? (
            <div className="mt-5 h-32 animate-pulse rounded-(--radius-lg) bg-chrome" />
          ) : quotations.length === 0 ? (
            <Panel className="mt-5">
              <EmptyState
                icon={FileText}
                title={lang === "th" ? "ยังไม่มีใบเสนอราคาสำหรับเรือลำนี้" : "No quotations for this vessel"}
                description={
                  lang === "th"
                    ? "ใบเสนอราคาที่ฝ่ายขายผูกกับเรือลำนี้ในระบบ EMS จะแสดงที่นี่โดยอัตโนมัติ"
                    : "Sales quotations linked to this vessel in EMS will appear here automatically."
                }
              />
            </Panel>
          ) : (
            <div className="mt-5 overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-4 sm:pl-5">{lang === "th" ? "เลขที่" : "Quotation #"}</TableHead>
                    <TableHead>{lang === "th" ? "โครงการ / รายละเอียด" : "Project / Description"}</TableHead>
                    <TableHead className="hidden sm:table-cell">{lang === "th" ? "ลูกค้า" : "Client"}</TableHead>
                    <TableHead className="hidden md:table-cell">{lang === "th" ? "วันที่ออก" : "Issue Date"}</TableHead>
                    <TableHead>{lang === "th" ? "มูลค่า" : "Total"}</TableHead>
                    <TableHead className="pr-4 text-right">{t.common.status}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {quotations.map((q) => (
                    <TableRow
                      key={q.id}
                      onClick={() => setSelectedQuotationId(q.id)}
                      className="cursor-pointer hover:bg-accent-tint/30"
                    >
                      <TableCell className="pl-4 sm:pl-5 font-mono text-[12.5px] font-bold text-accent">
                        {q.number}
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-ink">{q.projectName || q.description || "—"}</div>
                        {q.projectName && q.description && (
                          <div className="text-[11.5px] text-ink-muted line-clamp-1">{q.description}</div>
                        )}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell text-[13px] text-ink-muted">
                        {q.customerCompany || q.customerName || "—"}
                      </TableCell>
                      <TableCell className="hidden md:table-cell font-mono text-[12px] text-ink-muted">
                        {q.issueDate || "—"}
                        {q.validUntil ? ` → ${q.validUntil}` : ""}
                      </TableCell>
                      <TableCell className="font-mono text-[13px] font-semibold text-ink">
                        {q.currency === "THB" ? "฿" : `${q.currency} `}
                        {q.total.toLocaleString()}
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                            q.status === "approved" || q.status === "accepted" || q.status === "converted"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : q.status === "sent"
                                ? "border-sky-200 bg-sky-50 text-sky-800"
                                : q.status === "rejected" || q.status === "expired"
                                  ? "border-rose-200 bg-rose-50 text-rose-800"
                                  : "border-slate-200 bg-slate-100 text-slate-700"
                          }`}
                        >
                          {q.status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )
        ) : projectsLoading ? (
          <div className="mt-5 h-32 animate-pulse rounded-(--radius-lg) bg-chrome" />
        ) : projectsError ? (
          <Panel className="mt-5">
            <EmptyState
              icon={AlertTriangle}
              title="Couldn't load projects"
              description={projectsErrorObj instanceof ApiError ? projectsErrorObj.message : "Check the backend connection."}
              action={
                <Button size="sm" variant="secondary" onClick={() => refetchProjects()}>
                  {t.common.tryAgain}
                </Button>
              }
            />
          </Panel>
        ) : filteredProjects.length === 0 ? (
          <Panel className="mt-5">
            <EmptyState
              icon={FolderKanban}
              title={projectSearch ? "No matching projects" : t.vesselDetail.noProjects}
              description={projectSearch ? "Try searching with a different keyword." : t.vesselDetail.noProjectsDesc}
              action={
                !projectSearch && canCreateProject ? (
                  <Button size="sm" variant="primary" onClick={() => setNewProjectOpen(true)}>
                    <Plus className="h-4 w-4" />
                    {t.vesselDetail.newProject}
                  </Button>
                ) : undefined
              }
            />
          </Panel>
        ) : (
          <div className="mt-5 overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4 sm:pl-5">{t.vesselDetail.projectName}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t.vesselDetail.clientOwner}</TableHead>
                  <TableHead>{t.common.status}</TableHead>
                  <TableHead className="hidden md:table-cell">{t.common.priority}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t.vesselDetail.berthSchedule}</TableHead>
                  <TableHead className="hidden sm:table-cell">{t.vesselDetail.budget}</TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">{t.common.actions}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedProjects.map((p) => (
                  <ProjectRow
                    key={p.id}
                    vesselId={vesselId!}
                    project={p}
                    clients={clients}
                    actualCost={projectCostMap.get(p.id)?.actualCost ?? 0}
                    canUpdate={canUpdateProject}
                  />
                ))}
              </TableBody>
            </Table>
            <Pagination
              currentPage={safeProjectPage}
              totalPages={totalPages}
              totalItems={filteredProjects.length}
              pageSize={PAGE_SIZE}
              onPageChange={setProjectPage}
            />
          </div>
        )}
      </div>

      <VesselDrawer open={editVesselOpen} onOpenChange={setEditVesselOpen} vessel={vessel} />
      <ProjectDrawer open={newProjectOpen} onOpenChange={setNewProjectOpen} vesselId={vesselId!} />
      <QuotationDetailDrawer
        quotationId={selectedQuotationId}
        open={Boolean(selectedQuotationId)}
        onOpenChange={(open) => {
          if (!open) setSelectedQuotationId(null);
        }}
      />
    </div>
  );
}
