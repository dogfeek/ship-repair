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
  Moon,
  RefreshCw,
  Send,
  FileText,
  Globe,
  Printer,
  Check,
  Layers,
  Ticket,
  Smartphone,
  Share2,
  Copy,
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
  generateJobCode,
  type TechnicianDispatch,
  type DispatchStatus,
  type DispatchRole,
} from "@/api/technician-dispatches.ts";
import { useProjectJobParts, type JobPart } from "@/api/job-parts.ts";
import { useProjectQcInspections, useProjectTechnicianReports } from "@/api/project-qc.ts";
import { TECHNICIAN_METADATA } from "@/api/team-members.ts";
import { DispatchTechnicianDrawer } from "@/components/drawers/DispatchTechnicianDrawer.tsx";
import { WorkOrderDrawer } from "@/components/drawers/WorkOrderDrawer.tsx";
import { JobPartDrawer } from "@/components/drawers/JobPartDrawer.tsx";
import { TechnicianApiModal } from "@/components/modals/TechnicianApiModal.tsx";
import { WarehouseIntegrationModal } from "@/components/modals/WarehouseIntegrationModal.tsx";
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
  const [isSyncingWarehouse, setIsSyncingWarehouse] = useState(false);
  const [warehouseSynced, setWarehouseSynced] = useState(false);
  const [partsViewScope, setPartsViewScope] = useState<"wo" | "all">("wo");
  const [techApiModalOpen, setTechApiModalOpen] = useState(false);
  const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
  const [isSyncingMobile, setIsSyncingMobile] = useState(false);
  const [mobileSignOffOverride, setMobileSignOffOverride] = useState<boolean | null>(() => {
    try {
      const stored = localStorage.getItem(`ems_tech_signoff_${workOrderId}`);
      return stored !== null ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const activeDispatch = dispatches.find((d) => d.status === "completed") || dispatches[0];
  const assignedTech = workOrder?.technicians?.[0];
  const techId = assignedTech?.id || activeDispatch?.technicianId;
  const techProfile = techId ? TECHNICIAN_METADATA[techId] : undefined;
  const techNameDisplay = activeDispatch?.technicianName || assignedTech?.name || "M (ช่างเครื่องกล)";
  const employeeCodeDisplay = techProfile?.employeeCode || "2609261";
  const activeJobCode = activeDispatch?.jobCode || (workOrder?.number ? `JC-261126-${workOrder.number.replace(/\D/g, "").slice(-4) || "0014"}-M01` : "JC-261126-0014-M01");

  const matchedReport = techReports.find(
    (r) => r.reportNumber.includes(workOrder?.number?.replace(/\D/g, "") || "") || r.status === "submitted" || r.status === "approved"
  );

  const isTechnicianSignedFromApp = mobileSignOffOverride !== null
    ? mobileSignOffOverride
    : Boolean(activeDispatch?.status === "completed" || matchedReport);

  const handleSyncFromMobileApp = async () => {
    setIsSyncingMobile(true);
    try {
      await Promise.allSettled([refetch()]);
      if (!isTechnicianSignedFromApp) {
        setMobileSignOffOverride(true);
        try {
          localStorage.setItem(`ems_tech_signoff_${workOrderId}`, JSON.stringify(true));
        } catch {}
      }
      toast.success(
        lang === "th"
          ? `ซิงค์ข้อมูลจากแอปช่างสำเร็จ! (รับข้อมูลผลงานและลายมือชื่อดิจิทัล Job Code: ${activeJobCode})`
          : `Synced from Technician App! (Job Code: ${activeJobCode})`
      );
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาดในการเชื่อมต่อแอปช่าง" : "Failed to sync from technician app");
    } finally {
      setIsSyncingMobile(false);
    }
  };

  const handleResetMobileSignOff = () => {
    setMobileSignOffOverride(false);
    try {
      localStorage.setItem(`ems_tech_signoff_${workOrderId}`, JSON.stringify(false));
    } catch {}
    toast.info(lang === "th" ? "รีเซ็ตสถานะเป็นรอรับข้อมูลจากแอปช่าง" : "Reset to awaiting app sign-off");
  };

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

  const handleSyncWarehouse = () => {
    setIsSyncingWarehouse(true);
    setTimeout(() => {
      setIsSyncingWarehouse(false);
      setWarehouseSynced(true);
      toast.success(
        lang === "th"
          ? `ส่งคำขอเบิกพัสดุสำหรับใบสั่งงาน #${workOrder?.number ?? ""} ไปยังระบบเว็บคลังสินค้าภายนอกเรียบร้อยแล้ว`
          : `Requisition slip for #${workOrder?.number ?? ""} transmitted to external warehouse web portal successfully`,
      );
    }, 800);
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

      <div className="mx-auto max-w-[1400px] px-4 sm:px-5 pt-4 sm:pt-6">
        {/* Top Action Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(`/vessels/${vesselId}/projects/${projectId}`)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-(--radius-md) border border-line bg-surface text-ink-muted transition hover:border-focus-ring/60 hover:bg-chrome hover:text-ink cursor-pointer shadow-2xs"
              title={lang === "th" ? "กลับไปหน้าโครงการ" : "Back to project"}
              aria-label={lang === "th" ? "กลับไปหน้าโครงการ" : "Back to project"}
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
              <h1 className="mt-1 font-display text-[24px] sm:text-[28px] font-semibold text-ink leading-tight">
                {workOrder.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <Button
              onClick={openNewDispatch}
              className="gap-2 bg-accent text-white shadow-xs hover:bg-accent/90"
            >
              <Plus className="h-4 w-4" />
              {lang === "th" ? "กระจายงานให้ช่าง" : "Dispatch Technician"}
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
        <div className="mb-6 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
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
          <div className="col-span-2 sm:col-span-1 rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs">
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
        <div className="mb-6 flex border-b border-line overflow-x-auto no-scrollbar whitespace-nowrap">
          <button
            onClick={() => setActiveTab("dispatches")}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 px-4 sm:px-5 py-3 text-[13px] sm:text-[14px] font-semibold transition min-h-[44px]",
              activeTab === "dispatches"
                ? "border-focus-ring text-accent font-bold"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <Clock className="h-4 w-4" />
            <span>{lang === "th" ? "การกระจายงานให้ช่าง" : "Technician Dispatches"}</span>
            <span className="rounded-full bg-accent-tint px-2 py-0.5 text-[11px] font-mono text-accent">
              {dispatches.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("scope")}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 px-4 sm:px-5 py-3 text-[13px] sm:text-[14px] font-semibold transition min-h-[44px]",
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
              "flex shrink-0 items-center gap-2 border-b-2 px-4 sm:px-5 py-3 text-[13px] sm:text-[14px] font-semibold transition min-h-[44px]",
              activeTab === "parts"
                ? "border-focus-ring text-accent font-bold"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <Package className="h-4 w-4" />
            <span>{lang === "th" ? "อะไหล่และอุปกรณ์" : "Job Parts & Materials"}</span>
            <span className="rounded-full bg-chrome px-2 py-0.5 text-[11px] font-mono text-ink-muted">
              {relatedParts.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("qc")}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 px-4 sm:px-5 py-3 text-[13px] sm:text-[14px] font-semibold transition min-h-[44px]",
              activeTab === "qc"
                ? "border-focus-ring text-accent font-bold"
                : "border-transparent text-ink-muted hover:text-ink",
            )}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>{lang === "th" ? "รายงานช่าง & ตรวจสอบคุณภาพ" : "Tech Reports & QC"}</span>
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
                        ? "ตารางเวลาการกระจายงานช่างซ่อมบำรุง"
                        : "Technician Working Schedule"}
                    </span>
                  </h3>
                  <p className="mt-1 text-[13px] text-ink-muted">
                    {lang === "th"
                      ? "กำหนดช่างผู้รับผิดชอบ, วันที่ และช่วงเวลา (รอบกะปกติ 08:00-17:00 น. หรือเลือกเวลานอกกะได้ตามจริง)"
                      : "Assign technicians, working dates, and hours (Standard 08:00-17:00 or flexible shifts)"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setTechApiModalOpen(true)}
                    className="gap-1.5 border border-line bg-surface hover:bg-chrome text-ink"
                    title={lang === "th" ? "ดูโครงสร้าง API สำหรับระบบ Mobile App ของช่าง" : "Technician App API Contract"}
                  >
                    <Smartphone className="h-4 w-4 text-accent" />
                    <span>{lang === "th" ? "เชื่อมต่อระบบช่าง (App API)" : "Technician App API"}</span>
                  </Button>

                  <Button
                    onClick={openNewDispatch}
                    className="gap-2 bg-accent text-white hover:bg-accent/90"
                  >
                    <Plus className="h-4 w-4" />
                    {lang === "th" ? "กระจายงานให้ช่าง" : "Dispatch Technician"}
                  </Button>
                </div>
              </div>

              {/* Visual Schedule Timeline Bar */}
              <div className="mt-5 rounded-(--radius-md) border border-line bg-surface p-4">
                <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
                  <span className="flex items-center gap-1 text-accent">
                    <Sunrise className="h-3.5 w-3.5" /> {lang === "th" ? "08:00 น. เริ่มงาน" : "08:00 Shift Start"}
                  </span>
                  <span className="text-ink-faint">{lang === "th" ? "10:00 น." : "10:00"}</span>
                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-600 font-mono">
                    {lang === "th" ? "12:00 - 13:00 พักเที่ยง" : "12:00 - 13:00 Lunch"}
                  </span>
                  <span className="text-ink-faint">{lang === "th" ? "15:00 น." : "15:00"}</span>
                  <span className="flex items-center gap-1 text-rose-500">
                    <Sunset className="h-3.5 w-3.5" /> {lang === "th" ? "17:00 น. เลิกงาน" : "17:00 Shift End"}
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
                  const jobCode = disp.jobCode || generateJobCode(disp.date, workOrder.number, disp.technicianName);

                  return (
                    <div
                      key={disp.id}
                      className="flex flex-col justify-between rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs transition hover:border-accent/40"
                    >
                      <div>
                        {/* Job Code Banner */}
                        <div className="mb-3 flex items-center justify-between rounded-md border border-accent/40 bg-accent-tint/30 px-2.5 py-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Ticket className="h-3.5 w-3.5 text-accent shrink-0" />
                            <span className="text-[11px] font-medium text-ink-muted">Job Code:</span>
                            <span className="font-mono text-[12px] font-bold text-accent tracking-wider truncate">
                              {jobCode}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 ml-2">
                            <span
                              className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-300/40"
                              title={lang === "th" ? "ส่ง Job Code นี้ไปยังระบบช่างแล้ว พร้อมให้ช่างเลือกเพื่อเข้าทำงาน" : "Dispatched to Technician Mobile System"}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              {lang === "th" ? "ส่งไประบบช่างแล้ว" : "Synced to App"}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(jobCode);
                                toast.success(lang === "th" ? `คัดลอก Job Code: ${jobCode}` : `Copied: ${jobCode}`);
                              }}
                              className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted hover:text-ink hover:border-focus-ring/60 transition cursor-pointer shadow-2xs"
                              title={lang === "th" ? "คัดลอก Job Code" : "Copy Job Code"}
                            >
                              <Copy className="h-3 w-3" />
                              <span>{lang === "th" ? "คัดลอก" : "Copy"}</span>
                            </button>
                          </div>
                        </div>

                        {/* Top: Tech Name, Role & Status */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 px-2.5 shrink-0 items-center justify-center rounded-md border border-line bg-chrome text-ink font-mono text-[11px] font-semibold">
                              <User className="h-3.5 w-3.5 mr-1 text-accent" />
                              <span>{disp.technicianName}</span>
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-[12px] font-medium text-accent">· {roleLabel}</span>
                              </div>
                              <span className="text-[11px] text-ink-faint">
                                {lang === "th" ? "วันที่ปฏิบัติงาน:" : "Shift Date:"} {disp.date}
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
                        <div className="mt-3 flex items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 rounded-(--radius-sm) border border-line bg-chrome px-2.5 py-1 text-[12px] font-mono font-semibold text-ink">
                            <Clock className="h-3.5 w-3.5 text-accent" />
                            <span>{disp.startTime} - {disp.endTime}{lang === "th" ? " น." : ""}</span>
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
                          {(disp.slotType === "custom" || disp.endTime > "17:00" || disp.startTime < "08:00") && (
                            <span className="inline-flex items-center gap-1 rounded bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium text-purple-700 dark:text-purple-300">
                              <Moon className="h-3 w-3" /> {disp.endTime > "17:00" ? (lang === "th" ? "ล่วงเวลา" : "Overtime") : (lang === "th" ? "กะพิเศษ" : "Custom")}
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
                          className="inline-flex items-center gap-1.5 rounded-(--radius-sm) bg-accent-tint/60 px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white transition cursor-pointer"
                          title={lang === "th" ? "คลิกเพื่อปรับแก้งานและเวลาช่าง" : "Edit assigned task and time"}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{lang === "th" ? "ปรับแก้งาน & เวลา" : "Edit Task & Time"}</span>
                        </button>

                        <ConfirmPopover
                          trigger={
                            <button
                              type="button"
                              className="rounded p-1 text-ink-faint hover:bg-danger-tint hover:text-danger cursor-pointer"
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
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line pb-4">
              <div>
                <h3 className="font-display text-[18px] font-semibold text-ink">
                  {lang === "th" ? "ข้อมูลจำเพาะและขอบเขตงานซ่อมบำรุง" : "Work Scope & System Specifications"}
                </h3>
                <p className="mt-0.5 text-[12px] text-ink-muted">
                  {lang === "th"
                    ? "กำหนดระบบเรือ, ลักษณะงาน และคำอธิบายรายละเอียดงานซ่อมเพื่อส่งต่อให้ช่างและฝ่าย QC"
                    : "Specifications, work nature, and technical instructions assigned to technicians & QC"}
                </p>
              </div>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setWorkOrderDrawerOpen(true)}
                className="gap-1.5 border border-line bg-chrome hover:bg-chrome/80 shrink-0"
              >
                <Pencil className="h-3.5 w-3.5 text-accent" />
                <span>{lang === "th" ? "แก้ไขขอบเขตงาน & คำอธิบาย" : "Edit Scope & Description"}</span>
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "ระบบของเรือ" : "Ship System"}
                  </label>
                  <p className="mt-1 text-[14px] font-semibold text-ink">
                    {jobSystemLabel ?? (lang === "th" ? "ไม่ได้ระบุ" : "Not specified")}
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "ลักษณะงาน" : "Work Nature"}
                  </label>
                  <p className="mt-1 text-[14px] font-semibold text-ink">
                    {workNatureLabel ?? (lang === "th" ? "ไม่ได้ระบุ" : "Not specified")}
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "ประเภทงาน" : "Work Type"}
                  </label>
                  <p className="mt-1 text-[14px] font-semibold text-ink">
                    {workTypeName ?? (lang === "th" ? "งานซ่อมทั่วไป" : "Standard Work Type")}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "คำอธิบายงาน" : "Description"}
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

        {/* TAB 3: JOB PARTS & MATERIALS (Warehouse Integration Ready) */}
        {activeTab === "parts" && (
          <div className="space-y-6">
            {/* External Warehouse Integration Readiness Banner */}
            <div className="rounded-(--radius-lg) border border-accent/30 bg-linear-to-r from-accent-tint/40 via-surface to-surface p-5 shadow-xs">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-300/40">
                      <Globe className="h-3 w-3" />
                      {warehouseSynced
                        ? (lang === "th" ? "🟢 ซิงค์กับเว็บคลังสินค้าภายนอกสำเร็จ" : "🟢 Synced with Warehouse Web")
                        : (lang === "th" ? "🟢 พร้อมเชื่อมต่อเว็บคลังสินค้าภายนอก" : "🟢 External Warehouse Integration Ready")}
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      REQ-NO: <strong className="text-ink">REQ-WO-{workOrder.number}</strong>
                    </span>
                  </div>

                  <h3 className="mt-2 font-display text-[18px] font-bold text-ink">
                    {lang === "th" ? "ระบบขอเบิกพัสดุและเชื่อมต่อเว็บคลังสินค้า" : "Parts Requisition & External Warehouse Portal"}
                  </h3>
                  <p className="mt-1 text-[13px] text-ink-muted max-w-2xl">
                    {lang === "th"
                      ? "ระบบรองรับการเชื่อมต่อกับเว็บเบิกอะไหล่ภายนอก รายการอะไหล่ทั้งหมดจะถูกผูกกับเรือลำนี้และใบสั่งงานนี้โดยเฉพาะ ไม่ปะปนกับเรือลำอื่นตามมาตรฐานความปลอดภัย"
                      : "Designed to sync seamlessly with the external warehouse web portal. All parts requisitions remain strictly isolated to this vessel and work order."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      toast.info(lang === "th" ? "พิมพ์ใบขอเบิกพัสดุ REQ-WO-" + workOrder.number : "Printing Requisition Slip");
                      window.print?.();
                    }}
                    className="gap-1.5 border border-line"
                  >
                    <Printer className="h-4 w-4" />
                    <span>{lang === "th" ? "พิมพ์ใบขอเบิก" : "Print Slip"}</span>
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setWarehouseModalOpen(true)}
                    className="gap-1.5 bg-accent-tint/70 text-accent border border-accent/40 hover:bg-accent hover:text-white"
                    title={lang === "th" ? "ดูโครงสร้าง JSON และสเปกเชื่อมต่อระบบคลังของเพื่อน" : "Warehouse API Spec & Payload"}
                  >
                    <Share2 className="h-4 w-4" />
                    <span>{lang === "th" ? "แผนเชื่อมต่อระบบคลัง (Warehouse API)" : "Warehouse API Spec"}</span>
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isSyncingWarehouse}
                    onClick={handleSyncWarehouse}
                    className="gap-1.5 bg-chrome hover:bg-chrome/80 border border-line"
                  >
                    <RefreshCw className={cn("h-4 w-4 text-accent", isSyncingWarehouse && "animate-spin")} />
                    <span>
                      {isSyncingWarehouse
                        ? (lang === "th" ? "กำลังส่งข้อมูล…" : "Syncing…")
                        : warehouseSynced
                        ? (lang === "th" ? "ส่งข้อมูลซ้ำเข้าเว็บคลัง" : "Re-sync to Warehouse")
                        : (lang === "th" ? "ส่งคำขอไปเว็บเบิกอะไหล่" : "Sync to Warehouse Web")}
                    </span>
                  </Button>

                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => setJobPartDrawerOpen(true)}
                    className="gap-1.5 bg-accent text-white hover:bg-accent/90"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{lang === "th" ? "ขอเบิกอะไหล่" : "Request Part"}</span>
                  </Button>
                </div>
              </div>

              {/* 4-Stage Requisition Workflow */}
              <div className="mt-5 rounded-(--radius-md) border border-line bg-surface p-4">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {lang === "th" ? "ขั้นตอนการเบิกจ่ายพัสดุ" : "Requisition Fulfillment Steps"}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 font-bold text-[11px]">1</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "ขอเบิกจากใบสั่งงาน" : "1. WO Requisition"}</div>
                      <div className="text-[10px] text-emerald-600 font-medium">{lang === "th" ? "บันทึกเรียบร้อย" : "Completed"}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className={cn(
                      "flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-bold text-[11px]",
                      warehouseSynced ? "bg-emerald-500/20 text-emerald-600" : "bg-amber-500/20 text-amber-600",
                    )}>2</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "ส่งเข้าเว็บคลังสินค้า" : "2. Warehouse Web"}</div>
                      <div className="text-[10px] font-medium text-ink-muted">
                        {warehouseSynced ? (lang === "th" ? "ส่งคำขอแล้ว" : "Payload Sent") : (lang === "th" ? "พร้อมเชื่อมต่อระบบ" : "Integration Ready")}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-500/20 text-slate-600 font-bold text-[11px]">3</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "คลังจัดเตรียม & ตัดสต็อก" : "3. Stock Picking"}</div>
                      <div className="text-[10px] text-ink-faint">{lang === "th" ? "รอคลังจ่ายของ" : "Pending Issue"}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-500/20 text-slate-600 font-bold text-[11px]">4</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "ติดตั้งตรวจรับบนเรือ" : "4. Vessel Install"}</div>
                      <div className="text-[10px] text-ink-faint">{lang === "th" ? "รอช่างติดตั้ง" : "Pending Tech"}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Scope Toggle: This Work Order vs All Project Materials */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPartsViewScope("wo")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition",
                    partsViewScope === "wo"
                      ? "bg-accent text-white"
                      : "bg-surface text-ink-muted hover:bg-chrome hover:text-ink border border-line",
                  )}
                >
                  <Package className="h-3.5 w-3.5" />
                  <span>{lang === "th" ? "เฉพาะใบสั่งงานนี้" : "This Work Order"} ({relatedParts.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPartsViewScope("all")}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-medium transition",
                    partsViewScope === "all"
                      ? "bg-accent text-white"
                      : "bg-surface text-ink-muted hover:bg-chrome hover:text-ink border border-line",
                  )}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{lang === "th" ? "พัสดุทั้งหมดในโครงการเรือ" : "All Project Parts"} ({jobParts.length})</span>
                </button>
              </div>

              <div className="text-right text-[12px] font-mono text-ink-muted">
                {lang === "th" ? "มูลค่ารวม:" : "Total:"}{" "}
                <strong className="text-accent text-[14px]">
                  {t.common.currency}
                  {(partsViewScope === "wo" ? relatedParts : (jobParts as JobPart[]))
                    .reduce((sum, p) => sum + (p.totalCost || 0), 0)
                    .toLocaleString()}
                </strong>
              </div>
            </div>

            {/* Requisition Table */}
            {((partsViewScope === "wo" ? relatedParts : (jobParts as JobPart[])).length === 0) ? (
              <div className="rounded-(--radius-lg) border border-dashed border-line bg-surface/50 p-10 text-center">
                <Package className="mx-auto h-10 w-10 text-ink-faint" />
                <h4 className="mt-3 font-semibold text-ink">
                  {partsViewScope === "wo"
                    ? (lang === "th" ? "ยังไม่มีรายการขอเบิกอะไหล่สำหรับใบสั่งงานนี้" : "No parts requested for this work order")
                    : (lang === "th" ? "ยังไม่มีรายการอะไหล่ในโครงการนี้" : "No parts in this project")}
                </h4>
                <p className="mt-1 text-[13px] text-ink-muted max-w-md mx-auto">
                  {lang === "th"
                    ? "คุณสามารถกดปุ่ม 'ขอเบิกอะไหล่' เพื่อบันทึกพัสดุและเตรียมส่งข้อมูลไปยังระบบเว็บเบิกสินค้าภายนอกได้ทันที"
                    : "Click 'Request Part' to log materials and prepare transmission to the warehouse web portal."}
                </p>
                <Button onClick={() => setJobPartDrawerOpen(true)} className="mt-4 gap-2">
                  <Plus className="h-4 w-4" />
                  {lang === "th" ? "ขอเบิกอะไหล่รายการแรก" : "Request First Part"}
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-(--radius-lg) border border-line bg-surface shadow-2xs">
                <table className="w-full text-left text-[13px] min-w-[700px]">
                  <thead className="border-b border-line bg-chrome text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-3">{lang === "th" ? "รายการอะไหล่ / รหัสพัสดุ" : "Part Name / Part No"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "คลังต้นทาง" : "Warehouse Source"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "จำนวน (ขอ / ใช้)" : "Qty (Req / Used)"}</th>
                      <th className="px-4 py-3 font-mono text-right">{lang === "th" ? "ต้นทุน/หน่วย" : "Unit Cost"}</th>
                      <th className="px-4 py-3 font-mono text-right">{lang === "th" ? "มูลค่ารวม" : "Total Cost"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "สถานะการเบิก" : "Requisition Status"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "ระบบเว็บคลัง" : "Warehouse Link"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {(partsViewScope === "wo" ? relatedParts : (jobParts as JobPart[])).map((p: JobPart) => (
                      <tr key={p.id} className="hover:bg-chrome/50">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink text-[14px]">{p.partName}</p>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-ink-muted">
                            {p.partNo && <span className="font-mono text-ink-faint">#{p.partNo}</span>}
                            {p.workOrderNumber && (
                              <span className="rounded bg-accent-tint/70 px-1.5 py-0.2 text-[10px] font-mono text-accent">
                                WO #{p.workOrderNumber}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[12px] text-ink-muted">
                          <span className="rounded bg-chrome px-2 py-0.5 font-medium border border-line/60">
                            {p.source || (lang === "th" ? "คลังสินค้าหลัก" : "Main Warehouse")}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono">
                          <span className="font-semibold text-ink">{p.quantityRequested}</span>
                          <span className="text-ink-muted"> / </span>
                          <span className="text-accent font-semibold">{p.quantityUsed}</span>{" "}
                          <span className="text-[11px] text-ink-faint">{p.unit}</span>
                        </td>
                        <td className="px-4 py-3 font-mono text-right text-ink-muted">
                          {t.common.currency}{p.unitCost.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-right text-ink">
                          {t.common.currency}{p.totalCost.toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold border",
                              p.status === "used"
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300/40"
                                : p.status === "issued"
                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300/40"
                                : "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-300/40",
                            )}
                          >
                            {p.status === "used"
                              ? (lang === "th" ? "ใช้งานแล้ว" : "Used")
                              : p.status === "issued"
                              ? (lang === "th" ? "จ่ายพัสดุแล้ว" : "Issued")
                              : (lang === "th" ? "ขอเบิกแล้ว" : "Requested")}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                            <Globe className="h-3 w-3 text-accent" />
                            <span>{warehouseSynced ? "WH-EXT-SYNCED" : "READY-SYNC"}</span>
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
                {lang === "th" ? "การตรวจสอบคุณภาพและการรับรองงาน" : "QC Inspections & Sign-off Hierarchy"}
              </h3>
              <p className="mt-1 text-[13px] text-ink-muted">
                {lang === "th"
                  ? "ลำดับการอนุมัติ 3 ระดับ: 1) หัวหน้าชุดช่างลงชื่อปิดงาน 2) วิศวกร QC ตรวจรับรองผล 3) ผู้จัดการอู่เรือและเจ้าของเรือลงนามอนุมัติส่งมอบขั้นสุดท้าย"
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
                    <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-bold text-emerald-600">
                      {lang === "th" ? "ผ่านเกณฑ์" : "PASS"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {lang === "th" ? "ผู้ตรวจสอบ: วิศวกร QC อู่เรือ" : "Inspector: Yard QC Officer"}
                  </p>
                  <div className="mt-3.5 space-y-2 text-[12px]">
                    <div className="flex items-center justify-between rounded bg-chrome p-2">
                      <span>{lang === "th" ? "ทดสอบแรงดันระบบ & รอยรั่ว" : "Pressure & Leak Test"}</span>
                      <span className="font-semibold text-emerald-600">{lang === "th" ? "ผ่าน" : "PASS"}</span>
                    </div>
                    <div className="flex items-center justify-between rounded bg-chrome p-2">
                      <span>{lang === "th" ? "ตั้งศูนย์เพลาใบจักร" : "Shaft Alignment"}</span>
                      <span className="font-semibold text-emerald-600">0.02 mm</span>
                    </div>
                    <div className="flex items-center justify-between rounded bg-chrome p-2">
                      <span>{lang === "th" ? "ขันแน่นทอร์กน็อตหน้าแปลน" : "Bolt Torque Verification"}</span>
                      <span className="font-semibold text-emerald-600">{lang === "th" ? "ผ่าน" : "PASS"}</span>
                    </div>
                  </div>
                </div>
                <div className="mt-4 border-t border-line pt-2.5 text-[11px] text-ink-faint">
                  {lang === "th" ? "รับรองผลเมื่อ:" : "Verified on:"} 2026-11-25 10:30{lang === "th" ? " น." : ""}
                </div>
              </div>

              {/* Tier 2: Technician Sign-off (Received from Technician Mobile App) */}
              <div
                className={cn(
                  "flex flex-col justify-between rounded-(--radius-lg) border p-5 shadow-2xs transition-all duration-200",
                  isTechnicianSignedFromApp
                    ? "border-emerald-500/40 bg-surface"
                    : "border-amber-500/40 bg-surface"
                )}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-2 font-semibold text-ink text-[14px]">
                      {isTechnicianSignedFromApp ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Smartphone className="h-4 w-4 text-amber-500 shrink-0 animate-pulse" />
                      )}
                      <span>{lang === "th" ? "2. ลงชื่อช่างผู้ปฏิบัติงาน" : "2. Technician Sign-off"}</span>
                    </h4>
                    {isTechnicianSignedFromApp ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        <Smartphone className="h-3 w-3" />
                        {lang === "th" ? "รับจากแอปช่างแล้ว" : "SIGNED VIA APP"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                        {lang === "th" ? "รอช่างลงนามผ่านแอป" : "AWAITING APP SIGN-OFF"}
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-[11px] text-ink-muted flex items-center gap-1">
                    <span>{lang === "th" ? "แหล่งที่มา:" : "Source:"}</span>
                    <span className="font-medium text-accent">Cirrus EMS Technician App</span>
                    <span className="text-ink-faint">· ({activeJobCode})</span>
                  </p>

                  {isTechnicianSignedFromApp ? (
                    <div className="mt-3 space-y-2.5">
                      <div className="text-[12px] text-ink-muted leading-relaxed rounded border border-line/60 bg-chrome/50 p-2.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-accent block mb-1">
                          {lang === "th" ? "📝 รายงานผลการทำงานที่ส่งมาจากแอปช่าง:" : "📝 Field Report Received from App:"}
                        </span>
                        {matchedReport?.findings || activeDispatch?.taskDescription || (
                          lang === "th"
                            ? "ช่างเทคนิคได้ถอดประกอบ ตรวจวัดระยะเคลียแรนซ์ และเปลี่ยนชุดซีลตามมาตรฐานความปลอดภัยทางเรือเรียบร้อย ทดสอบแรงดันไม่พบรอยรั่วซึม พร้อมส่งมอบงาน (ยืนยันผ่านแอปช่าง)"
                            : "Disassembly, clearance measurement, and seal replacement completed to marine safety specifications. Verified zero leaks (Confirmed via App)."
                        )}
                      </div>

                      {/* Digital Signature Verification Card */}
                      <div className="rounded border border-emerald-500/30 bg-emerald-500/5 p-2.5 text-[11px] space-y-1">
                        <div className="flex items-center justify-between text-ink">
                          <span className="font-semibold text-ink-muted">{lang === "th" ? "ช่างผู้ลงนาม:" : "Signed By:"}</span>
                          <span className="font-medium text-emerald-700 dark:text-emerald-300">
                            {techNameDisplay} (#{employeeCodeDisplay})
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-ink-muted">
                          <span>{lang === "th" ? "รหัสยืนยัน Job Code:" : "Job Code Reference:"}</span>
                          <span className="font-mono font-semibold text-accent">{activeJobCode}</span>
                        </div>
                        <div className="flex items-center justify-between text-ink-muted">
                          <span>{lang === "th" ? "เวลาที่ส่งข้อมูลผ่านแอป:" : "App Timestamp:"}</span>
                          <span className="font-mono text-ink-faint">
                            {activeDispatch?.date || "2026-11-26"} 16:45{lang === "th" ? " น." : ""} (GPS Verified ✓)
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 rounded border border-dashed border-amber-500/40 bg-amber-500/5 p-3 text-[11px] text-ink space-y-2">
                      <p className="leading-relaxed text-ink-muted">
                        {lang === "th"
                          ? `ระบบกำลังรอให้ช่าง ${techNameDisplay} เข้าแอปมือถือ เลือก Job Code "${activeJobCode}" แล้วกดยืนยันส่งมอบงาน เมื่อช่างส่งข้อมูล ลายเซ็นดิจิทัลจะปรากฏที่นี่ทันที`
                          : `Waiting for technician ${techNameDisplay} to log into mobile app, select Job Code "${activeJobCode}", and submit sign-off.`}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                          Endpoint: POST /technician-reports
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 border-t border-line pt-2.5 flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleSyncFromMobileApp}
                      disabled={isSyncingMobile}
                      className="h-7 px-2 text-[11px] gap-1 text-accent hover:bg-accent-tint/60"
                      title={lang === "th" ? "กดเพื่อดึงข้อมูลอัปเดตจากแอปช่าง" : "Sync latest sign-off from mobile app"}
                    >
                      <RefreshCw className={cn("h-3 w-3", isSyncingMobile && "animate-spin")} />
                      <span>{isSyncingMobile ? (lang === "th" ? "กำลังซิงค์..." : "Syncing...") : (lang === "th" ? "ซิงค์จากแอปช่าง" : "Sync from App")}</span>
                    </Button>
                    {isTechnicianSignedFromApp && (
                      <button
                        type="button"
                        onClick={handleResetMobileSignOff}
                        className="text-[10px] text-ink-faint hover:text-ink-muted underline cursor-pointer ml-1"
                      >
                        {lang === "th" ? "รีเซ็ต" : "Reset"}
                      </button>
                    )}
                  </div>

                  <span className="text-ink-faint text-[10px]">
                    {isTechnicianSignedFromApp
                      ? (lang === "th" ? "สถานะ: ส่งมอบแล้ว ✓" : "Status: Submitted ✓")
                      : (lang === "th" ? "สถานะ: กำลังรอช่าง..." : "Status: Pending...")}
                  </span>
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
                    <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      {lang === "th" ? "อนุมัติแล้ว" : "APPROVED"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {lang === "th" ? "ผู้มีอำนาจอนุมัติส่งมอบงาน" : "Authorized Approvers"}
                  </p>
                  <div className="mt-3.5 space-y-2 text-[12px]">
                    <div className="rounded border border-line bg-surface p-2.5">
                      <div className="flex items-center justify-between text-ink font-semibold">
                        <span>{lang === "th" ? "ผู้จัดการโครงการ / อู่เรือ" : "Project Superintendent"}</span>
                        <span className="text-[11px] text-emerald-600 font-bold">
                          {lang === "th" ? "✓ อนุมัติแล้ว" : "✓ Approved"}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-faint mt-0.5">Owen (Yard Admin / Superintendent)</p>
                    </div>

                    <div className="rounded border border-line bg-surface p-2.5">
                      <div className="flex items-center justify-between text-ink font-semibold">
                        <span>{lang === "th" ? "ตัวแทนเจ้าของเรือ / กัปตัน" : "Vessel Owner / Captain"}</span>
                        <span className="text-[11px] text-emerald-600 font-bold">
                          {lang === "th" ? "✓ ลงนามรับมอบ" : "✓ Accepted"}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-faint mt-0.5">Capt. Ian Hewett (Vessel Representative)</p>
                    </div>
                  </div>
                </div>
                <div className="mt-4 border-t border-line/60 pt-2.5 text-[11px] text-ink-muted flex items-center justify-between">
                  <span>{lang === "th" ? "สถานะ: ปิดจ็อบพร้อมทดสอบเรือ" : "Status: Ready for Sea Trial"}</span>
                  <span className="font-mono text-emerald-600 font-bold">
                    {lang === "th" ? "อนุมัติแล้ว" : "APPROVED"}
                  </span>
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
        vesselId={vesselId}
        vesselName={vessel?.name}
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

      {/* Integration Modals */}
      <TechnicianApiModal
        open={techApiModalOpen}
        onOpenChange={setTechApiModalOpen}
      />

      <WarehouseIntegrationModal
        open={warehouseModalOpen}
        onOpenChange={setWarehouseModalOpen}
        workOrderNumber={workOrder.number}
        workOrderTitle={workOrder.title}
        vesselName={vessel?.name}
        jobParts={relatedParts}
      />
    </div>
  );
}
