import { useState, useMemo } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  User,
  Wrench,
  Package,
  ShieldCheck,
  AlertCircle,
  Sun,
  Sunrise,
  Sunset,
} from "lucide-react";
import { Breadcrumb } from "@/components/Breadcrumb.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { InlineEnumCell } from "@/components/InlineEnumCell.tsx";
import {
  useProjectWorkOrder,
  useUpdateProjectWorkOrder,
  WORK_ORDER_PRIORITIES,
  WORK_ORDER_STATUSES,
  JOB_SYSTEM_LABELS,
  WORK_NATURE_LABELS,
  type JobSystem,
  type WorkNature,
} from "@/api/project-work-orders.ts";
import { useVessel } from "@/api/vessels.ts";
import { useVesselProject } from "@/api/vessel-projects.ts";
import { useWorkTypes } from "@/api/work-types.ts";
import {
  useWorkOrderDispatches,
  useUpdateDispatch,
  useDeleteDispatch,
  DISPATCH_STATUS_LABELS,
  DISPATCH_ROLE_LABELS,
  type TechnicianDispatch,
  type DispatchStatus,
  type DispatchRole,
} from "@/api/technician-dispatches.ts";
import { useProjectJobParts, type JobPart } from "@/api/job-parts.ts";
import { useProjectQcInspections, useProjectTechnicianReports } from "@/api/project-qc.ts";
import { DispatchTechnicianDrawer } from "@/components/drawers/DispatchTechnicianDrawer.tsx";
import { WorkOrderDrawer } from "@/components/drawers/WorkOrderDrawer.tsx";
import { JobPartDrawer } from "@/components/drawers/JobPartDrawer.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";
import { toast } from "sonner";
import { ApiError } from "@/api/client.ts";

