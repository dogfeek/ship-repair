import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
import { useVesselProject, useDeleteVesselProject } from "@/api/vessel-projects.ts";
import { useVessel } from "@/api/vessels.ts";
import {
  useProjectWorkOrders,
  useUpdateProjectWorkOrder,
  useDeleteProjectWorkOrder,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUSES,
  type ProjectWorkOrder,
} from "@/api/project-work-orders.ts";
import { useClients } from "@/api/clients.ts";
import { ApiError } from "@/api/client.ts";

const PAGE_SIZE = 10;

function WorkOrderRow({ projectId, workOrder, onEdit }: { projectId: string; workOrder: ProjectWorkOrder; onEdit: () => void }) {
  const update = useUpdateProjectWorkOrder(projectId, workOrder.id);
  const del = useDeleteProjectWorkOrder(projectId);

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
      toast.success(`Deleted ${workOrder.number}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete work order");
    }
  };

  return (
    <TableRow className="group">
      <TableCell className="pl-5">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-(--radius-md) border border-accent/20 bg-accent-tint text-accent">
            <ClipboardList className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <button
              onClick={onEdit}
              className="block truncate text-[14px] font-semibold text-ink hover:text-accent hover:underline text-left"
            >
              {workOrder.title}
            </button>
            <span className="font-mono text-[11px] text-ink-muted">#{workOrder.number}</span>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <InlineEnumCell kind="status" value={workOrder.status} options={WORK_ORDER_STATUSES} onChange={(v) => patch("status", v)} disabled={update.isPending} />
      </TableCell>
      <TableCell>
        <InlineEnumCell kind="priority" value={workOrder.priority} options={WORK_ORDER_PRIORITIES} onChange={(v) => patch("priority", v)} disabled={update.isPending} />
      </TableCell>
      <TableCell className="font-mono text-[12px] text-ink-muted">
        <div className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-ink-faint" />
          <span>{workOrder.scheduleStart} → {workOrder.scheduleEnd}</span>
        </div>
      </TableCell>
      <TableCell>
        <TechnicianCell projectId={projectId} workOrder={workOrder} />
      </TableCell>
      <TableCell className="pr-4 text-right">
        <div className="flex items-center justify-end gap-1">
          <button
            onClick={onEdit}
            className="rounded-(--radius-sm) p-1.5 text-ink-faint transition hover:bg-surface hover:text-ink active:scale-90"
            aria-label="Edit work order"
            title="Edit work order"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <ConfirmPopover
            trigger={
              <button
                className="rounded-(--radius-sm) p-1.5 text-ink-faint transition hover:bg-danger-tint hover:text-danger active:scale-90"
                aria-label="Delete work order"
                title="Delete work order"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            }
            title={`Delete ${workOrder.number}?`}
            loading={del.isPending}
            onConfirm={handleDelete}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

export default function ProjectDetailPage() {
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
  const deleteProject = useDeleteVesselProject(vesselId ?? "");

  const [woSearch, setWoSearch] = useState("");
  const [woPage, setWoPage] = useState(1);
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [workOrderDrawer, setWorkOrderDrawer] = useState<{ open: boolean; workOrder: ProjectWorkOrder | null }>({ open: false, workOrder: null });

  const client = useMemo(() => clients?.find((c) => c.id === project?.clientId), [clients, project]);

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
        w.technicians.some((t) => t.name.toLowerCase().includes(q)),
    );
  }, [workOrders, woSearch]);

  const totalPages = Math.ceil(filteredWorkOrders.length / PAGE_SIZE) || 1;

  const paginatedWorkOrders = useMemo(() => {
    const start = (woPage - 1) * PAGE_SIZE;
    return filteredWorkOrders.slice(start, start + PAGE_SIZE);
  }, [filteredWorkOrders, woPage]);

  const handleWoSearchChange = (val: string) => {
    setWoSearch(val);
    setWoPage(1);
  };

  const handleDeleteProject = async () => {
    if (!project) return;
    try {
      await deleteProject.mutateAsync(project.id);
      toast.success(`Deleted ${project.name}`);
      navigate(`/vessels/${vesselId}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete project");
    }
  };

  if (isLoading) return <div className="h-40 animate-pulse bg-chrome" />;
  if (isError) {
    return (
      <div className="mx-auto max-w-[640px] px-5 py-8">
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load project"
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
  if (!project) return <div className="p-10 text-center text-sm text-ink-muted">Project not found.</div>;

  const facts: { label: string; value: React.ReactNode }[] = [
    { label: "Owner", value: project.ownerName },
    { label: "Port", value: project.portName },
    { label: "Berth Arrival", value: project.berthArrivalDate },
    { label: "Berth Departure", value: project.berthDepartureDate },
    { label: "Client", value: client?.name },
    { label: "Budget", value: project.budget ? `$${Number(project.budget).toLocaleString()}` : undefined },
  ].filter((f) => f.value);

  return (
    <div>
      <Breadcrumb
        items={[
          { label: "Vessels", to: "/vessels" },
          { label: vessel?.name ?? "Vessel", to: `/vessels/${vesselId}` },
          { label: project.name },
        ]}
      />

      <div className="mx-auto max-w-[1040px] px-5 py-6">
        <PageHeader
          title={project.name}
          leading={<span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} />}
          actions={
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setEditProjectOpen(true)}
                title="Edit project"
                aria-label="Edit project"
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <ConfirmPopover
                trigger={
                  <Button
                    size="sm"
                    variant="secondary"
                    className="text-danger hover:bg-danger-tint"
                    title="Delete project"
                    aria-label="Delete project"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                }
                title={`Delete ${project.name}?`}
                description={
                  workOrders && workOrders.length > 0
                    ? `Cannot delete project: It still has ${workOrders.length} work order(s) attached. Please delete them first.`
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

        <div className="mb-4 mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-label text-[14px] font-medium uppercase tracking-[0.12em] text-ink">
              Work Orders
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
              <Input
                className="h-8 pl-8 pr-7 text-xs"
                placeholder="Search orders or tech…"
                value={woSearch}
                onChange={(e) => handleWoSearchChange(e.target.value)}
              />
              {woSearch && (
                <button
                  type="button"
                  onClick={() => handleWoSearchChange("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                  aria-label="Clear search"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
            <Button size="sm" variant="primary" onClick={() => setWorkOrderDrawer({ open: true, workOrder: null })}>
              <Plus className="h-4 w-4" />
              New Work Order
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
                  Try again
                </Button>
              }
            />
          </Panel>
        ) : filteredWorkOrders.length === 0 ? (
          <Panel>
            <EmptyState
              icon={ClipboardList}
              title={woSearch ? "No matching work orders" : "No work orders yet"}
              description={woSearch ? "Try searching with a different keyword." : "Create this project's first work order."}
              action={
                !woSearch && (
                  <Button size="sm" variant="primary" onClick={() => setWorkOrderDrawer({ open: true, workOrder: null })}>
                    <Plus className="h-4 w-4" />
                    New Work Order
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
                  <TableHead className="pl-5 w-[32%]">Work Order</TableHead>
                  <TableHead className="w-[14%]">Status</TableHead>
                  <TableHead className="w-[12%]">Priority</TableHead>
                  <TableHead className="w-[18%]">Schedule</TableHead>
                  <TableHead className="w-[16%]">Technicians</TableHead>
                  <TableHead className="w-[8%] pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedWorkOrders.map((w) => (
                  <WorkOrderRow key={w.id} projectId={projectId!} workOrder={w} onEdit={() => setWorkOrderDrawer({ open: true, workOrder: w })} />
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

      <ProjectDrawer open={editProjectOpen} onOpenChange={setEditProjectOpen} vesselId={vesselId!} project={project} />
      <WorkOrderDrawer
        open={workOrderDrawer.open}
        onOpenChange={(open) => setWorkOrderDrawer((prev) => ({ ...prev, open }))}
        projectId={projectId!}
        workOrder={workOrderDrawer.workOrder}
      />
    </div>
  );
}
