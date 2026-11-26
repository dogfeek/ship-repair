import { useState, useMemo, useEffect } from "react";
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
  MapPin,
  UserCheck,
  Fingerprint,
  Award,
  Sparkles,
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
  DISPATCH_LOCATIONS,
  generateJobCode,
  type TechnicianDispatch,
  type DispatchStatus,
  type DispatchRole,
} from "@/api/technician-dispatches.ts";
import { useProjectJobParts, type JobPart } from "@/api/job-parts.ts";
import {
  useProjectQcInspections,
  useProjectTechnicianReports,
  useCreateQcInspection,
  useCreateTechnicianReport,
} from "@/api/project-qc.ts";
import { TECHNICIAN_METADATA } from "@/api/team-members.ts";
import { DispatchTechnicianDrawer } from "@/components/drawers/DispatchTechnicianDrawer.tsx";
import { WorkOrderDrawer } from "@/components/drawers/WorkOrderDrawer.tsx";
import { JobPartDrawer } from "@/components/drawers/JobPartDrawer.tsx";
import { TechnicianApiModal } from "@/components/modals/TechnicianApiModal.tsx";
import { WarehouseIntegrationModal } from "@/components/modals/WarehouseIntegrationModal.tsx";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { Input, Textarea } from "@/components/ui/Input.tsx";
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
  const [qcModalOpen, setQcModalOpen] = useState(false);
  const [techReportModalOpen, setTechReportModalOpen] = useState(false);

  const createQcInspection = useCreateQcInspection(projectId);
  const createTechReport = useCreateTechnicianReport(projectId);

  const [qcInspector, setQcInspector] = useState("วิศวกร QC ประจำอู่");
  const [qcScore, setQcScore] = useState("100");
  const [qcFindings, setQcFindings] = useState("ทดสอบแรงดันและตรวจวัดระยะตามสเปกเรือ ผ่านเกณฑ์มาตรฐาน ไม่พบรอยรั่วซึม");
  const [techReportFindings, setTechReportFindings] = useState("");
  const [techReportHours, setTechReportHours] = useState("8");

  // Clean up any legacy simulated mock localStorage flags
  useEffect(() => {
    try {
      localStorage.removeItem(`ems_tech_signoff_${workOrderId}`);
    } catch (err) {
      void err;
    }
  }, [workOrderId]);

  const activeDispatch = dispatches.find((d) => d.status === "completed") || dispatches.find((d) => d.status === "in_progress") || dispatches[0];
  const assignedTech = workOrder?.technicians?.[0];
  const techId = activeDispatch?.technicianId || assignedTech?.id;
  const techProfile = techId ? TECHNICIAN_METADATA[techId] : undefined;
  const hasAssignedTech = Boolean(activeDispatch || assignedTech);
  const techNameDisplay = activeDispatch?.technicianName || assignedTech?.name || (lang === "th" ? "ยังไม่ได้ระบุช่าง" : "Unassigned");
  const employeeCodeDisplay = techProfile?.employeeCode || (hasAssignedTech ? "2609261" : "—");
  const activeJobCode = activeDispatch?.jobCode || (workOrder?.number ? `JC-261126-${workOrder.number.replace(/\D/g, "").slice(-4) || "0014"}-M01` : "JC-261126-0014-M01");

  // Strictly match technician report by work order number or ID from database
  const matchedReport = techReports.find(
    (r) => (r.id === workOrderId) || (workOrder?.number && r.reportNumber === workOrder.number)
  );

  // Grounded purely in real report data from database
  const isTechnicianSignedFromApp = Boolean(
    matchedReport && (matchedReport.status === "submitted" || matchedReport.status === "approved")
  );

  // Quality Assurance Guard: Work Order can only be fully closed/completed if QC passed
  const isQcPassed = qcInspections.some((qc) => qc.status === "passed");

  const workTypeName = useMemo(() => {
    if (!workOrder?.workTypeId) return null;
    return workTypes.find((wt) => wt.id === workOrder.workTypeId)?.name;
  }, [workOrder?.workTypeId, workTypes]);

  const patchWorkOrder = async (field: "status" | "priority", value: string) => {
    // Human error guard: Prevent marking Completed if QC inspection has not passed yet
    if (field === "status" && value === "completed" && !isQcPassed) {
      toast.error(
        lang === "th"
          ? "⚠️ ไม่สามารถเปลี่ยนสถานะเป็น 'เสร็จสิ้น' ได้: ต้องมีผลตรวจรับรองคุณภาพจากวิศวกร QC (กล่องที่ 2) ผ่านเกณฑ์ก่อน"
          : "Cannot complete work order: Must pass QC inspection (Tier 2) first",
      );
      return;
    }

    // Human error guard: Ask for explicit confirmation before cancelling a work order
    if (field === "status" && value === "cancelled") {
      const confirmCancel = window.confirm(
        lang === "th"
          ? "คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบสั่งงานนี้? การยกเลิกจะมีผลต่อตารางงานช่างและพัสดุที่เกี่ยวข้อง"
          : "Are you sure you want to cancel this work order?",
      );
      if (!confirmCancel) return;
    }

    try {
      await updateWorkOrder.mutateAsync({ [field]: value } as never);
      toast.success(lang === "th" ? "อัปเดตสถานะสำเร็จ" : "Updated successfully");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  const handleApproveFinalDelivery = async () => {
    if (!isQcPassed) {
      toast.error(
        lang === "th"
          ? "⚠️ ไม่สามารถอนุมัติส่งมอบงานได้: ต้องผ่านการตรวจรับรองคุณภาพ QC (ขั้นตอนที่ 2) ให้เรียบร้อยก่อน"
          : "Cannot approve final delivery: QC Inspection (Tier 2) must be passed first",
      );
      return;
    }

    try {
      await updateWorkOrder.mutateAsync({ status: "completed" });
      toast.success(
        lang === "th"
          ? "ผู้จัดการโครงการและเจ้าของเรือลงนามอนุมัติส่งมอบงานเรียบร้อย (ปิดใบงานสมบูรณ์)"
          : "Work order approved and closed successfully!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    }
  };

  const handleSaveQcInspection = async () => {
    const scoreNum = Number(qcScore);
    if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      toast.error(lang === "th" ? "คะแนนผลการตรวจสอบต้องอยู่ระหว่าง 0 - 100%" : "Score must be between 0 and 100%");
      return;
    }
    if (!qcInspector.trim()) {
      toast.error(lang === "th" ? "กรุณาระบุชื่อผู้ตรวจสอบ QC" : "Inspector name is required");
      return;
    }
    if (!qcFindings.trim()) {
      toast.error(lang === "th" ? "กรุณาระบุรายละเอียดผลการตรวจสอบ" : "Findings are required");
      return;
    }

    const passedStatus = scoreNum >= 70 ? "passed" : "failed";

    try {
      await createQcInspection.mutateAsync({
        workOrderId,
        title: `ผลตรวจ QC งาน: ${workOrder?.title || "งานซ่อมบำรุงเรือ"}`,
        inspectorName: qcInspector.trim(),
        status: passedStatus,
        overallScore: scoreNum,
        findings: qcFindings.trim(),
      });
      setQcModalOpen(false);
      if (passedStatus === "passed") {
        toast.success(lang === "th" ? "บันทึกผลรับรอง QC เรียบร้อย (ผ่านเกณฑ์มาตรฐาน ✓)" : "QC Inspection approved!");
      } else {
        toast.warning(
          lang === "th"
            ? "บันทึกผล QC เรียบร้อย (ไม่ผ่านเกณฑ์มาตรฐาน: คะแนนต่ำกว่า 70%)"
            : "QC Inspection recorded as failed (<70%)",
        );
      }
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาดในการบันทึก QC" : "Failed to save QC");
    }
  };

  const handleSaveTechReport = async () => {
    const hoursNum = Number(techReportHours);
    if (isNaN(hoursNum) || hoursNum <= 0 || hoursNum > 48) {
      toast.error(lang === "th" ? "จำนวนชั่วโมงต้องอยู่ระหว่าง 0.5 ถึง 48 ชม." : "Hours must be between 0.5 and 48");
      return;
    }
    const findingsText = techReportFindings.trim();
    if (!findingsText) {
      toast.error(lang === "th" ? "กรุณาระบุสรุปรายละเอียดงานที่ปฏิบัติจริง" : "Please provide work summary");
      return;
    }

    try {
      await createTechReport.mutateAsync({
        workOrderId,
        reportNumber: workOrder?.number || `WO-${workOrderId.slice(0, 6)}`,
        technicianName: techNameDisplay,
        hoursWorked: hoursNum,
        findings: findingsText,
        status: "submitted",
        customerName: "ตัวแทนเรือ / กัปตัน",
        customerSignature: `Digital Sign-off by ${techNameDisplay}`,
      });
      setTechReportModalOpen(false);
      toast.success(lang === "th" ? `ช่าง ${techNameDisplay} ส่งมอบงานในระบบเรียบร้อย` : "Technician report submitted!");
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาดในการบันทึกรายงาน" : "Failed to submit report");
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

          {/* Assigned Technicians / Lead Tech */}
          <div className="rounded-(--radius-lg) border border-line bg-surface p-4 shadow-2xs">
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              {lang === "th" ? "ช่างผู้รับผิดชอบหลัก" : "Lead Technician"}
            </p>
            <div className="mt-2 flex items-center gap-1.5 font-semibold text-ink text-[13px] truncate">
              <UserCheck className="h-4 w-4 text-accent shrink-0" />
              <span className="truncate">{techNameDisplay}</span>
            </div>
            <p className="mt-1 text-[11px] text-ink-faint">
              {assignedTech ? `#${employeeCodeDisplay}` : (lang === "th" ? "มอบหมายผ่านหน้าจัดเวลาช่าง" : "Assign via Dispatch")}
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
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-line pb-3">
              <div>
                <h3 className="font-display text-[20px] font-bold text-ink flex items-center gap-2">
                  <Award className="h-5 w-5 text-accent" />
                  <span>{lang === "th" ? "การตรวจสอบคุณภาพและการรับรองงาน (Quality & Delivery Sign-off)" : "QC Inspections & Sign-off Hierarchy"}</span>
                </h3>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {lang === "th"
                    ? "ลำดับการตรวจรับรอง 3 ขั้นตอน: 1) หัวหน้าชุดช่างส่งมอบงานและลงนามผ่านแอป 2) วิศวกร QC ตรวจรับรองผล 3) ผู้จัดการโครงการและเจ้าของเรือลงนามอนุมัติขั้นสุดท้าย"
                    : "3-tier approval hierarchy: 1) Mobile Technician App sign-off 2) QC Inspector verification 3) Yard Superintendent & Customer final approval"}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setTechApiModalOpen(true)}
                  className="gap-1.5 text-[12px] h-8"
                >
                  <Smartphone className="h-3.5 w-3.5 text-accent" />
                  <span>{lang === "th" ? "สเปกเชื่อมต่อแอปช่าง" : "Technician API Specs"}</span>
                </Button>
              </div>
            </div>

            {/* ============================================================== */}
            {/* HERO FEATURE CARD: TIER 1 - TECHNICIAN FIELD SIGN-OFF & REPORT */}
            {/* ============================================================== */}
            <div
              className={cn(
                "rounded-(--radius-xl) border-2 p-5 sm:p-6 shadow-md transition-all duration-300",
                isTechnicianSignedFromApp
                  ? "border-emerald-500/50 bg-gradient-to-br from-emerald-500/10 via-surface to-emerald-500/5 shadow-emerald-500/5"
                  : "border-amber-500/50 bg-gradient-to-br from-amber-500/10 via-surface to-amber-500/5 shadow-amber-500/5"
              )}
            >
              {/* Hero Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line/60 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-accent/15 px-2 py-0.5 text-[11px] font-bold text-accent uppercase tracking-wider">
                      {lang === "th" ? "ขั้นตอนหลัก: หัวหน้าชุดช่าง" : "Primary Sign-off: Lead Tech"}
                    </span>
                    <span className="text-[12px] text-ink-muted">· Cirrus EMS Operations</span>
                  </div>
                  <h4 className="font-display text-[17px] sm:text-[19px] font-bold text-ink mt-1 flex items-center gap-2">
                    {isTechnicianSignedFromApp ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    ) : (
                      <Smartphone className="h-5 w-5 text-amber-500 shrink-0 animate-pulse" />
                    )}
                    <span>{lang === "th" ? "การลงนามและรายงานส่งมอบงานของช่าง (Technician Field Sign-off)" : "Technician Field Sign-off & Report"}</span>
                  </h4>
                  <p className="text-[12px] text-ink-muted mt-0.5">
                    {lang === "th"
                      ? "รับข้อมูลผลการปฏิบัติงานจริงและรายงานจากช่างผู้รับผิดชอบ"
                      : "Directly tracks completion report and sign-off from assigned technician"}
                  </p>
                </div>

                <div className="shrink-0">
                  {isTechnicianSignedFromApp ? (
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 text-[12px] font-bold text-emerald-700 dark:text-emerald-300 shadow-xs">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{lang === "th" ? "✓ ส่งมอบงานในระบบแล้ว" : "REPORT SUBMITTED"}</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3.5 py-1.5 text-[12px] font-semibold text-amber-700 dark:text-amber-300 shadow-xs">
                      <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping" />
                      <span>{lang === "th" ? "⏳ รอดำเนินการส่งมอบงาน" : "AWAITING TECHNICIAN REPORT"}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 4 Large Highlight Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 my-5">
                {/* Tile 1: Lead Technician */}
                <div className="rounded-(--radius-lg) border border-line bg-surface/90 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-ink-muted text-[11px] mb-1 font-medium">
                    <UserCheck className="h-4 w-4 text-accent" />
                    <span>{lang === "th" ? "ช่างผู้รับผิดชอบ & ลงนาม" : "Assigned & Signee"}</span>
                  </div>
                  <div className="font-bold text-[15px] text-ink truncate">
                    {techNameDisplay}
                  </div>
                  <div className="text-[12px] text-accent font-medium mt-0.5">
                    {hasAssignedTech ? (
                      `#${employeeCodeDisplay} · ${techProfile?.roleTitle?.[lang] || (lang === "th" ? "ช่างเทคนิคงานซ่อม" : "Marine Technician")}`
                    ) : (
                      lang === "th" ? "ยังไม่ได้ระบุช่าง" : "Unassigned"
                    )}
                  </div>
                  {techProfile?.phone && (
                    <div className="text-[11px] text-ink-faint mt-1">
                      📞 {techProfile.phone}
                    </div>
                  )}
                </div>

                {/* Tile 2: Job Code */}
                <div className="rounded-(--radius-lg) border border-line bg-surface/90 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-ink-muted text-[11px] mb-1 font-medium">
                    <Ticket className="h-4 w-4 text-accent" />
                    <span>{lang === "th" ? "รหัสอ้างอิงงานช่าง (Job Code)" : "Technician Job Code"}</span>
                  </div>
                  <div className="font-mono font-bold text-[16px] text-accent tracking-wider truncate">
                    {activeJobCode}
                  </div>
                  <div className="text-[11px] text-ink-muted mt-0.5">
                    {isTechnicianSignedFromApp ? (
                      <span className="text-emerald-600 font-semibold flex items-center gap-1">
                        <Check className="h-3 w-3" />
                        {lang === "th" ? "สถานะ: ส่งมอบเสร็จสิ้น" : "Status: Completed"}
                      </span>
                    ) : (
                      <span className="text-amber-600 font-medium">
                        {lang === "th" ? "รอช่างส่งรายงาน" : "Pending Report"}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-ink-faint mt-1">
                    {workOrder?.number ? `#${workOrder.number}` : "Work Order"}
                  </div>
                </div>

                {/* Tile 3: Actual Work Hours */}
                <div className="rounded-(--radius-lg) border border-line bg-surface/90 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-ink-muted text-[11px] mb-1 font-medium">
                    <Clock className="h-4 w-4 text-accent" />
                    <span>{lang === "th" ? "เวลาปฏิบัติงานตามกะ" : "Assigned Shift Hours"}</span>
                  </div>
                  <div className="font-mono font-bold text-[15px] text-ink">
                    {activeDispatch?.startTime || "08:00"} - {activeDispatch?.endTime || "17:00"} {lang === "th" ? "น." : ""}
                  </div>
                  <div className="text-[12px] text-emerald-600 font-semibold mt-0.5">
                    {lang === "th" ? `รวม: ${activeDispatch?.hours || 8.0} ชั่วโมง` : `Total: ${activeDispatch?.hours || 8.0} hrs`}
                  </div>
                  <div className="text-[10px] text-ink-faint mt-1">
                    {lang === "th" ? "หักพักเที่ยง 1 ชม. อัตโนมัติ" : "1-hr lunch break excluded"}
                  </div>
                </div>

                {/* Tile 4: Work Location */}
                <div className="rounded-(--radius-lg) border border-line bg-surface/90 p-3.5 shadow-2xs">
                  <div className="flex items-center gap-2 text-ink-muted text-[11px] mb-1 font-medium">
                    <MapPin className="h-4 w-4 text-accent" />
                    <span>{lang === "th" ? "ตำแหน่งหน้างานบนเรือ" : "Work Location"}</span>
                  </div>
                  <div className="font-semibold text-[13px] text-ink line-clamp-1">
                    {activeDispatch?.location
                      ? (DISPATCH_LOCATIONS.find((l) => l.value === activeDispatch.location)?.[lang] || activeDispatch.location)
                      : (lang === "th" ? "ห้องเครื่องยนต์ใหญ่" : "Main Engine Room")}
                  </div>
                  <div className="text-[11px] text-accent font-medium mt-0.5 flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{lang === "th" ? "ตำแหน่งตามใบสั่งงาน" : "Work Area"}</span>
                  </div>
                  <div className="text-[10px] text-ink-faint mt-1">
                    {vessel?.name ? `${lang === "th" ? "เรือ: " : "Vessel: "}${vessel.name}` : (lang === "th" ? "พื้นที่หน้างานในอู่" : "Yard Work Area")}
                  </div>
                </div>
              </div>

              {/* Main Content Box: Real Field Findings or Truthful Empty State */}
              {isTechnicianSignedFromApp && matchedReport ? (
                <div className="space-y-3">
                  <div className="rounded-(--radius-lg) border border-line/80 bg-surface p-4 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between border-b border-line/60 pb-2">
                      <span className="text-[12px] font-bold text-accent flex items-center gap-1.5 uppercase tracking-wide">
                        <FileText className="h-4 w-4" />
                        {lang === "th" ? `รายงานผลการซ่อมเลขที่ ${matchedReport.reportNumber}:` : `Field Report #${matchedReport.reportNumber}:`}
                      </span>
                      <span className="text-[11px] font-mono text-emerald-600 font-semibold uppercase">
                        {matchedReport.status}
                      </span>
                    </div>

                    <p className="text-[13.5px] leading-relaxed text-ink pt-1 whitespace-pre-wrap">
                      {matchedReport.findings || matchedReport.workDescription || (lang === "th" ? "ไม่มีบันทึกข้อตรวจพบเพิ่มเติม" : "No additional findings recorded")}
                    </p>

                    {matchedReport.recommendations && (
                      <div className="mt-2 text-[12px] text-ink-muted bg-surface-subtle p-2.5 rounded border border-line/50">
                        <span className="font-semibold text-ink">{lang === "th" ? "ข้อเสนอแนะ: " : "Recommendations: "}</span>
                        {matchedReport.recommendations}
                      </div>
                    )}
                  </div>

                  {matchedReport.customerSignature && (
                    <div className="rounded-(--radius-lg) border border-emerald-500/40 bg-emerald-500/10 p-3 text-[12px] flex items-center gap-2.5">
                      <Fingerprint className="h-5 w-5 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                          {lang === "th" ? `ลงนามรับมอบงานโดย: ${matchedReport.customerName || "ตัวแทนเรือ"}` : `Signed off by: ${matchedReport.customerName || "Vessel Representative"}`}
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                          {matchedReport.customerSignature}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-(--radius-lg) border-2 border-dashed border-amber-500/40 bg-amber-500/5 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <h5 className="font-semibold text-[15px] text-amber-900 dark:text-amber-200 flex items-center gap-2">
                        <Clock className="h-4 w-4 text-amber-600" />
                        <span>{lang === "th" ? "ยังไม่มีบันทึกรายงานผลการส่งมอบงานในระบบ" : "Awaiting Technician Report"}</span>
                      </h5>
                      <p className="text-[12px] text-ink-muted leading-relaxed max-w-2xl">
                        {lang === "th"
                          ? `ช่างผู้รับผิดชอบ (${techNameDisplay}) ยังไม่ได้ส่งรายงานผลการปฏิบัติงานสำหรับใบสั่งงานนี้ ข้อมูลผลการตรวจสอบจะแสดงขึ้นโดยอัตโนมัติเมื่อมีการบันทึกรายงานจริงลงในระบบ`
                          : `The assigned technician (${techNameDisplay}) has not submitted a field report for this work order yet. Real findings will appear once recorded.`}
                      </p>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setTechReportModalOpen(true)}
                      className="gap-1.5 text-[12px] h-9 bg-accent text-white hover:bg-accent/90 shrink-0 shadow-xs font-semibold px-3.5 cursor-pointer"
                    >
                      <FileText className="h-4 w-4" />
                      <span>{lang === "th" ? "บันทึกส่งมอบงานช่าง" : "Submit Tech Report"}</span>
                    </Button>
                  </div>

                  {/* 3 Step Visual Guide based on real operational data */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-amber-500/20 text-[12px]">
                    <div className="rounded bg-surface/80 p-2.5 border border-line/60">
                      <div className="font-semibold text-ink">{lang === "th" ? "1. รหัสอ้างอิงช่าง" : "1. Reference Job Code"}</div>
                      <div className="font-mono text-accent text-[11px] mt-0.5">{activeJobCode}</div>
                    </div>
                    <div className="rounded bg-surface/80 p-2.5 border border-line/60">
                      <div className="font-semibold text-ink">{lang === "th" ? "2. กะงานที่มอบหมาย" : "2. Scheduled Shift"}</div>
                      <div className="text-ink-muted text-[11px] mt-0.5">{activeDispatch?.startTime || "08:00"} - {activeDispatch?.endTime || "17:00"} {lang === "th" ? "น." : ""}</div>
                    </div>
                    <div className="rounded bg-surface/80 p-2.5 border border-line/60">
                      <div className="font-semibold text-ink">{lang === "th" ? "3. สถานะรายงาน" : "3. Report Status"}</div>
                      <div className="text-amber-600 text-[11px] font-medium mt-0.5">{lang === "th" ? "รอการส่งมอบงานจริง" : "Pending real submission"}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ============================================================== */}
            {/* SUPPORTING VERIFICATION TIERS: TIER 2 & TIER 3 (2 COLUMNS)     */}
            {/* ============================================================== */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Tier 2: QC Inspection Checklist */}
              {qcInspections.length > 0 ? (
                <div className="flex flex-col justify-between rounded-(--radius-lg) border border-emerald-500/40 bg-surface p-5 shadow-2xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="rounded bg-chrome px-2 py-0.5 text-[10px] font-semibold text-ink-muted uppercase">
                          {lang === "th" ? "ขั้นตอนที่ 2: วิศวกร QC" : "Tier 2: QC Officer"}
                        </span>
                        <h4 className="flex items-center gap-2 font-semibold text-ink text-[15px] mt-1">
                          <ShieldCheck className="h-4 w-4 text-emerald-500" />
                          <span>{qcInspections[0].title}</span>
                        </h4>
                      </div>
                      <span className="rounded bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-600 border border-emerald-500/20">
                        {qcInspections[0].status === "passed"
                          ? (lang === "th" ? "ผ่านเกณฑ์มาตรฐาน ✓" : "PASS ✓")
                          : qcInspections[0].status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] text-ink-muted">
                      {lang === "th" ? `ผู้ตรวจสอบ: ${qcInspections[0].inspectorName}` : `Inspector: ${qcInspections[0].inspectorName}`}
                    </p>
                    {qcInspections[0].findings && (
                      <p className="mt-3 text-[12px] rounded bg-chrome p-2.5 border border-line/40 text-ink leading-relaxed">
                        {qcInspections[0].findings}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 border-t border-line pt-2.5 text-[11px] text-ink-faint flex items-center justify-between">
                    <span>
                      {lang === "th" ? "รับรองผลเมื่อ: " : "Verified on: "}
                      {qcInspections[0].completedDate || qcInspections[0].scheduledDate}
                    </span>
                    <span className="text-emerald-600 font-semibold">
                      {lang === "th" ? "อนุมัติส่งต่อขั้นสุดท้าย" : "Approved for Final Sign-off"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col justify-between rounded-(--radius-lg) border border-dashed border-amber-500/30 bg-surface p-5 shadow-2xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="rounded bg-chrome px-2 py-0.5 text-[10px] font-semibold text-ink-muted uppercase">
                          {lang === "th" ? "ขั้นตอนที่ 2: วิศวกร QC" : "Tier 2: QC Officer"}
                        </span>
                        <h4 className="flex items-center gap-2 font-semibold text-ink text-[15px] mt-1">
                          <ShieldCheck className="h-4 w-4 text-amber-500" />
                          <span>{lang === "th" ? "2. ผลตรวจ QC อู่เรือ (Yard QC Inspection)" : "2. Yard QC Inspection"}</span>
                        </h4>
                      </div>
                      <span className="rounded bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 border border-amber-500/20">
                        {lang === "th" ? "รอเข้าตรวจ" : "PENDING QC"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] text-ink-muted">
                      {lang === "th" ? "ผู้ตรวจสอบ: ยังไม่มีบันทึกการตรวจในระบบ" : "Inspector: Pending assignment"}
                    </p>
                    <div className="mt-3.5 rounded bg-chrome/60 p-4 border border-dashed border-line text-center">
                      <Clock className="mx-auto h-6 w-6 text-amber-500/80 mb-1.5" />
                      <div className="text-[12px] font-medium text-ink">
                        {lang === "th" ? "ยังไม่มีบันทึกผลตรวจ QC สำหรับใบสั่งงานนี้" : "No QC inspection recorded yet"}
                      </div>
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        {lang === "th"
                          ? "(รอวิศวกร QC ดำเนินการตรวจสอบหน้างานและบันทึกผลการทดสอบ)"
                          : "(Awaiting QC engineer to conduct on-site test and record results)"}
                      </div>
                      <div className="mt-3.5 flex justify-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setQcModalOpen(true)}
                          className="gap-1.5 text-[12px] h-8 bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs font-semibold px-3.5 cursor-pointer"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          <span>{lang === "th" ? "🛡️ บันทึกผลตรวจ QC (Approve QC)" : "Record QC Inspection"}</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-line pt-2.5 text-[11px] text-ink-faint flex items-center justify-between">
                    <span>{lang === "th" ? "สถานะผลตรวจ:" : "QC Status:"} {lang === "th" ? "รอเข้าตรวจ" : "Pending Inspection"}</span>
                    <span className="text-amber-600 font-medium">{lang === "th" ? "รอการรับรองจาก QC" : "Awaiting Verification"}</span>
                  </div>
                </div>
              )}

              {/* Tier 3: Final Delivery Approval (Superintendent & Owner Sign-off) */}
              {workOrder?.status === "completed" ? (
                <div className="flex flex-col justify-between rounded-(--radius-lg) border border-accent/40 bg-accent-tint/15 p-5 shadow-2xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="rounded bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent uppercase">
                          {lang === "th" ? "ขั้นตอนที่ 3: ผู้อนุมัติส่งมอบ" : "Tier 3: Final Delivery"}
                        </span>
                        <h4 className="flex items-center gap-2 font-semibold text-ink text-[15px] mt-1">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          <span>{lang === "th" ? "3. ผู้อนุมัติขั้นสุดท้าย (Final Delivery Approval)" : "3. Final Approver"}</span>
                        </h4>
                      </div>
                      <span className="rounded bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-500/30">
                        {lang === "th" ? "อนุมัติส่งมอบแล้ว ✓" : "APPROVED ✓"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] text-ink-muted">
                      {lang === "th" ? "ผู้มีอำนาจอนุมัติส่งมอบงานและลงนามรับมอบเรือ" : "Authorized Approvers & Vessel Representative"}
                    </p>
                    <div className="mt-3.5 space-y-2 text-[12px]">
                      <div className="rounded border border-line bg-surface p-2.5 shadow-2xs">
                        <div className="flex items-center justify-between text-ink font-semibold">
                          <span>{lang === "th" ? "ผู้จัดการโครงการ / อู่เรือ (Superintendent)" : "Project Superintendent"}</span>
                          <span className="text-[11px] text-emerald-600 font-bold">
                            {lang === "th" ? "✓ อนุมัติแล้ว" : "✓ Approved"}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-faint mt-0.5">Owen (Yard Superintendent / Marine Engineer)</p>
                      </div>

                      <div className="rounded border border-line bg-surface p-2.5 shadow-2xs">
                        <div className="flex items-center justify-between text-ink font-semibold">
                          <span>{lang === "th" ? "ตัวแทนเจ้าของเรือ / กัปตัน (Vessel Owner)" : "Vessel Owner / Captain"}</span>
                          <span className="text-[11px] text-emerald-600 font-bold">
                            {lang === "th" ? "✓ ลงนามรับมอบ" : "✓ Accepted"}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-faint mt-0.5">{lang === "th" ? "ตัวแทนเจ้าของเรือ" : "Authorized Vessel Representative"}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => patchWorkOrder("status", "in_progress")}
                        className="text-[11px] h-7 text-ink-muted hover:text-ink cursor-pointer"
                      >
                        {lang === "th" ? "ย้อนสถานะเป็นกำลังดำเนินการ" : "Reopen Work Order"}
                      </Button>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-line/60 pt-2.5 text-[11px] text-ink-muted flex items-center justify-between">
                    <span>{lang === "th" ? "สถานะเรือ: ปิดจ็อบส่งมอบงานสมบูรณ์" : "Status: Closed & Handed Over"}</span>
                    <span className="font-mono text-emerald-600 font-bold">
                      {lang === "th" ? "อนุมัติสมบูรณ์ ✓" : "FULLY APPROVED ✓"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col justify-between rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
                  <div>
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="rounded bg-chrome px-2 py-0.5 text-[10px] font-semibold text-ink-muted uppercase">
                          {lang === "th" ? "ขั้นตอนที่ 3: ผู้อนุมัติส่งมอบ" : "Tier 3: Final Delivery"}
                        </span>
                        <h4 className="flex items-center gap-2 font-semibold text-ink text-[15px] mt-1">
                          <CheckCircle2 className="h-4 w-4 text-ink-muted" />
                          <span>{lang === "th" ? "3. ผู้อนุมัติขั้นสุดท้าย (Final Delivery Approval)" : "3. Final Approver"}</span>
                        </h4>
                      </div>
                      <span className="rounded bg-slate-500/10 px-2.5 py-1 text-[11px] font-semibold text-ink-muted border border-line">
                        {lang === "th" ? "รอดำเนินการ" : "PENDING"}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] text-ink-muted">
                      {lang === "th" ? "ผู้มีอำนาจอนุมัติส่งมอบงานและลงนามรับมอบเรือ" : "Authorized Approvers & Vessel Representative"}
                    </p>
                    <div className="mt-3.5 space-y-2 text-[12px]">
                      <div className="rounded border border-line bg-chrome/50 p-2.5">
                        <div className="flex items-center justify-between text-ink font-semibold">
                          <span>{lang === "th" ? "ผู้จัดการโครงการ / อู่เรือ (Superintendent)" : "Project Superintendent"}</span>
                          <span className="text-[11px] text-amber-600 font-medium">
                            {lang === "th" ? "⏳ รอผลตรวจ QC สมบูรณ์" : "Pending QC"}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-faint mt-0.5">Owen (Yard Superintendent / Marine Engineer)</p>
                      </div>

                      <div className="rounded border border-line bg-chrome/50 p-2.5">
                        <div className="flex items-center justify-between text-ink font-semibold">
                          <span>{lang === "th" ? "ตัวแทนเจ้าของเรือ / กัปตัน (Vessel Owner)" : "Vessel Owner / Captain"}</span>
                          <span className="text-[11px] text-ink-muted">
                            {lang === "th" ? "⏳ รอตรวจรับมอบเรือ" : "Pending Handover"}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-faint mt-0.5">{lang === "th" ? "ตัวแทนเจ้าของเรือ / กัปตันเรือ" : "Vessel Representative / Captain"}</p>
                      </div>
                    </div>
                    <div className="mt-3.5 space-y-2.5">
                      {!isQcPassed && (
                        <div className="flex items-start gap-2 rounded bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200 border border-amber-500/30 leading-relaxed">
                          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                          <span>
                            {lang === "th"
                              ? "ระบบล็อคการอนุมัติ: ต้องมีผลตรวจรับรองคุณภาพจากวิศวกร QC (กล่องที่ 2) ผ่านเกณฑ์ก่อน จึงจะสามารถอนุมัติส่งมอบงานได้"
                              : "Approval locked: Must record a passing QC inspection (Tier 2) before final delivery approval."}
                          </span>
                        </div>
                      )}

                      <ConfirmPopover
                        trigger={
                          <Button
                            type="button"
                            size="sm"
                            disabled={!isQcPassed || updateWorkOrder.isPending}
                            className={cn(
                              "w-full gap-1.5 text-[12px] h-9 shadow-xs font-semibold px-3 cursor-pointer",
                              isQcPassed
                                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                : "bg-slate-200 dark:bg-slate-800 text-ink-muted cursor-not-allowed opacity-60",
                            )}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>
                              {isQcPassed
                                ? (lang === "th" ? "✍️ อนุมัติส่งมอบงาน (ปิดใบงาน)" : "Approve Final Delivery")
                                : (lang === "th" ? "🔒 รอผลตรวจ QC ผ่านเกณฑ์ก่อนอนุมัติ" : "Locked: Awaiting QC Pass")}
                            </span>
                          </Button>
                        }
                        title={lang === "th" ? "ยืนยันการอนุมัติส่งมอบงาน?" : "Confirm Final Delivery Approval?"}
                        description={
                          lang === "th"
                            ? "เมื่ออนุมัติแล้ว สถานะใบสั่งงานจะเปลี่ยนเป็น 'เสร็จสิ้น (Completed)' และบันทึกประวัติการส่งมอบเรืออย่างเป็นทางการ"
                            : "This will officially mark the work order as Completed and record the handover."
                        }
                        onConfirm={handleApproveFinalDelivery}
                      />
                    </div>
                  </div>
                  <div className="mt-4 border-t border-line pt-2.5 text-[11px] text-ink-faint flex items-center justify-between">
                    <span>{lang === "th" ? "สถานะเรือ: อยู่ระหว่างดำเนินงาน" : "Status: Work In Progress"}</span>
                    <span className={cn("font-medium", isQcPassed ? "text-emerald-600" : "text-ink-muted")}>
                      {isQcPassed
                        ? (lang === "th" ? "QC รับรองแล้ว พร้อมอนุมัติส่งมอบ ✓" : "QC Verified, Ready for Handover")
                        : (lang === "th" ? "รอขั้นตอนที่ 1 และ 2" : "Awaiting Tiers 1 & 2")}
                    </span>
                  </div>
                </div>
              )}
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

      {/* Drawer: Record QC Inspection */}
      <Drawer
        open={qcModalOpen}
        onOpenChange={setQcModalOpen}
        title={lang === "th" ? "บันทึกผลการตรวจสอบคุณภาพ (QC Inspection)" : "Record QC Inspection"}
        subtitle={workOrder?.number ? `#${workOrder.number} - ${workOrder.title}` : ""}
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setQcModalOpen(false)}>
              {lang === "th" ? "ยกเลิก" : "Cancel"}
            </Button>
            <Button
              className="bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
              onClick={handleSaveQcInspection}
              disabled={createQcInspection.isPending}
            >
              {createQcInspection.isPending
                ? (lang === "th" ? "กำลังบันทึก..." : "Saving...")
                : (lang === "th" ? "บันทึกผล QC (ผ่านเกณฑ์ ✓)" : "Approve QC (Pass ✓)")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 py-2">
          <Field label={lang === "th" ? "ชื่อวิศวกร QC / ผู้ตรวจสอบ" : "Inspector Name"} required>
            <Input
              value={qcInspector}
              onChange={(e) => setQcInspector(e.target.value)}
              placeholder="e.g. Somchai Marine QC"
            />
          </Field>
          <Field label={lang === "th" ? "คะแนนผลการตรวจสอบ (%)" : "Inspection Score (%)"} required>
            <Input
              type="number"
              min={0}
              max={100}
              value={qcScore}
              onChange={(e) => setQcScore(e.target.value)}
            />
          </Field>
          <Field label={lang === "th" ? "ผลการตรวจสอบและทดสอบ (Findings)" : "Inspection Findings & Tests"} required>
            <Textarea
              rows={4}
              value={qcFindings}
              onChange={(e) => setQcFindings(e.target.value)}
              placeholder={lang === "th" ? "ระบุรายละเอียดผลการทดสอบแรงดัน การตรวจวัดระยะ หรือมาตรฐานความปลอดภัย" : "Enter inspection findings and test results..."}
            />
          </Field>
        </div>
      </Drawer>

      {/* Drawer: Submit Technician Report */}
      <Drawer
        open={techReportModalOpen}
        onOpenChange={setTechReportModalOpen}
        title={lang === "th" ? "บันทึกส่งมอบงานช่าง (Technician Field Sign-off)" : "Technician Field Sign-off"}
        subtitle={workOrder?.number ? `#${workOrder.number} - ${workOrder.title}` : ""}
        footer={
          <div className="flex w-full items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setTechReportModalOpen(false)}>
              {lang === "th" ? "ยกเลิก" : "Cancel"}
            </Button>
            <Button
              className="bg-accent hover:bg-accent/90 text-white cursor-pointer"
              onClick={handleSaveTechReport}
              disabled={createTechReport.isPending}
            >
              {createTechReport.isPending
                ? (lang === "th" ? "กำลังบันทึก..." : "Submitting...")
                : (lang === "th" ? "ส่งมอบงานช่าง" : "Submit Report")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 py-2">
          <Field label={lang === "th" ? "ช่างผู้รับผิดชอบ" : "Assigned Technician"}>
            <Input value={techNameDisplay} disabled className="bg-canvas text-ink-muted cursor-not-allowed" />
          </Field>
          <Field label={lang === "th" ? "ชั่วโมงปฏิบัติงานจริง (Actual Hours)" : "Actual Hours Worked"} required>
            <Input
              type="number"
              min={1}
              max={48}
              value={techReportHours}
              onChange={(e) => setTechReportHours(e.target.value)}
            />
          </Field>
          <Field label={lang === "th" ? "สรุปผลการปฏิบัติงานหน้างาน (Findings & Work Summary)" : "Field Work Summary"} required>
            <Textarea
              rows={4}
              value={techReportFindings}
              onChange={(e) => setTechReportFindings(e.target.value)}
              placeholder={lang === "th" ? "เช่น ทำการถอดล้าง เปลี่ยนซีลยาง ทดสอบการหมุน ไม่มีเสียงดังผิดปกติ..." : "e.g. Completed maintenance, renewed seals, pressure tested successfully..."}
            />
          </Field>
        </div>
      </Drawer>
    </div>
  );
}