export default function WorkOrderDetailPage() {
  const { vesselId = "", projectId = "", workOrderId = "" } = useParams();
  const navigate = useNavigate();
  const { lang, t } = useLanguage();

  const { data: vessel } = useVessel(vesselId);
  const { data: project } = useVesselProject(vesselId, projectId);
  const { data: workOrder, isLoading, isError, refetch } = useProjectWorkOrder(projectId, workOrderId);
  const { data: workTypes = [] } = useWorkTypes();
  const { data: dispatches = [] } = useWorkOrderDispatches(workOrderId);
  const { data: jobParts = [] } = useProjectJobParts(projectId);
  const { data: qcInspections = [] } = useProjectQcInspections(projectId);
  const { data: techReports = [] } = useProjectTechnicianReports(projectId);

  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrderId);
  const updateDispatch = useUpdateDispatch();
  const deleteDispatch = useDeleteDispatch();

  const [activeTab, setActiveTab] = useState<"dispatches" | "scope" | "parts" | "qc">("dispatches");
  const [dispatchDrawerOpen, setDispatchDrawerOpen] = useState(false);
  const [editingDispatch, setEditingDispatch] = useState<TechnicianDispatch | null>(null);
  const [workOrderDrawerOpen, setWorkOrderDrawerOpen] = useState(false);
  const [jobPartDrawerOpen, setJobPartDrawerOpen] = useState(false);

  const workTypeName = useMemo(() => {
    if (!workOrder?.workTypeId) return null;
    return workTypes.find((wt) => wt.id === workOrder.workTypeId)?.name;
  }, [workOrder?.workTypeId, workTypes]);

  const patchWorkOrder = async (field: "status" | "priority", value: string) => {
    try {
      await updateWorkOrder.mutateAsync({ [field]: value } as never);
      toast.success(lang === "th" ? "อัปเดตสถานะสำเร็จ" : "Updated successfully");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  const handleUpdateDispatchStatus = async (dispatchId: string, status: DispatchStatus) => {
    try {
      await updateDispatch.mutateAsync({ id: dispatchId, status });
      toast.success(lang === "th" ? "อัปเดตสถานะงานช่างเรียบร้อย" : "Dispatch status updated");
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาด" : "Failed to update");
    }
  };

  const handleDeleteDispatch = async (dispatchId: string) => {
    try {
      await deleteDispatch.mutateAsync(dispatchId);
      toast.success(lang === "th" ? "ลบการมอบหมายงานเรียบร้อย" : "Dispatch removed");
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาด" : "Failed to remove");
    }
  };

  const openNewDispatch = () => {
    setEditingDispatch(null);
    setDispatchDrawerOpen(true);
  };

  const openEditDispatch = (disp: TechnicianDispatch) => {
    setEditingDispatch(disp);
    setDispatchDrawerOpen(true);
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1400px] p-8 text-center text-ink-muted">
        {lang === "th" ? "กำลังโหลดข้อมูลใบสั่งงาน…" : "Loading work order details…"}
      </div>
    );
  }

  if (isError || !workOrder) {
    return (
      <div className="mx-auto max-w-[1400px] p-8 text-center">
        <p className="text-danger">{lang === "th" ? "ไม่พบข้อมูลใบสั่งงาน" : "Work order not found"}</p>
        <Button onClick={() => refetch()} className="mt-4">
          {t.common.tryAgain}
        </Button>
      </div>
    );
  }

  const jobSys = workOrder.jobSystem as JobSystem | undefined;
  const jobSystemLabel = jobSys && JOB_SYSTEM_LABELS[jobSys] ? JOB_SYSTEM_LABELS[jobSys][lang] : null;

  const workNat = workOrder.workNature as WorkNature | undefined;
  const workNatureLabel = workNat && WORK_NATURE_LABELS[workNat] ? WORK_NATURE_LABELS[workNat][lang] : null;

  const progressVal = workOrder.progress ?? (workOrder.status === "completed" ? 100 : workOrder.status === "in_progress" ? 50 : 0);

  // Total hours dispatched
  const totalDispatchedHours = dispatches.reduce((acc, d) => acc + (d.status !== "cancelled" ? d.hours : 0), 0);

  // Parts filtered strictly for this specific work order
  const relatedParts = (jobParts as JobPart[]).filter((p: JobPart) => p.workOrderId === workOrderId);

  return (
    <div className="min-h-full pb-16">
      {/* Breadcrumb Navigation */}
      <Breadcrumb
        items={[
          { label: t.nav.vessels, to: "/vessels" },
          { label: vessel?.name ?? (lang === "th" ? "เรือ" : "Vessel"), to: `/vessels/${vesselId}` },
          { label: project?.name ?? (lang === "th" ? "โครงการ" : "Project"), to: `/vessels/${vesselId}/projects/${projectId}` },
          { label: `#${workOrder.number} - ${workOrder.title}` },
        ]}
      />

      <div className="mx-auto max-w-[1400px] px-5 pt-6">
        {/* Top Action Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/vessels/${vesselId}/projects/${projectId}`)}
              className="flex h-9 w-9 items-center justify-center rounded-(--radius-md) border border-line bg-surface text-ink-muted transition hover:bg-chrome hover:text-ink"
              title={lang === "th" ? "กลับไปหน้าโครงการ" : "Back to project"}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[13px] font-semibold text-accent">#{workOrder.number}</span>
                {workOrder.billable && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40">
                    {t.projectDetail.orders.billable}
                  </span>
                )}
                {jobSystemLabel && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-accent-tint text-accent">
                    {jobSystemLabel}
                  </span>
                )}
              </div>
              <h1 className="mt-1 font-display text-[28px] font-semibold text-ink leading-tight">
                {workOrder.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              onClick={openNewDispatch}
              className="gap-2 bg-accent text-white shadow-xs hover:bg-accent/90"
            >
              <Plus className="h-4 w-4" />
              {lang === "th" ? "กระจายงานให้ช่าง (08:00 - 17:00)" : "Dispatch Technician"}
            </Button>

            <Button
              variant="secondary"
              onClick={() => setWorkOrderDrawerOpen(true)}
              className="gap-1.5"
            >
              <Pencil className="h-3.5 w-3.5" />
              {t.common.edit}
            </Button>
          </div>
        </div>

        {/* KPI & Status Overview Cards */}
        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {/* Status & Priority */}
          <div className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{t.common.status} / {t.common.priority}</p>
            <div className="mt-2.5 flex items-center gap-2 flex-wrap">
              <InlineEnumCell
                kind="status"
                value={workOrder.status}
                options={WORK_ORDER_STATUSES}
                onChange={(v) => patchWorkOrder("status", v)}
                disabled={updateWorkOrder.isPending}
              />
              <InlineEnumCell
                kind="priority"
                value={workOrder.priority}
                options={WORK_ORDER_PRIORITIES}
                onChange={(v) => patchWorkOrder("priority", v)}
                disabled={updateWorkOrder.isPending}
              />
            </div>
          </div>

          {/* Progress */}
          <div className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{t.projectDetail.orders.progress}</p>
              <span className="font-mono text-[14px] font-bold text-accent">{progressVal}%</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-chrome">
              <div
                className={cn(
                  "h-full transition-all duration-300",
                  progressVal === 100 ? "bg-emerald-500" : "bg-accent",
                )}
                style={{ width: `${Math.min(100, Math.max(0, progressVal))}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-ink-faint">
              {progressVal === 100
                ? (lang === "th" ? "งานเสร็จสมบูรณ์" : "Fully Completed")
                : progressVal > 0
                ? (lang === "th" ? "กำลังดำเนินการซ่อม" : "Under Active Repair")
                : (lang === "th" ? "รอดำเนินการ" : "Pending Start")}
            </p>
          </div>

          {/* Schedule */}
          <div className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">{t.common.schedule}</p>
            <div className="mt-2 flex items-center gap-1.5 font-mono text-[13px] font-semibold text-ink">
              <Calendar className="h-4 w-4 text-accent" />
              <span>{workOrder.scheduleStart}</span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-ink-muted">
              {lang === "th" ? "ถึง" : "to"} {workOrder.scheduleEnd}
            </p>
          </div>

          {/* Working Hours (Estimated vs Dispatched) */}
          <div className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              {lang === "th" ? "ชั่วโมงทำงาน / มอบหมาย" : "Working Hours"}
            </p>
            <div className="mt-2 flex items-baseline gap-1 font-mono text-[18px] font-bold text-ink">
              <Clock className="h-4 w-4 text-amber-500 self-center" />
              <span>{totalDispatchedHours}</span>
              <span className="text-[12px] font-normal text-ink-muted">/ {workOrder.estimatedHours ?? "—"} {t.common.hours}</span>
            </div>
            <p className="mt-1 text-[11px] text-ink-faint">
              {lang === "th" ? `กระจายงานแล้ว ${dispatches.length} กะ` : `${dispatches.length} shifts assigned`}
            </p>
          </div>

          {/* Budget / Cost */}
          <div className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              {lang === "th" ? "ต้นทุน & ค่าใช้จ่าย" : "Estimated Cost"}
            </p>
            <div className="mt-2 font-mono text-[18px] font-bold text-ink">
              {t.common.currency}{workOrder.estimatedCost ? Number(workOrder.estimatedCost).toLocaleString() : "—"}
            </div>
            <p className="mt-1 text-[11px] text-ink-faint">
              {workOrder.actualCost
                ? `${lang === "th" ? "ใช้จริง:" : "Actual:"} ${t.common.currency}${Number(workOrder.actualCost).toLocaleString()}`
                : (lang === "th" ? "ยังไม่มีบันทึกต้นทุนจริง" : "No actual cost recorded")}
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="mb-6 flex border-b border-line">
          <button
            onClick={() => setActiveTab("dispatches")}
            className={cn(
              "flex items-center gap-2 border-b-2 px-5 py-3 text-[14px] font-semibold transition",
              activeTab === "dispatches"
                ? "border-focus-ring text-accent font-bold"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <Clock className="h-4 w-4" />
            <span>{lang === "th" ? "การกระจายงานให้ช่าง (08:00 - 17:00)" : "Technician Dispatches (08:00 - 17:00)"}</span>
            <span className="rounded-full bg-accent-tint px-2 py-0.5 text-[11px] font-mono text-accent">
              {dispatches.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("scope")}
            className={cn(
              "flex items-center gap-2 border-b-2 px-5 py-3 text-[14px] font-semibold transition",
              activeTab === "scope"
                ? "border-focus-ring text-accent font-bold"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <Wrench className="h-4 w-4" />
            <span>{lang === "th" ? "ขอบเขตงาน & ระบบเรือ" : "Scope & Vessel Systems"}</span>
          </button>

          <button
            onClick={() => setActiveTab("parts")}
            className={cn(
              "flex items-center gap-2 border-b-2 px-5 py-3 text-[14px] font-semibold transition",
              activeTab === "parts"
                ? "border-focus-ring text-accent font-bold"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <Package className="h-4 w-4" />
            <span>{lang === "th" ? "อะไหล่ & อุปกรณ์" : "Job Parts & Materials"}</span>
            <span className="rounded-full bg-chrome px-2 py-0.5 text-[11px] font-mono text-ink-muted">
              {relatedParts.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("qc")}
            className={cn(
              "flex items-center gap-2 border-b-2 px-5 py-3 text-[14px] font-semibold transition",
              activeTab === "qc"
                ? "border-focus-ring text-accent font-bold"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{lang === "th" ? "รายงานช่าง & ตรวจ QC" : "Tech Reports & QC"}</span>
          </button>
        </div>

        {/* TAB 1: TECHNICIAN DISPATCHES (08:00 - 17:00) */}
        {activeTab === "dispatches" && (
          <div className="space-y-6">
            {/* Visual Working Hours & Dispatch Header */}
            <div className="rounded-(--radius-lg) border border-accent/20 bg-linear-to-r from-accent-tint/40 via-surface to-surface p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-[18px] font-semibold text-ink">
                    <Sun className="h-5 w-5 text-amber-500" />
                    <span>
                      {lang === "th"
                        ? "ตารางเวลาการกระจายงานช่างซ่อมบำรุง (รอบปฏิบัติงาน 08:00 - 17:00 น.)"
                        : "Technician Working Schedule (Operating Hours: 08:00 - 17:00)"}
                    </span>
                  </h3>
                  <p className="mt-1 text-[13px] text-ink-muted">
                    {lang === "th"
                      ? "กำหนดช่างผู้รับผิดชอบ, วันที่ และช่วงเวลาปฏิบัติงาน (เช้า 08:00-12:00 / บ่าย 13:00-17:00 หรือเต็มวัน)"
                      : "Assign technicians, working dates, and time slots (Morning 08:00-12:00 / Afternoon 13:00-17:00 or Full Day)"}
                  </p>
                </div>

                <Button
                  onClick={openNewDispatch}
                  className="gap-2 bg-accent text-white hover:bg-accent/90"
                >
                  <Plus className="h-4 w-4" />
                  {lang === "th" ? "+ กระจายงานให้ช่าง" : "+ Dispatch Technician"}
                </Button>
              </div>

              {/* Visual Schedule Timeline Bar */}
              <div className="mt-5 rounded-(--radius-md) border border-line bg-surface p-4">
                <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
                  <span className="flex items-center gap-1 text-accent">
                    <Sunrise className="h-3.5 w-3.5" /> 08:00 น. เริ่มงาน
                  </span>
                  <span className="text-ink-faint">10:00 น.</span>
                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-600 font-mono">12:00 - 13:00 พักเที่ยง</span>
                  <span className="text-ink-faint">15:00 น.</span>
                  <span className="flex items-center gap-1 text-rose-500">
                    <Sunset className="h-3.5 w-3.5" /> 17:00 น. เลิกงาน
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="rounded bg-blue-500/10 p-2 text-center text-[11px] font-medium text-blue-700 dark:text-blue-300 border border-blue-200">
                    {lang === "th" ? "ช่วงเช้า: 08:00 - 12:00 น. (4 ชั่วโมง)" : "Morning: 08:00 - 12:00 (4 hours)"}
                  </div>
                  <div className="rounded bg-emerald-500/10 p-2 text-center text-[11px] font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-200">
                    {lang === "th" ? "ช่วงบ่าย: 13:00 - 17:00 น. (4 ชั่วโมง)" : "Afternoon: 13:00 - 17:00 (4 hours)"}
                  </div>
                </div>
              </div>
            </div>

            {/* Dispatches List */}
            {dispatches.length === 0 ? (
              <div className="rounded-(--radius-lg) border border-dashed border-line bg-surface/50 p-12 text-center">
                <Clock className="mx-auto h-10 w-10 text-ink-faint" />
                <h3 className="mt-3 font-semibold text-ink">
                  {lang === "th" ? "ยังไม่มีการกระจายงานให้ช่าง" : "No technician dispatches scheduled"}
                </h3>
                <p className="mt-1 text-[13px] text-ink-muted max-w-md mx-auto">
                  {lang === "th"
                    ? "คุณสามารถกำหนดช่างและจัดสรรช่วงเวลาระหว่าง 08:00 - 17:00 ให้ช่างเข้ามาปฏิบัติงานใบสั่งงานนี้ได้"
                    : "Assign technicians with working time slots between 08:00 and 17:00 to start this work order."}
                </p>
                <Button onClick={openNewDispatch} className="mt-4 gap-2">
                  <Plus className="h-4 w-4" />
                  {lang === "th" ? "กระจายงานช่างคนแรก" : "Dispatch First Technician"}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {dispatches.map((disp) => {
                  const roleKey = disp.role as DispatchRole;
                  const roleLabel = DISPATCH_ROLE_LABELS[roleKey] ? DISPATCH_ROLE_LABELS[roleKey][lang] : disp.role;
                  const statusInfo = DISPATCH_STATUS_LABELS[disp.status] ?? DISPATCH_STATUS_LABELS.scheduled;

                  return (
                    <div
                      key={disp.id}
                      className="flex flex-col justify-between rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs transition hover:border-accent/40"
                    >
                      <div>
                        {/* Top: Tech Name, Role & Status */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-tint text-accent font-semibold font-mono text-[13px]">
                              {disp.technicianName.charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <h4 className="text-[14px] font-bold text-ink">{disp.technicianName}</h4>
                                <span className="text-[11px] font-medium text-ink-muted">· {roleLabel}</span>
                              </div>
                              <span className="text-[11px] text-ink-faint">
                                {lang === "th" ? "วันที่:" : "Date:"} {disp.date}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            {/* Status dropdown */}
                            <select
                              value={disp.status}
                              onChange={(e) => handleUpdateDispatchStatus(disp.id, e.target.value as DispatchStatus)}
                              className={cn(
                                "rounded px-2 py-0.5 text-[11px] font-semibold border cursor-pointer",
                                statusInfo.color,
                              )}
                            >
                              <option value="scheduled">{lang === "th" ? "ตามกำหนดการ" : "Scheduled"}</option>
                              <option value="in_progress">{lang === "th" ? "กำลังทำ" : "In Progress"}</option>
                              <option value="completed">{lang === "th" ? "เสร็จสิ้น" : "Completed"}</option>
                              <option value="cancelled">{lang === "th" ? "ยกเลิก" : "Cancelled"}</option>
                            </select>
                          </div>
                        </div>

                        {/* Middle: Working Time Badge (08:00 - 17:00) */}
                        <div className="mt-3.5 flex items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 rounded-(--radius-sm) border border-line bg-chrome px-2.5 py-1 text-[12px] font-mono font-semibold text-ink">
                            <Clock className="h-3.5 w-3.5 text-accent" />
                            <span>{disp.startTime} - {disp.endTime} น.</span>
                            <span className="text-[11px] font-normal text-ink-muted">({disp.hours} {t.common.hours})</span>
                          </div>

                          {disp.slotType === "morning" && (
                            <span className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                              <Sunrise className="h-3 w-3" /> {lang === "th" ? "ช่วงเช้า" : "Morning"}
                            </span>
                          )}
                          {disp.slotType === "afternoon" && (
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                              <Sunset className="h-3 w-3" /> {lang === "th" ? "ช่วงบ่าย" : "Afternoon"}
                            </span>
                          )}
                          {disp.slotType === "full_day" && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                              <Sun className="h-3 w-3" /> {lang === "th" ? "เต็มวัน" : "Full Day"}
                            </span>
                          )}
                        </div>

                        {/* Task Instructions */}
                        <p className="mt-3 text-[13px] text-ink-muted line-clamp-2 leading-relaxed">
                          {disp.taskDescription}
                        </p>
                      </div>

                      {/* Bottom action buttons */}
                      <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-2.5">
                        <button
                          type="button"
                          onClick={() => openEditDispatch(disp)}
                          className="inline-flex items-center gap-1.5 rounded-(--radius-sm) bg-accent-tint/60 px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white transition"
                          title={lang === "th" ? "คลิกเพื่อปรับแก้งานและเวลาช่าง" : "Edit assigned task and time"}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{lang === "th" ? "ปรับแก้งาน & เวลาช่าง" : "Edit Task & Time"}</span>
                        </button>

                        <ConfirmPopover
                          trigger={
                            <button
                              type="button"
                              className="rounded p-1 text-ink-faint hover:bg-danger-tint hover:text-danger"
                              title={t.common.delete}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          }
                          title={lang === "th" ? "ลบการมอบหมายงานนี้?" : "Remove this dispatch?"}
                          description={lang === "th" ? "ต้องการยกเลิกช่วงเวลาของช่างคนนี้ใช่หรือไม่" : "Are you sure you want to remove this shift?"}
                          onConfirm={() => handleDeleteDispatch(disp.id)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SCOPE & VESSEL SYSTEM */}
        {activeTab === "scope" && (
          <div className="rounded-(--radius-lg) border border-line bg-surface p-6 shadow-2xs space-y-6">
            <h3 className="font-display text-[18px] font-semibold text-ink">
              {lang === "th" ? "ข้อมูลจำเพาะและขอบเขตงานซ่อมบำรุง" : "Work Scope & System Specifications"}
            </h3>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "ระบบของเรือ (Ship System)" : "Ship System"}
                  </label>
                  <p className="mt-1 text-[14px] font-semibold text-ink">
                    {jobSystemLabel ?? (lang === "th" ? "ไม่ได้ระบุ" : "Not specified")}
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "ลักษณะงาน (Work Nature)" : "Work Nature"}
                  </label>
                  <p className="mt-1 text-[14px] font-semibold text-ink">
                    {workNatureLabel ?? (lang === "th" ? "ไม่ได้ระบุ" : "Not specified")}
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "ประเภทงาน (Work Type)" : "Work Type"}
                  </label>
                  <p className="mt-1 text-[14px] font-semibold text-ink">
                    {workTypeName ?? (lang === "th" ? "งานซ่อมทั่วไป" : "Standard Work Type")}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "คำอธิบายงาน (Description)" : "Description"}
                  </label>
                  <p className="mt-1 text-[13px] text-ink-muted whitespace-pre-wrap leading-relaxed">
                    {workOrder.description || (lang === "th" ? "ไม่มีคำอธิบายเพิ่มเติม" : "No description provided.")}
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {t.common.notes}
                  </label>
                  <p className="mt-1 text-[13px] text-ink-muted whitespace-pre-wrap">
                    {workOrder.notes || (lang === "th" ? "ไม่มีหมายเหตุ" : "No notes.")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: JOB PARTS & MATERIALS */}
        {activeTab === "parts" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-[18px] font-semibold text-ink">
                  {lang === "th" ? "อะไหล่และอุปกรณ์ที่ใช้สำหรับใบสั่งงานนี้" : "Job Parts & Materials Used"}
                </h3>
                <p className="text-[13px] text-ink-muted">
                  {lang === "th"
                    ? "รายการอะไหล่, ซีล, โอริง และอุปกรณ์จากคลังสินค้าหลักและจัดซื้อด่วน"
                    : "Spare parts, seals, and materials requested from warehouse or purchased"}
                </p>
              </div>

              <Button onClick={() => setJobPartDrawerOpen(true)} className="gap-2">
                <Plus className="h-4 w-4" />
                {lang === "th" ? "+ เพิ่มรายการอะไหล่" : "+ Add Part"}
              </Button>
            </div>

            {relatedParts.length === 0 ? (
              <div className="rounded-(--radius-lg) border border-dashed border-line bg-surface/50 p-8 text-center">
                <Package className="mx-auto h-8 w-8 text-ink-faint" />
                <p className="mt-2 text-[13px] text-ink-muted">
                  {lang === "th" ? "ยังไม่มีรายการอะไหล่ในใบสั่งงานนี้" : "No parts logged for this work order"}
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-2xs">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-line bg-chrome text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-3">{lang === "th" ? "รายการอะไหล่ / รหัส" : "Part Name / No"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "จำนวน (ขอ / ใช้จริง)" : "Quantity"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "ราคาต้นทุน / หน่วย" : "Unit Cost"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "มูลค่ารวม" : "Total Cost"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "สถานะ" : "Status"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {relatedParts.map((p: JobPart) => (
                      <tr key={p.id} className="hover:bg-chrome/50">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink">{p.partName}</p>
                          {p.partNo && <p className="font-mono text-[11px] text-ink-faint">{p.partNo}</p>}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {p.quantityRequested} / {p.quantityUsed} {p.unit}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {t.common.currency}{p.unitCost.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-ink">
                          {t.common.currency}{p.totalCost.toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded px-2 py-0.5 text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                            {p.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: QC INSPECTIONS & REPORTS */}
        {activeTab === "qc" && (
          <div className="space-y-4">
            <div>
              <h3 className="font-display text-[18px] font-semibold text-ink">
                {lang === "th" ? "การตรวจสอบคุณภาพและการรับรองงาน (QC & Inspection Approval)" : "QC Inspections & Sign-off Hierarchy"}
              </h3>
              <p className="mt-1 text-[13px] text-ink-muted">
                {lang === "th"
                  ? "ลำดับการอนุมัติ 3 ระดับ: 1) หัวหน้าชุดช่างลงชื่อปิดงาน 2) วิศวกร QC ตรวจรับรองผล 3) ผู้จัดการอู่เรือ & เจ้าของเรือลงนามอนุมัติส่งมอบขั้นสุดท้าย"
                  : "3-tier approval hierarchy: 1) Lead Technician sign-off 2) QC Inspector verification 3) Yard Superintendent & Customer final approval"}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Tier 1: QC Inspection Checklist */}
              <div className="flex flex-col justify-between rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 font-semibold text-ink text-[14px]">
                      <ShieldCheck className="h-4 w-4 text-emerald-500" />
                      <span>{lang === "th" ? "1. ผลตรวจ QC อู่เรือ" : "1. QC Inspection"}</span>
                    </h4>
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-600">PASS</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {lang === "th" ? "ผู้ตรวจสอบ: วิศวกร QC อู่เรือ" : "Inspector: Yard QC Officer"}
                  </p>
                  <div className="mt-3.5 space-y-2 text-[12px]">
                    <div className="flex items-center justify-between rounded bg-chrome p-2">
                      <span>{lang === "th" ? "ทดสอบแรงดันระบบ & รอยรั่ว" : "Pressure & Leak Test"}</span>
                      <span className="font-semibold text-emerald-600">PASS</span>
                    </div>
                    <div className="flex items-center justify-between rounded bg-chrome p-2">
                      <span>{lang === "th" ? "ตั้งศูนย์เพลาใบจักร (Alignment)" : "Shaft Alignment"}</span>
                      <span className="font-semibold text-emerald-600">0.02 mm</span>
                    </div>
                    <div className="flex items-center justify-between rounded bg-chrome p-2">
                      <span>{lang === "th" ? "ขันแน่นทอร์กน็อตหน้าแปลน" : "Bolt Torque Verification"}</span>
                      <span className="font-semibold text-emerald-600">PASS</span>
                    </div>
                  </div>
                </div>
                <div className="mt-4 border-t border-line pt-2.5 text-[11px] text-ink-faint">
                  {lang === "th" ? "รับรองผลเมื่อ:" : "Verified on:"} 2026-11-25 10:30 น.
                </div>
              </div>

              {/* Tier 2: Technician Sign-off */}
              <div className="flex flex-col justify-between rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 font-semibold text-ink text-[14px]">
                      <CheckCircle2 className="h-4 w-4 text-accent" />
                      <span>{lang === "th" ? "2. ลงชื่อช่างผู้ปฏิบัติงาน" : "2. Technician Sign-off"}</span>
                    </h4>
                    <span className="rounded bg-blue-500/10 px-2 py-0.5 text-[11px] font-bold text-blue-600">SIGNED</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {lang === "th" ? "ผู้จัดทำ: หัวหน้าชุดช่าง (Lead Technician)" : "Submitted by: Lead Technician"}
                  </p>
                  <p className="mt-3 text-[12px] text-ink-muted leading-relaxed rounded bg-chrome/50 p-2.5">
                    {lang === "th"
                      ? "ช่างเทคนิคได้ถอดประกอบ ตรวจวัดระยะเคลียแรนซ์ และเปลี่ยนชุดซีลตามมาตรฐานความปลอดภัยทางเรือเรียบร้อย พร้อมส่งมอบงาน"
                      : "Disassembly, clearance measurement, and seal replacement completed to marine safety specifications."}
                  </p>
                </div>
                <div className="mt-4 border-t border-line pt-2.5 flex items-center justify-between text-[11px] text-ink-faint">
                  <span>{lang === "th" ? "หัวหน้าช่าง:" : "Lead Tech:"} M (#2609261)</span>
                  <span>{lang === "th" ? "ลงนาม:" : "Signed:"} 2026-11-25</span>
                </div>
              </div>

              {/* Tier 3: Final Delivery Approval (Superintendent & Owner Sign-off) */}
              <div className="flex flex-col justify-between rounded-(--radius-lg) border border-accent/40 bg-accent-tint/20 p-5 shadow-2xs">
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 font-semibold text-ink text-[14px]">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>{lang === "th" ? "3. ผู้อนุมัติขั้นสุดท้าย" : "3. Final Approver"}</span>
                    </h4>
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-700">APPROVED</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {lang === "th" ? "ผู้มีอำนาจอนุมัติส่งมอบงาน (Shipyard Management & Owner)" : "Authorized Approvers"}
                  </p>
                  <div className="mt-3.5 space-y-2 text-[12px]">
                    <div className="rounded border border-line bg-surface p-2.5">
                      <div className="flex items-center justify-between text-ink font-semibold">
                        <span>{lang === "th" ? "ผู้จัดการโครงการ / อู่เรือ" : "Project Superintendent"}</span>
                        <span className="text-[11px] text-emerald-600 font-bold">✓ อนุมัติแล้ว</span>
                      </div>
                      <p className="text-[11px] text-ink-faint mt-0.5">Owen (Yard Admin / Superintendent)</p>
                    </div>

                    <div className="rounded border border-line bg-surface p-2.5">
                      <div className="flex items-center justify-between text-ink font-semibold">
                        <span>{lang === "th" ? "ตัวแทนเจ้าของเรือ / กัปตัน" : "Vessel Owner / Captain"}</span>
                        <span className="text-[11px] text-emerald-600 font-bold">✓ ลงนามรับมอบ</span>
                      </div>
                      <p className="text-[11px] text-ink-faint mt-0.5">Capt. Ian Hewett (Vessel Representative)</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 border-t border-line/60 pt-2.5 text-[11px] text-ink-muted flex items-center justify-between">
                  <span>{lang === "th" ? "สถานะ:" : "Status:"} ปิดจ็อบพร้อม Sea Trial</span>
                  <span className="font-mono text-emerald-600 font-bold">APPROVED</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Drawers */}
      <DispatchTechnicianDrawer
        open={dispatchDrawerOpen}
        onOpenChange={setDispatchDrawerOpen}
        workOrderId={workOrderId}
        projectId={projectId}
        workOrderNumber={workOrder.number}
        workOrderTitle={workOrder.title}
        currentTechnicianIds={workOrder.technicians.map((t) => t.id)}
        editTarget={editingDispatch}
      />

      <WorkOrderDrawer
        open={workOrderDrawerOpen}
        onOpenChange={setWorkOrderDrawerOpen}
        projectId={projectId}
        workOrder={workOrder}
      />

      <JobPartDrawer
        open={jobPartDrawerOpen}
        onOpenChange={setJobPartDrawerOpen}
        projectId={projectId}
        workOrderId={workOrderId}
      />
    </div>
  );
}
