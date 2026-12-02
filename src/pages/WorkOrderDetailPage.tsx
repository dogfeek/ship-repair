import { useState, useMemo, useEffect } from "react";
import { useParams, Link, useNavigate, useSearchParams } from "react-router-dom";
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
  Download,
  AlertTriangle,
  X,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import { Breadcrumb } from "@/components/Breadcrumb.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { InlineEnumCell } from "@/components/InlineEnumCell.tsx";
import { AuthenticatedImage } from "@/components/AuthenticatedImage.tsx";
import { openAuthenticatedFile } from "@/lib/authenticated-file.ts";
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
  type TechnicianDispatch,
  type DispatchStatus,
  type DispatchRole,
} from "@/api/technician-dispatches.ts";
import {
  useProjectJobParts,
  useDeleteJobPart,
  useRequestJobPart,
  useIssueJobPart,
  useUseJobPart,
  useReturnJobPart,
  useJobPartWarehouses,
  type JobPart,
} from "@/api/job-parts.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import {
  useProjectQcInspections,
  useProjectTechnicianReports,
  useReviewTechnicianReport,
  parseTechnicianReportDescription,
} from "@/api/project-qc.ts";
import { useTeamMembers } from "@/api/team-members.ts";
import { useWorkOrderSessions } from "@/api/work-sessions.ts";
import { useWorkOrderProgress, useCreateWorkProgress } from "@/api/work-progress.ts";
import { DispatchTechnicianDrawer } from "@/components/drawers/DispatchTechnicianDrawer.tsx";
import { WorkOrderDrawer } from "@/components/drawers/WorkOrderDrawer.tsx";
import { JobPartDrawer } from "@/components/drawers/JobPartDrawer.tsx";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { Input, Textarea } from "@/components/ui/Input.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { openWorkOrderHandoverPrint } from "@/lib/print-handover.ts";
import { openPartsRequisitionPrint } from "@/lib/print-parts-slip.ts";
import { cn } from "@/lib/utils.ts";
import { toast } from "sonner";
import { ApiError } from "@/api/client.ts";

export default function WorkOrderDetailPage() {
  const { vesselId = "", projectId = "", workOrderId = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, t } = useLanguage();

  const { data: vessel } = useVessel(vesselId);
  const { data: project } = useVesselProject(vesselId, projectId);
  const { data: workOrder, isLoading, refetch } = useProjectWorkOrder(projectId, workOrderId);
  const { data: workTypes = [] } = useWorkTypes();
  const [partsViewScope, setPartsViewScope] = useState<"wo" | "all">("wo");
  const { data: dispatches = [] } = useWorkOrderDispatches(workOrderId);
  const dispatchScheduledJobIds = useMemo(
    () => Array.from(new Set(dispatches.map((d) => d.scheduledJobId).filter((id): id is string => Boolean(id)))),
    [dispatches],
  );
  const { data: jobParts = [], error: jobPartsError } = useProjectJobParts(
    projectId,
    partsViewScope === "wo" ? workOrderId : undefined,
  );
  const isJobPartsUnavailable =
    jobPartsError instanceof ApiError &&
    (jobPartsError.statusCode === 404 || jobPartsError.statusCode === 405);
  const { data: workSessions = [], isLoading: isWorkSessionsLoading } = useWorkOrderSessions(
    workOrderId,
    dispatchScheduledJobIds,
  );
  const { data: progressUpdates = [] } = useWorkOrderProgress(workOrderId);
  const createWorkProgress = useCreateWorkProgress(workOrderId);
  const { data: qcInspections = [] } = useProjectQcInspections(projectId);
  const { data: teamMembers = [] } = useTeamMembers();
  const { data: techReports = [], refetch: refetchTechReports, isFetching: isFetchingReports } = useProjectTechnicianReports(
    projectId,
    workOrderId,
    workOrder?.number,
    { scheduledJobIds: dispatchScheduledJobIds },
  );

  const { currentUserId, hasPermission } = useCurrentUser();
  const canCreateWorkOrder = hasPermission(PERMISSIONS.WORK_ORDERS_CREATE);
  const canUpdateWorkOrder = hasPermission(PERMISSIONS.WORK_ORDERS_UPDATE);
  const canCreateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_CREATE);
  const canUpdateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_UPDATE);
  const canDeleteDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_DELETE);
  const canCreateParts = hasPermission(PERMISSIONS.INVENTORY_CREATE);
  const canManageParts = canCreateParts || hasPermission(PERMISSIONS.INVENTORY_UPDATE);
  const canCancelParts = hasPermission(PERMISSIONS.INVENTORY_UPDATE) || hasPermission(PERMISSIONS.INVENTORY_DELETE);
  const canReviewReport = hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_UPDATE);
  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrderId);
  const updateDispatch = useUpdateDispatch();
  const deleteDispatch = useDeleteDispatch();
  const deleteJobPart = useDeleteJobPart(projectId);
  const requestJobPart = useRequestJobPart(projectId);
  const issueJobPart = useIssueJobPart(projectId);
  const useJobPart = useUseJobPart(projectId);
  const returnJobPart = useReturnJobPart(projectId);
  const reviewReport = useReviewTechnicianReport();
  const { data: warehouses = [] } = useJobPartWarehouses();

  const rawTabParam = searchParams.get("tab");
  const initialTab =
    rawTabParam === "scope" || rawTabParam === "dispatches" || rawTabParam === "parts" || rawTabParam === "qc"
      ? rawTabParam
      : "scope";
  const [activeTab, setActiveTabState] = useState<"scope" | "dispatches" | "parts" | "qc">(initialTab);
  const setActiveTab = (tab: "scope" | "dispatches" | "parts" | "qc") => {
    setActiveTabState(tab);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", tab);
        return next;
      },
      { replace: true },
    );
  };
  useEffect(() => {
    if (
      rawTabParam === "scope" ||
      rawTabParam === "dispatches" ||
      rawTabParam === "parts" ||
      rawTabParam === "qc"
    ) {
      setActiveTabState(rawTabParam);
    }
  }, [rawTabParam]);
  const [reportFilter, setReportFilter] = useState<"all" | "submitted" | "pending">("all");
  const [expandedReportKeys, setExpandedReportKeys] = useState<Record<string, boolean>>({});
  const [revisionTarget, setRevisionTarget] = useState<{ reportId: string; currentDescription: string } | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [dispatchDrawerOpen, setDispatchDrawerOpen] = useState(false);
  const [editingDispatch, setEditingDispatch] = useState<TechnicianDispatch | null>(null);
  const [workOrderDrawerOpen, setWorkOrderDrawerOpen] = useState(false);
  const [jobPartDrawerOpen, setJobPartDrawerOpen] = useState(false);
  const [partActionState, setPartActionState] = useState<{
    mode: "issue" | "use" | "return";
    part: JobPart;
    quantity: string;
    teamMemberId: string;
    warehouseId: string;
    notes: string;
  } | null>(null);
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [prefillTechId, setPrefillTechId] = useState<string | null>(null);
  const [progressFormOpen, setProgressFormOpen] = useState(false);
  const [progressHistoryOpen, setProgressHistoryOpen] = useState(false);
  const [progressPercentInput, setProgressPercentInput] = useState<number>(0);
  const [progressNoteInput, setProgressNoteInput] = useState("");

  const latestProgressUpdate = progressUpdates[0] ?? null;
  const teamMemberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of teamMembers) {
      map.set(m.id.toLowerCase(), m.name);
    }
    return map;
  }, [teamMembers]);

  // Clean up any legacy simulated mock localStorage flags
  useEffect(() => {
    try {
      localStorage.removeItem(`ems_tech_signoff_${workOrderId}`);
    } catch (err) {
      void err;
    }
  }, [workOrderId]);

  const formatDateOnly = (val?: string | null) => {
    if (!val) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(val.trim())) return val.trim();
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return val.slice(0, 10);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const formatSubmittedAt = (iso?: string | null) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
  };

  // Build comprehensive technician assignment entries for each technician on this work order
  type TechAssignmentSlot = {
    key: string;
    technicianId?: string;
    technicianName: string;
    employeeCode: string;
    roleTitle: string;
    phone?: string;
    jobCode: string;
    date: string;
    startTime: string;
    endTime: string;
    hours: number;
    location: string;
    dispatch?: TechnicianDispatch;
    report?: (typeof techReports)[number];
  };

  const techAssignmentSlots = useMemo<TechAssignmentSlot[]>(() => {
    const slots: TechAssignmentSlot[] = [];
    const matchedReportIds = new Set<string>();

    const isReportEligibleForDispatch = (reportCreatedAt?: string, dispCreatedAt?: string) => {
      if (!dispCreatedAt || !reportCreatedAt) return true;
      const repTime = new Date(reportCreatedAt).getTime();
      const dispTime = new Date(dispCreatedAt).getTime();
      if (Number.isNaN(repTime) || Number.isNaN(dispTime)) return true;
      // Do not attach historical reports submitted before this dispatch was created
      return repTime >= dispTime - 60_000;
    };

    const findReportForTech = (
      jobCode?: string,
      techId?: string,
      techName?: string,
      dispatchCreatedAt?: string,
      scheduledJobId?: string,
    ) => {
      // 0. Direct Scheduled Job ID match (multi-shift & mobile reports linked to scheduled_jobs)
      if (scheduledJobId) {
        const sjLower = scheduledJobId.toLowerCase();
        const matchingSessionIds = new Set(
          workSessions
            .filter((session) => session.scheduledJobId?.toLowerCase() === sjLower)
            .map((session) => session.id.toLowerCase()),
        );
        const sessionMatch = techReports.find(
          (r) => !matchedReportIds.has(r.id) && r.workSessionId && matchingSessionIds.has(r.workSessionId.toLowerCase()),
        );
        if (sessionMatch) {
          matchedReportIds.add(sessionMatch.id);
          return sessionMatch;
        }
        const found = techReports.find(
          (r) =>
            !matchedReportIds.has(r.id) &&
            ((r.scheduledJobId && r.scheduledJobId.toLowerCase() === sjLower) ||
              (r.workOrderId && r.workOrderId.toLowerCase() === sjLower)),
        );
        if (found) {
          matchedReportIds.add(found.id);
          return found;
        }
      }
      // 1. Direct Job Code match
      if (jobCode) {
        const found = techReports.find((r) => !matchedReportIds.has(r.id) && r.jobCode && r.jobCode.toLowerCase() === jobCode.toLowerCase());
        if (found) {
          matchedReportIds.add(found.id);
          return found;
        }
      }
      // 2. Technician ID match
      if (techId) {
        const found = techReports.find(
          (r) => !matchedReportIds.has(r.id) && r.technicianId && r.technicianId === techId && isReportEligibleForDispatch(r.createdAt, dispatchCreatedAt),
        );
        if (found) {
          matchedReportIds.add(found.id);
          return found;
        }
      }
      // 3. Technician Name match
      if (techName) {
        const cleanName = techName.split(" ")[0].toLowerCase();
        const found = techReports.find(
          (r) => !matchedReportIds.has(r.id) && r.technicianName && r.technicianName.toLowerCase().includes(cleanName) && isReportEligibleForDispatch(r.createdAt, dispatchCreatedAt),
        );
        if (found) {
          matchedReportIds.add(found.id);
          return found;
        }
      }
      // 4. If only one tech assignment exists and there's a report matching this workOrderId
      if (dispatches.length <= 1 && (workOrder?.technicians?.length || 0) <= 1) {
        const found = techReports.find((r) => {
          if (matchedReportIds.has(r.id)) return false;
          if (!isReportEligibleForDispatch(r.createdAt, dispatchCreatedAt)) return false;
          // Guard: Do not steal report if it belongs to another technician
          if (r.technicianId && techId && r.technicianId !== techId) return false;
          return (
            r.workOrderId === workOrderId ||
            r.workOrderId === workOrder?.number ||
            r.reportNumber === workOrder?.number
          );
        });
        if (found) {
          matchedReportIds.add(found.id);
          return found;
        }
      }
      return undefined;
    };

    // 1. Map existing dispatches
    for (const disp of dispatches) {
      const member = teamMembers.find((m) => m.id === disp.technicianId);
      const meta = member?.profile;
      const memberName = member?.name;
      const resolvedTechName = disp.technicianName || memberName || (lang === "th" ? "ช่างเทคนิค" : "Technician");
      const report = findReportForTech(disp.jobCode, disp.technicianId, resolvedTechName, disp.createdAt, disp.scheduledJobId);
      slots.push({
        key: `disp-${disp.id}`,
        technicianId: disp.technicianId,
        technicianName: resolvedTechName,
        employeeCode: meta?.employeeCode || "—",
        roleTitle: meta?.roleTitle?.[lang] || (DISPATCH_ROLE_LABELS[disp.role as keyof typeof DISPATCH_ROLE_LABELS]?.[lang] ?? (lang === "th" ? "ช่างเทคนิคงานซ่อมเรือ" : "Marine Technician")),
        phone: meta?.phone,
        jobCode: disp.scheduledJobNumber || disp.jobCode || workOrder?.number || disp.workOrderNumber || "—",
        date: disp.date || report?.date || workOrder?.scheduleStart?.slice(0, 10) || "",
        startTime: disp.startTime,
        endTime: disp.endTime,
        hours: disp.hours,
        location: disp.location
          ? (DISPATCH_LOCATIONS.find((l) => l.value === disp.location)?.[lang] || disp.location)
          : (lang === "th" ? "ห้องเครื่องยนต์ใหญ่" : "Main Engine Room"),
        dispatch: disp,
        report,
      });
    }

    // 2. Map any assigned technicians in workOrder.technicians not already in dispatches
    if (workOrder?.technicians && workOrder.technicians.length > 0) {
      for (const tech of workOrder.technicians) {
        if (!slots.some((s) => s.technicianId === tech.id || s.technicianName === tech.name)) {
          const meta = teamMembers.find((member) => member.id === tech.id)?.profile;
          const prelimReport = findReportForTech("", tech.id, tech.name);
          const slotDate = (prelimReport?.date || workOrder?.scheduleStart || new Date().toISOString()).slice(0, 10);
          const autoJobCode = workOrder.number || prelimReport?.jobCode || "—";
          const report = prelimReport || findReportForTech(autoJobCode, tech.id, tech.name);

          slots.push({
            key: `tech-${tech.id}`,
            technicianId: tech.id,
            technicianName: tech.name,
            employeeCode: meta?.employeeCode || "—",
            roleTitle: meta?.roleTitle?.[lang] || (lang === "th" ? "ช่างเทคนิคงานซ่อมเรือ" : "Marine Technician"),
            phone: meta?.phone,
            jobCode: autoJobCode,
            date: slotDate,
            startTime: "08:00",
            endTime: "17:00",
            hours: 8,
            location: lang === "th" ? "ห้องเครื่องยนต์ใหญ่" : "Main Engine Room",
            report,
          });
        }
      }
    }

    // 2.1 Map assignedTo on workOrder if not yet in slots
    if (workOrder?.assignedTo && !slots.some((s) => s.technicianId === workOrder.assignedTo)) {
      const member = teamMembers.find((m) => m.id === workOrder.assignedTo);
      const meta = member?.profile;
      const name = member?.name || (lang === "th" ? "ช่างเทคนิค" : "Technician");
      const prelimReport = findReportForTech("", workOrder.assignedTo, name);
      const slotDate = (prelimReport?.date || workOrder?.scheduleStart || new Date().toISOString()).slice(0, 10);
      const autoJobCode = workOrder.number || prelimReport?.jobCode || "—";
      const report = prelimReport || findReportForTech(autoJobCode, workOrder.assignedTo, name);

      slots.push({
        key: `assigned-${workOrder.assignedTo}`,
        technicianId: workOrder.assignedTo,
        technicianName: name,
        employeeCode: meta?.employeeCode || "—",
        roleTitle: meta?.roleTitle?.[lang] || (lang === "th" ? "ช่างผู้รับผิดชอบงาน" : "Lead Marine Technician"),
        phone: meta?.phone,
        jobCode: autoJobCode,
        date: slotDate,
        startTime: "08:00",
        endTime: "17:00",
        hours: 8,
        location: lang === "th" ? "ห้องเครื่องยนต์ใหญ่" : "Main Engine Room",
        report,
      });
    }

    // 3. Any reports from operations.technician_reports in DB
    for (const rep of techReports) {
      if (!matchedReportIds.has(rep.id)) {
        matchedReportIds.add(rep.id);
        const matchedMember = rep.technicianId
          ? teamMembers.find((m) => m.id === rep.technicianId)
          : teamMembers.find((m) => m.name && rep.technicianName && m.name.toLowerCase() === rep.technicianName.toLowerCase());
        const repTechId = matchedMember?.id ?? rep.technicianId ?? undefined;
        const repTechName = matchedMember?.name || (rep.technicianName && rep.technicianName !== "ช่างเทคนิค" ? rep.technicianName : "ช่างเทคนิค");
        const meta = matchedMember?.profile;

        const repDate = (rep.date || rep.createdAt || workOrder?.scheduleStart || new Date().toISOString()).slice(0, 10);
        const autoJobCode = rep.jobCode || workOrder?.number || "—";

        slots.push({
          key: `rep-${rep.id}`,
          technicianId: repTechId,
          technicianName: repTechName,
          employeeCode: meta?.employeeCode || (repTechId ? repTechId.slice(0, 6).toUpperCase() : "TECH"),
          roleTitle:
            meta?.roleTitle?.[lang] ||
            (lang === "th" ? "ช่างผู้ส่งมอบงาน" : "Reporting Technician"),
          phone: meta?.phone,
          jobCode: autoJobCode,
          date: repDate,
          startTime: "08:00",
          endTime: "17:00",
          hours: 8,
          location: lang === "th" ? "ห้องเครื่องยนต์ใหญ่" : "Main Engine Room",
          report: rep,
        });
      }
    }

    // Sort slots: put technicians who submitted a report at the top!
    slots.sort((a, b) => {
      if (a.report && !b.report) return -1;
      if (!a.report && b.report) return 1;
      return 0;
    });

    // 4. Fallback if empty
    if (slots.length === 0) {
      const fallbackJobCode = workOrder?.number || "—";
      slots.push({
        key: "unassigned",
        technicianName: lang === "th" ? "ยังไม่ได้ระบุช่าง" : "Unassigned",
        employeeCode: "—",
        roleTitle: lang === "th" ? "ยังไม่มีการจ่ายงานช่าง" : "No crew assigned",
        jobCode: fallbackJobCode,
        date: workOrder?.scheduleStart?.slice(0, 10) || "",
        startTime: "08:00",
        endTime: "17:00",
        hours: 8,
        location: lang === "th" ? "ห้องเครื่องยนต์ใหญ่" : "Main Engine Room",
      });
    }

    return slots;
  }, [dispatches, workOrder, techReports, workSessions, workOrderId, lang, teamMembers]);

  // Overall check if all assigned technicians or at least one has signed
  const isAnyTechnicianSigned = techAssignmentSlots.some(
    (slot) => Boolean(slot.report && (slot.report.status === "submitted" || slot.report.status === "approved")),
  );

  // Quality Assurance Guard: Work Order can only be fully closed/completed if QC passed
  const isQcPassed = qcInspections.some((qc) => qc.status === "passed");

  const workTypeName = useMemo(() => {
    if (!workOrder?.workTypeId) return null;
    return workTypes.find((wt) => wt.id === workOrder.workTypeId)?.name;
  }, [workOrder?.workTypeId, workTypes]);

  const unreturnedPartsCount = useMemo(
    () =>
      (jobParts as JobPart[]).filter(
        (p) =>
          p.workOrderId === workOrderId &&
          Math.max(0, p.quantityIssued - p.quantityUsed - p.quantityReturned) > 0,
      ).length,
    [jobParts, workOrderId],
  );

  const patchWorkOrder = async (field: "status" | "priority", value: string) => {
    // Human error guard: Ask for explicit confirmation before cancelling a work order
    if (field === "status" && value === "cancelled") {
      const confirmCancel = window.confirm(
        lang === "th"
          ? "คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบสั่งงานนี้? การยกเลิกจะมีผลต่อตารางงานช่างและพัสดุที่เกี่ยวข้อง"
          : "Are you sure you want to cancel this work order?",
      );
      if (!confirmCancel) return;
    }

    if (field === "status" && value === "completed" && unreturnedPartsCount > 0) {
      const confirmClose = window.confirm(
        lang === "th"
          ? `ยังมีอะไหล่ที่เบิกออกแล้วแต่ยังไม่ได้บันทึกใช้จริงหรือส่งคืนคลัง ${unreturnedPartsCount} รายการ ต้องการปิดใบสั่งงานนี้เลยหรือไม่?`
          : `There are still ${unreturnedPartsCount} issued part(s) not marked as Used or Returned. Complete this work order anyway?`,
      );
      if (!confirmClose) return;
    }

    try {
      await updateWorkOrder.mutateAsync({ [field]: value } as never);
      toast.success(lang === "th" ? "อัปเดตสถานะสำเร็จ" : "Updated successfully");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  const handleApproveFinalDelivery = async () => {
    if (unreturnedPartsCount > 0) {
      const confirmClose = window.confirm(
        lang === "th"
          ? `ยังมีอะไหล่ที่เบิกออกแล้วแต่ยังไม่ได้บันทึกใช้จริงหรือส่งคืนคลัง ${unreturnedPartsCount} รายการ ต้องการอนุมัติปิดใบสั่งงานนี้เลยหรือไม่?`
          : `There are still ${unreturnedPartsCount} issued part(s) not marked as Used or Returned. Approve and close anyway?`,
      );
      if (!confirmClose) return;
    }
    try {
      await updateWorkOrder.mutateAsync({ status: "completed" });
      toast.success(
        lang === "th"
          ? "ผู้จัดการโครงการลงนามอนุมัติส่งมอบงานเรียบร้อย (ปิดใบงานสมบูรณ์)"
          : "Work order approved and closed successfully!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    }
  };

  const handleUpdateDispatchStatus = async (dispatchId: string, status: DispatchStatus) => {
    try {
      await updateDispatch.mutateAsync({ id: dispatchId, status });
      toast.success(lang === "th" ? "อัปเดตสถานะงานช่างเรียบร้อย" : "Dispatch status updated");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "เกิดข้อผิดพลาด" : "Failed to update"));
    }
  };

  const handleDeleteDispatch = async (dispatchId: string) => {
    try {
      const target = dispatches.find((d) => d.id === dispatchId);
      await deleteDispatch.mutateAsync(dispatchId);

      // Sync work_orders.technicianIds when the technician has no remaining dispatches on this WO
      if (target?.technicianId && workOrder) {
        const hasOtherDispatch = dispatches.some(
          (d) => d.id !== dispatchId && d.technicianId === target.technicianId,
        );
        if (!hasOtherDispatch) {
          const remainingIds = (workOrder.technicians || [])
            .map((t) => t.id)
            .filter((id) => id !== target.technicianId);
          try {
            await updateWorkOrder.mutateAsync({
              ...(workOrder.assignedTo === target.technicianId ? { assignedTo: remainingIds[0] || null } : {}),
              technicianIds: remainingIds,
            } as never);
            refetch();
          } catch {
            // Non-fatal: assignment row already deleted
          }
        }
      }

      toast.success(lang === "th" ? "ลบการมอบหมายงานเรียบร้อย" : "Dispatch removed");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "เกิดข้อผิดพลาด" : "Failed to remove"));
    }
  };

  // Total hours dispatched
  const totalDispatchedHours =
    Math.round(dispatches.reduce((acc, d) => acc + (d.status !== "cancelled" ? d.hours : 0), 0) * 10) / 10;

  // Active crew roster (combines formal dispatches, assigned crew, and reporting technicians)
  const rosterCrew = useMemo(() => {
    return techAssignmentSlots.filter((s) => s.key !== "unassigned");
  }, [techAssignmentSlots]);

  const uniqueCrewNames = useMemo(() => {
    return Array.from(new Set(rosterCrew.map((s) => s.technicianName).filter(Boolean)));
  }, [rosterCrew]);

  const totalCrewHours = useMemo(() => {
    if (rosterCrew.length > 0) {
      return Math.round(rosterCrew.reduce((acc, s) => acc + (s.hours || 8), 0) * 10) / 10;
    }
    return totalDispatchedHours;
  }, [rosterCrew, totalDispatchedHours]);

  const openNewDispatch = () => {
    setEditingDispatch(null);
    setPrefillTechId(null);
    setDispatchDrawerOpen(true);
  };

  const openNewDispatchForTech = (techId?: string) => {
    setEditingDispatch(null);
    setPrefillTechId(techId ?? null);
    setDispatchDrawerOpen(true);
  };

  const openEditDispatch = (disp: TechnicianDispatch) => {
    setPrefillTechId(null);
    setEditingDispatch(disp);
    setDispatchDrawerOpen(true);
  };

  const handleRemoveAssignedTech = async (techId?: string) => {
    if (!techId || !workOrder) return;
    try {
      const remainingIds = (workOrder.technicians || [])
        .map((t) => t.id)
        .filter((id) => id !== techId);
      await updateWorkOrder.mutateAsync({
        ...(workOrder.assignedTo === techId ? { assignedTo: remainingIds[0] || null } : {}),
        technicianIds: remainingIds,
      } as never);

      // Also remove any matching hr.work_assignments rows for this technician on this WO
      const matchingDispatches = dispatches.filter((d) => d.technicianId === techId);
      await Promise.all(matchingDispatches.map((d) => deleteDispatch.mutateAsync(d.id)));

      toast.success(lang === "th" ? "นำช่างออกจากใบงานเรียบร้อย" : "Technician removed from work order");
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (lang === "th" ? "ไม่สามารถนำช่างออกได้" : "Failed to remove technician"));
    }
  };

  const handleCancelJobPart = async (part: JobPart) => {
    const confirmed = window.confirm(
      lang === "th"
        ? `ต้องการยกเลิกการขอเบิก "${part.partName}" (${part.quantityRequested} ${part.unit}) ใช่หรือไม่?`
        : `Cancel requisition for "${part.partName}" (${part.quantityRequested} ${part.unit})?`,
    );
    if (!confirmed) return;
    try {
      await deleteJobPart.mutateAsync(part.id);
      toast.success(lang === "th" ? `ยกเลิกการขอเบิก "${part.partName}" เรียบร้อย` : "Part requisition cancelled");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "ไม่สามารถยกเลิกการขอเบิกได้" : "Failed to cancel requisition"));
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1400px] p-8 text-center text-ink-muted">
        {lang === "th" ? "กำลังโหลดข้อมูลใบสั่งงาน…" : "Loading work order details…"}
      </div>
    );
  }

  if (!workOrder) {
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
        {/* Command Deck Hero Card (30% Deep Navy, 10% Turquoise Highlights, 60% Canvas Context) */}
        <div className="mb-6 rounded-[10px] border border-[#1E3A5F] bg-gradient-to-br from-[#0B1F3A] via-[#132D52] to-[#0B1F3A] p-5 sm:p-6 text-white shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] relative overflow-hidden">
          {/* Subtle maritime decorative glow */}
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#40E0D0]/10 blur-3xl" />
          <div className="pointer-events-none absolute -left-20 -bottom-20 h-64 w-64 rounded-full bg-[#142945]/50 blur-2xl" />

          {/* Top Header Row: Back button, Title & Actions */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => navigate(`/vessels/${vesselId}/projects/${projectId}`)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-(--radius-md) border border-white/15 bg-white/5 text-white/80 transition hover:border-[#40E0D0]/50 hover:bg-white/10 hover:text-white cursor-pointer shadow-xs mt-0.5 sm:mt-0"
                title={lang === "th" ? "กลับไปหน้าโครงการ" : "Back to project"}
                aria-label={lang === "th" ? "กลับไปหน้าโครงการ" : "Back to project"}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-[12px] font-bold px-2.5 py-0.5 rounded bg-[#40E0D0]/20 text-[#40E0D0] border border-[#40E0D0]/40 tracking-wider">
                    #{workOrder.number}
                  </span>
                  {workOrder.billable && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      {t.projectDetail.orders.billable}
                    </span>
                  )}
                  {jobSystemLabel && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-white/10 text-white/90 border border-white/15">
                      {jobSystemLabel}
                    </span>
                  )}
                  {vessel?.name && (
                    <span className="text-[12px] text-white/60 font-medium">
                      🚢 {vessel.name} {project?.name ? `· ${project.name}` : ""}
                    </span>
                  )}
                </div>
                <h1 className="mt-1.5 font-display text-[22px] sm:text-[26px] font-bold text-white tracking-tight leading-snug">
                  {workOrder.title}
                </h1>
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-2.5 ml-auto sm:ml-0">
              {canCreateDispatch && (
                <Button
                  onClick={openNewDispatch}
                  className="gap-2 bg-[#0D9488] text-white font-semibold hover:bg-[#0F766E] shadow-xs transition-all h-9.5 px-4"
                >
                  <Plus className="h-4 w-4" />
                  <span>{lang === "th" ? "กระจายงานให้ช่าง" : "Dispatch Technician"}</span>
                </Button>
              )}

              <Button
                variant="secondary"
                onClick={() => {
                  const opened = openWorkOrderHandoverPrint({
                    lang,
                    vesselName: vessel?.name || "—",
                    projectName: project?.name || "—",
                    portName: project?.portName,
                    workOrderNumber: workOrder.number,
                    workOrderTitle: workOrder.title,
                    workOrderDescription: workOrder.description,
                    status: workOrder.status,
                    priority: workOrder.priority,
                    scheduleStart: workOrder.scheduleStart,
                    scheduleEnd: workOrder.scheduleEnd,
                    crew: rosterCrew.map((s) => ({
                      technicianName: s.technicianName,
                      employeeCode: s.employeeCode,
                      roleTitle: s.roleTitle,
                      jobCode: s.jobCode,
                      date: s.date,
                      startTime: s.startTime,
                      endTime: s.endTime,
                      hours: s.hours,
                      hasReport: Boolean(s.report),
                    })),
                    reports: techReports,
                  });
                  if (!opened) {
                    toast.error(
                      lang === "th"
                        ? "เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up"
                        : "Pop-up blocked — please allow pop-ups to print",
                    );
                  }
                }}
                className="gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white h-9.5"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{lang === "th" ? "พิมพ์ใบสรุป (PDF)" : "Print / PDF"}</span>
              </Button>

              {canUpdateWorkOrder && (
                <Button
                  variant="secondary"
                  onClick={() => setWorkOrderDrawerOpen(true)}
                  className="gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white h-9.5"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>{t.common.edit}</span>
                </Button>
              )}
            </div>
          </div>

          {/* Integrated Operational Metrics Strip (5 High-Density KPI Blocks) */}
          <div className="relative z-10 mt-5 pt-4.5 border-t border-white/10 grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-5">
            {/* Status & Priority */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">{t.common.status} / {t.common.priority}</p>
              <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                <InlineEnumCell
                  kind="status"
                  value={workOrder.status}
                  options={WORK_ORDER_STATUSES}
                  onChange={(v) => patchWorkOrder("status", v)}
                  disabled={!canUpdateWorkOrder || updateWorkOrder.isPending}
                />
                <InlineEnumCell
                  kind="priority"
                  value={workOrder.priority}
                  options={WORK_ORDER_PRIORITIES}
                  onChange={(v) => patchWorkOrder("priority", v)}
                  disabled={!canUpdateWorkOrder || updateWorkOrder.isPending}
                />
              </div>
            </div>

            {/* Assigned Crew */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
                {lang === "th" ? "ทีมช่างที่รับผิดชอบ" : "Assigned Crew"}
              </p>
              <div className="mt-2 flex items-center gap-1.5 font-semibold text-white text-[13px] truncate">
                <UserCheck className="h-4 w-4 text-[#40E0D0] shrink-0" />
                <span className="truncate">
                  {uniqueCrewNames.length === 0
                    ? (lang === "th" ? "ยังไม่ได้ระบุช่าง" : "Unassigned")
                    : uniqueCrewNames.length <= 2
                    ? uniqueCrewNames.join(", ")
                    : (lang === "th" ? `${uniqueCrewNames.length} คน` : `${uniqueCrewNames.length} Technicians`)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-white/50 truncate">
                {uniqueCrewNames.length === 0
                  ? (lang === "th" ? "มอบหมายผ่านปุ่มจ่ายงาน" : "Assign via Dispatch")
                  : (lang === "th" ? `ปฏิบัติงาน ${uniqueCrewNames.length} คน` : `${uniqueCrewNames.length} crew assigned`)}
              </p>
            </div>

            {/* Schedule */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">{t.common.schedule}</p>
              <div className="mt-2 flex items-center gap-1.5 font-mono text-[13px] font-semibold text-white">
                <Calendar className="h-4 w-4 text-[#40E0D0]" />
                <span>{workOrder.scheduleStart}</span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-white/50">
                {lang === "th" ? "ถึง" : "to"} {workOrder.scheduleEnd}
              </p>
            </div>

            {/* Working Hours (Estimated vs Dispatched) */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
                {lang === "th" ? "ชั่วโมงทำงาน / มอบหมาย" : "Working Hours"}
              </p>
              <div className="mt-2 flex items-baseline gap-1 font-mono text-[17px] font-bold text-white">
                <Clock className="h-4 w-4 text-[#40E0D0] self-center" />
                <span>{totalCrewHours}</span>
                <span className="text-[11.5px] font-normal text-white/60">/ {workOrder.estimatedHours ?? "—"} {t.common.hours}</span>
              </div>
              <p className="mt-1 text-[11px] text-white/50">
                {lang === "th" ? `ช่างประจำการ ${rosterCrew.length} คน` : `${rosterCrew.length} crew members`}
              </p>
            </div>

            {/* Budget / Cost */}
            <div className="col-span-2 sm:col-span-1 rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
                {lang === "th" ? "ต้นทุน & ค่าใช้จ่าย" : "Estimated Cost"}
              </p>
              <div className="mt-2 font-mono text-[17px] font-bold text-[#40E0D0]">
                {t.common.currency}{workOrder.estimatedCost ? Number(workOrder.estimatedCost).toLocaleString() : "—"}
              </div>
              <p className="mt-1 text-[11px] text-white/50 truncate">
                {workOrder.actualCost
                  ? `${lang === "th" ? "ใช้จริง:" : "Actual:"} ${t.common.currency}${Number(workOrder.actualCost).toLocaleString()}`
                  : (lang === "th" ? "รอช่างบันทึกจบงาน" : "Pending completion")}
              </p>
            </div>
          </div>
        </div>

        {/* Tab Navigation (Ordered by Operational Lifecycle: Scope -> Dispatches -> Parts -> QC) */}
        <div className="mb-6 flex border border-line bg-surface/90 backdrop-blur-xs rounded-(--radius-lg) p-1.5 shadow-2xs gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap">
          <button
            onClick={() => setActiveTab("scope")}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-(--radius-md) px-4 py-2 text-[13px] sm:text-[13.5px] font-semibold transition min-h-[40px] cursor-pointer",
              activeTab === "scope"
                ? "bg-[#0b1b33] text-white shadow-xs"
                : "text-ink-muted hover:text-ink hover:bg-chrome/60",
            )}
          >
            <Wrench className={cn("h-4 w-4", activeTab === "scope" ? "text-[#40E0D0]" : "text-ink-muted")} />
            <span>{lang === "th" ? "ขอบเขตงาน & ระบบเรือ" : "Scope & Vessel Systems"}</span>
          </button>

          <button
            onClick={() => setActiveTab("dispatches")}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-(--radius-md) px-4 py-2 text-[13px] sm:text-[13.5px] font-semibold transition min-h-[40px] cursor-pointer",
              activeTab === "dispatches"
                ? "bg-[#0b1b33] text-white shadow-xs"
                : "text-ink-muted hover:text-ink hover:bg-chrome/60",
            )}
          >
            <Clock className={cn("h-4 w-4", activeTab === "dispatches" ? "text-[#40E0D0]" : "text-ink-muted")} />
            <span>{lang === "th" ? "การกระจายงานให้ช่าง" : "Technician Dispatches"}</span>
            <span className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-mono font-bold",
              activeTab === "dispatches" ? "bg-[#40E0D0]/20 text-[#40E0D0]" : "bg-accent-tint text-accent"
            )}>
              {rosterCrew.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("parts")}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-(--radius-md) px-4 py-2 text-[13px] sm:text-[13.5px] font-semibold transition min-h-[40px] cursor-pointer",
              activeTab === "parts"
                ? "bg-[#0b1b33] text-white shadow-xs"
                : "text-ink-muted hover:text-ink hover:bg-chrome/60",
            )}
          >
            <Package className={cn("h-4 w-4", activeTab === "parts" ? "text-[#40E0D0]" : "text-ink-muted")} />
            <span>{lang === "th" ? "อะไหล่และอุปกรณ์" : "Job Parts & Materials"}</span>
            <span className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-mono font-bold",
              activeTab === "parts" ? "bg-[#40E0D0]/20 text-[#40E0D0]" : "bg-chrome text-ink-muted"
            )}>
              {relatedParts.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("qc")}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-(--radius-md) px-4 py-2 text-[13px] sm:text-[13.5px] font-semibold transition min-h-[40px] cursor-pointer",
              activeTab === "qc"
                ? "bg-[#0b1b33] text-white shadow-xs"
                : "text-ink-muted hover:text-ink hover:bg-chrome/60",
            )}
          >
            <ShieldCheck className={cn("h-4 w-4", activeTab === "qc" ? "text-[#40E0D0]" : "text-ink-muted")} />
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
                  {canCreateDispatch && (
                    <Button
                      onClick={openNewDispatch}
                      className="gap-2 bg-accent text-white hover:bg-accent/90"
                    >
                      <Plus className="h-4 w-4" />
                      {lang === "th" ? "กระจายงานให้ช่าง" : "Dispatch Technician"}
                    </Button>
                  )}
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
                  <div className="rounded bg-blue-500/10 p-2 text-center text-[11px] font-medium text-blue-700 border border-blue-200">
                    {lang === "th" ? "ช่วงเช้า: 08:00 - 12:00 น. (4 ชั่วโมง)" : "Morning: 08:00 - 12:00 (4 hours)"}
                  </div>
                  <div className="rounded bg-emerald-500/10 p-2 text-center text-[11px] font-medium text-emerald-700 border border-emerald-200">
                    {lang === "th" ? "ช่วงบ่าย: 13:00 - 17:00 น. (4 ชั่วโมง)" : "Afternoon: 13:00 - 17:00 (4 hours)"}
                  </div>
                </div>
              </div>
            </div>

            {/* Dispatches List */}
            {rosterCrew.length === 0 ? (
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
                {canCreateDispatch && (
                  <Button onClick={openNewDispatch} className="mt-4 gap-2">
                    <Plus className="h-4 w-4" />
                    {lang === "th" ? "กระจายงานช่างคนแรก" : "Dispatch First Technician"}
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Dashboard 3: On-Duty Team Roster Summary Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-(--radius-md) border border-line bg-surface px-4 py-2.5 shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0b1b33] text-[#40E0D0]">
                      <UserCheck className="h-4 w-4" />
                    </div>
                    <span className="font-semibold text-[13.5px] text-ink">
                      {lang === "th" ? "ช่างประจำการในใบสั่งงานนี้ (On-Duty Crew Roster)" : "Active Crew On-Duty"}
                    </span>
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0b1b33] text-[#40E0D0]">
                      {uniqueCrewNames.length} {lang === "th" ? "คน" : "techs"}
                      {rosterCrew.length > uniqueCrewNames.length
                        ? ` · ${rosterCrew.length} ${lang === "th" ? "กะ" : "shifts"}`
                        : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[12px] font-mono text-ink-muted">
                    <span>
                      {lang === "th" ? "ชั่วโมงรวม:" : "Total Hours:"}{" "}
                      <strong className="text-ink">{totalCrewHours} {t.common.hours}</strong>
                    </span>
                    <span>•</span>
                    <span className="text-emerald-600 font-semibold">
                      {lang === "th" ? "กะปกติ 08:00-17:00 น." : "Normal Shift 08:00-17:00"}
                    </span>
                  </div>
                </div>

                {/* Dashboard 3 Dispatch Cards Grid */}
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {rosterCrew.map((slot) => {
                    const disp = slot.dispatch;
                    const reportSession = slot.report?.workSessionId
                      ? workSessions.find((s) => s.id.toLowerCase() === slot.report?.workSessionId?.toLowerCase())
                      : undefined;
                    const effectiveStatus = disp?.status || reportSession?.jobStatusAtCheckout || "scheduled";
                    const isCompleted = effectiveStatus === "completed";
                    const isInProgress = effectiveStatus === "in_progress";
                    const isReportLocked =
                      slot.report?.status === "approved" || slot.report?.status === "invoiced";
                    const jobCode = slot.jobCode;
                    const roleLabel = slot.roleTitle;

                    return (
                      <div
                        key={slot.key}
                        className={cn(
                          "flex flex-col justify-between rounded-(--radius-lg) border p-4 shadow-2xs transition-all",
                          isCompleted
                            ? "border-emerald-500/40 bg-emerald-500/[0.03] shadow-xs"
                            : isInProgress
                              ? "border-accent/40 bg-accent-tint/15 shadow-sm"
                              : "border-line bg-surface hover:border-accent/40 hover:shadow-xs",
                        )}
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
                              {isCompleted ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10.5px] font-bold text-emerald-700">
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>{lang === "th" ? "เสร็จสิ้น" : "Completed"}</span>
                                </span>
                              ) : isInProgress ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700">
                                  <Clock className="h-3 w-3" />
                                  <span>{lang === "th" ? "ยังทำต่อ (In Progress)" : "In Progress"}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">
                                  <Clock className="h-3 w-3" />
                                  <span>{lang === "th" ? "รอดำเนินงาน" : "Scheduled"}</span>
                                </span>
                              )}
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

                          {/* Top: Tech Name, Role & Status (With Navy/Turquoise Avatar) */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={cn(
                                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-[13px] border shadow-xs",
                                isCompleted
                                  ? "bg-emerald-600 text-white border-emerald-400/40"
                                  : "bg-[#0b1b33] text-[#40E0D0] border-[#40E0D0]/30"
                              )}>
                                {(slot.technicianName || "?").charAt(0).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <h4 className="font-bold text-[14px] text-ink truncate flex items-center gap-1.5">
                                  <span>{slot.technicianName}</span>
                                  {isCompleted && (
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                  )}
                                </h4>
                                <div className="flex items-center gap-1.5 text-[11.5px] text-ink-muted truncate">
                                  <span className="font-medium text-accent">#{slot.employeeCode} · {roleLabel}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              {disp ? (
                                isReportLocked ? (
                                  <span
                                    className={cn(
                                      "rounded px-2 py-0.5 text-[11px] font-semibold border",
                                      DISPATCH_STATUS_LABELS[disp.status as DispatchStatus]?.color || "bg-chrome text-ink",
                                    )}
                                    title={
                                      lang === "th"
                                        ? "รายงานถูกอนุมัติแล้ว — หากต้องการแก้ไขให้กดส่งกลับแก้ไข (Request Revision) ที่รายงาน"
                                        : "Report is approved — use Request Revision on the report to unlock editing"
                                    }
                                  >
                                    {lang === "th"
                                      ? disp.status === "scheduled"
                                        ? "ตามกำหนดการ"
                                        : disp.status === "in_progress"
                                          ? "กำลังทำ"
                                          : disp.status === "completed"
                                            ? "เสร็จสิ้น"
                                            : "ยกเลิก"
                                      : disp.status === "scheduled"
                                        ? "Scheduled"
                                        : disp.status === "in_progress"
                                          ? "In Progress"
                                          : disp.status === "completed"
                                            ? "Completed"
                                            : "Cancelled"}
                                  </span>
                                ) : (
                                  <select
                                    value={disp.status}
                                    disabled={!canUpdateDispatch || updateDispatch.isPending}
                                    onChange={(e) => handleUpdateDispatchStatus(disp.id, e.target.value as DispatchStatus)}
                                    className={cn(
                                      "rounded px-2 py-0.5 text-[11px] font-semibold border cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed",
                                      DISPATCH_STATUS_LABELS[disp.status as DispatchStatus]?.color || "bg-chrome text-ink",
                                    )}
                                  >
                                    <option value="scheduled">{lang === "th" ? "ตามกำหนดการ" : "Scheduled"}</option>
                                    <option value="in_progress">{lang === "th" ? "กำลังทำ" : "In Progress"}</option>
                                    <option value="completed">{lang === "th" ? "เสร็จสิ้น" : "Completed"}</option>
                                    <option value="cancelled">{lang === "th" ? "ยกเลิก" : "Cancelled"}</option>
                                  </select>
                                )
                              ) : (
                                <span className={cn(
                                  "rounded px-2 py-0.5 text-[11px] font-semibold border",
                                  isCompleted
                                    ? "bg-emerald-500/10 text-emerald-700 border-emerald-300/40"
                                    : "bg-amber-500/10 text-amber-700 border-amber-300/40"
                                )}>
                                  {isCompleted ? (lang === "th" ? "ส่งงานแล้ว" : "Submitted") : (lang === "th" ? "ช่างตามใบงาน" : "Assigned")}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Middle: Working Date & Time Badge (08:00 - 17:00) */}
                          <div className="mt-3 flex items-center gap-2 flex-wrap">
                            {slot.date && (
                              <div className="inline-flex items-center gap-1.5 rounded-(--radius-sm) border border-accent/30 bg-accent-tint/40 px-2.5 py-1 text-[12px] font-mono font-semibold text-accent">
                                <Calendar className="h-3.5 w-3.5 shrink-0" />
                                <span>{formatDateOnly(slot.date)}</span>
                              </div>
                            )}
                            <div className="inline-flex items-center gap-1.5 rounded-(--radius-sm) border border-line bg-chrome px-2.5 py-1 text-[12px] font-mono font-semibold text-ink">
                              <Clock className="h-3.5 w-3.5 text-accent" />
                              <span>{slot.startTime} - {slot.endTime}{lang === "th" ? " น." : ""}</span>
                              <span className="text-[11px] font-normal text-ink-muted">({slot.hours} {t.common.hours})</span>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded bg-surface border border-line/70 px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                              <MapPin className="h-3 w-3 text-accent" /> {slot.location}
                            </span>
                          </div>

                          {/* If technician already submitted report, show summary findings */}
                          {slot.report && (() => {
                            const parsedPreview = parseTechnicianReportDescription(slot.report.workDescription);
                            const previewSummary = parsedPreview.summary || slot.report.findings || slot.report.workDescription || "ส่งมอบงานเรียบร้อย";
                            const previewLate = parsedPreview.lateMinutes ?? slot.report.lateMinutes ?? null;
                            const submittedAtText = formatSubmittedAt(slot.report.createdAt) || slot.report.date;
                            const reportStatus = slot.report.status;
                            const isDraftReport = reportStatus === "draft";
                            const isApprovedReport = reportStatus === "approved" || reportStatus === "invoiced";
                            const reportStatusBadge = isDraftReport
                              ? {
                                  label: lang === "th" ? "รอแก้ไข (Draft)" : "Revision Required",
                                  cls: "border-amber-300 bg-amber-100 text-amber-800",
                                }
                              : isApprovedReport
                                ? {
                                    label: lang === "th" ? "อนุมัติแล้ว" : "Approved",
                                    cls: "border-emerald-300 bg-emerald-100 text-emerald-800",
                                  }
                                : {
                                    label: lang === "th" ? "รอตรวจ" : "Pending Review",
                                    cls: "border-sky-300 bg-sky-100 text-sky-800",
                                  };
                            return (
                              <div
                                className={cn(
                                  "mt-3 rounded border p-2.5 text-[12px] space-y-1",
                                  isDraftReport
                                    ? "border-amber-400/60 bg-amber-50/70 dark:bg-amber-500/10"
                                    : "border-emerald-500/25 bg-emerald-500/5",
                                )}
                              >
                                <div
                                  className={cn(
                                    "flex items-center justify-between gap-2 font-semibold text-[11px]",
                                    isDraftReport
                                      ? "text-amber-900 dark:text-amber-200"
                                      : "text-emerald-900 dark:text-emerald-200",
                                  )}
                                >
                                  <span className="flex items-center gap-1 min-w-0">
                                    <FileText
                                      className={cn(
                                        "h-3.5 w-3.5 shrink-0",
                                        isDraftReport ? "text-amber-600" : "text-emerald-600",
                                      )}
                                    />
                                    <span className="truncate">{lang === "th" ? "บันทึกผลการปฏิบัติงานจริง (แอปมือถือ):" : "Field Report Findings:"}</span>
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className={cn("rounded border px-1.5 py-0.2 text-[10px] font-bold", reportStatusBadge.cls)}>
                                      {reportStatusBadge.label}
                                    </span>
                                    {previewLate !== null && (
                                      <span className="rounded bg-red-500/15 border border-red-500/30 px-1.5 py-0.2 text-[10px] font-bold text-red-700 dark:text-red-300">
                                        {lang === "th" ? `ช้า +${previewLate} นาที` : `+${previewLate}m late`}
                                      </span>
                                    )}
                                    {slot.report.reportNumber && (
                                      <span
                                        className={cn(
                                          "font-mono text-[10px]",
                                          isDraftReport ? "text-amber-700" : "text-emerald-700",
                                        )}
                                      >
                                        #{slot.report.reportNumber}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <p className="text-ink line-clamp-2 italic pt-0.5">
                                  "{previewSummary}"
                                </p>
                                {submittedAtText && (
                                  <div
                                    className={cn(
                                      "text-[10.5px] font-mono pt-0.5",
                                      isDraftReport ? "text-amber-700/80" : "text-emerald-700/80",
                                    )}
                                  >
                                    {lang === "th" ? `ส่งรายงานเมื่อ: ${submittedAtText}` : `Submitted: ${submittedAtText}`}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {disp?.taskDescription && (
                            <div className="mt-3 rounded-(--radius-sm) border border-line/80 bg-surface-subtle/60 px-2.5 py-2 text-[12px]">
                              <div className="text-[10.5px] font-bold uppercase tracking-wider text-accent mb-0.5">
                                {lang === "th" ? "คำสั่งงาน / สิ่งที่ต้องทำ:" : "Task Instructions:"}
                              </div>
                              <p className="text-ink line-clamp-2 leading-relaxed">
                                {disp.taskDescription}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Bottom action buttons */}
                        <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-2.5">
                          {isReportLocked ? (
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {slot.report?.status === "invoiced"
                                    ? lang === "th"
                                      ? "ออกบิลแล้ว (ล็อกถาวร)"
                                      : "Invoiced (locked)"
                                    : lang === "th"
                                      ? "อนุมัติรายงานแล้ว (ล็อกการแก้ไข)"
                                      : "Report approved (locked)"}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveTab("qc")}
                                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-muted hover:text-accent cursor-pointer px-1.5 py-1"
                                title={lang === "th" ? "ไปที่รายงานเพื่อดูหรือส่งกลับแก้ไข" : "Go to report"}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>{lang === "th" ? "ดูรายงาน" : "Report"}</span>
                              </button>
                            </div>
                          ) : disp ? (
                            <>
                              {canUpdateDispatch ? (
                                <button
                                  type="button"
                                  onClick={() => openEditDispatch(disp)}
                                  className="inline-flex items-center gap-1.5 rounded-(--radius-sm) bg-accent-tint/60 px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white transition cursor-pointer"
                                  title={lang === "th" ? "คลิกเพื่อปรับแก้งานและเวลาช่าง" : "Edit assigned task and time"}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>{lang === "th" ? "ปรับแก้งาน & เวลา" : "Edit Task & Time"}</span>
                                </button>
                              ) : (
                                <span />
                              )}

                              {canDeleteDispatch && (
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
                              )}
                            </>
                          ) : (
                            <div className="flex w-full items-center justify-between gap-2">
                              {canCreateDispatch ? (
                                <button
                                  type="button"
                                  onClick={() => openNewDispatchForTech(slot.technicianId)}
                                  className="inline-flex items-center gap-1.5 rounded-(--radius-sm) bg-accent-tint/60 px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white transition cursor-pointer"
                                  title={lang === "th" ? "คลิกเพื่อกำหนดวันที่และเวลาทำงาน" : "Set date and working hours"}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>{lang === "th" ? "ปรับแก้งาน & เวลา" : "Edit Task & Time"}</span>
                                </button>
                              ) : (
                                <span />
                              )}

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("qc")}
                                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-muted hover:text-accent cursor-pointer px-1.5 py-1"
                                  title={lang === "th" ? "ดูรายละเอียดการลงนามและรายงานช่าง" : "View Field Sign-off & Report"}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>{lang === "th" ? "ดูรายงาน" : "Report"}</span>
                                </button>
                                {slot.technicianId &&
                                  !isCompleted &&
                                  (slot.dispatch ? canDeleteDispatch : canUpdateWorkOrder) && (
                                  <ConfirmPopover
                                    trigger={
                                      <button
                                        type="button"
                                        className="rounded p-1 text-ink-faint hover:bg-danger-tint hover:text-danger cursor-pointer"
                                        title={lang === "th" ? "นำช่างออกจากใบงาน" : "Remove technician"}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    }
                                    title={lang === "th" ? "นำช่างออกจากใบงานนี้?" : "Remove technician from work order?"}
                                    description={lang === "th" ? `ต้องการนำ ${slot.technicianName} ออกจากใบสั่งงานนี้ใช่หรือไม่` : `Remove ${slot.technicianName} from this work order?`}
                                    onConfirm={() => handleRemoveAssignedTech(slot.technicianId)}
                                  />
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SCOPE & VESSEL SYSTEM */}
        {activeTab === "scope" && (
          <div className="space-y-5">
            <div className="rounded-xl border border-line/90 bg-surface/95 p-6 shadow-[0_2px_12px_rgba(11,27,51,0.045)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line pb-4">
                <div>
                  <h3 className="font-display text-[17px] font-bold text-ink">
                    {lang === "th" ? "ขอบเขตงานและรายละเอียด" : "Work Scope & Details"}
                  </h3>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {lang === "th"
                      ? "รายละเอียดงานซ่อม หมายเหตุ และข้อมูลส่งต่อทีมช่างและ QC"
                      : "Technical scope, remarks, and instructions for technicians & QC"}
                  </p>
                </div>

                {canUpdateWorkOrder && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setWorkOrderDrawerOpen(true)}
                    className="gap-1.5 border border-line bg-chrome hover:bg-chrome/80 shrink-0"
                  >
                    <Pencil className="h-3.5 w-3.5 text-teal-700" />
                    <span>{lang === "th" ? "แก้ไขขอบเขตงาน" : "Edit Scope"}</span>
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border border-line/70 bg-canvas px-4 py-3">
                <div>
                  <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "ประเภทงาน" : "Work Type"}
                  </span>
                  <span className="mt-0.5 block text-[13.5px] font-semibold text-ink">
                    {workTypeName ?? (lang === "th" ? "งานซ่อมทั่วไป" : "Standard Work Type")}
                  </span>
                </div>

                <div>
                  <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "การคิดค่าบริการ" : "Billing"}
                  </span>
                  <span className="mt-0.5 inline-block rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                    {workOrder.billable
                      ? lang === "th"
                        ? "คิดค่าบริการ (Billable)"
                        : "Billable"
                      : lang === "th"
                        ? "ไม่คิดค่าบริการ"
                        : "Non-billable"}
                  </span>
                </div>

                {jobSystemLabel && (
                  <div>
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                      {lang === "th" ? "ระบบของเรือ" : "Ship System"}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] font-semibold text-ink">{jobSystemLabel}</span>
                  </div>
                )}

                {workNatureLabel && (
                  <div>
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                      {lang === "th" ? "ลักษณะงาน" : "Work Nature"}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] font-semibold text-ink">{workNatureLabel}</span>
                  </div>
                )}
              </div>

              {/* Compact Work Progress Strip (hr.work_progress_updates) */}
              <div className="rounded-lg border border-line/70 bg-canvas/60 px-4 py-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
                      {lang === "th" ? "ความคืบหน้างาน" : "Work Progress"}
                    </span>
                    <span className="font-mono text-[14px] font-bold text-teal-700">
                      {latestProgressUpdate?.progressPercent !== null &&
                      latestProgressUpdate?.progressPercent !== undefined
                        ? `${latestProgressUpdate.progressPercent}%`
                        : "—"}
                    </span>
                    {latestProgressUpdate?.notes && (
                      <span className="truncate text-[12px] text-ink-muted max-w-[320px]">
                        · {latestProgressUpdate.notes}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {progressUpdates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setProgressHistoryOpen((v) => !v)}
                        className="cursor-pointer rounded-[6px] border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink-muted hover:text-ink transition"
                      >
                        {lang === "th"
                          ? `ประวัติ (${progressUpdates.length})`
                          : `History (${progressUpdates.length})`}
                      </button>
                    )}
                    {canCreateWorkOrder && currentUserId && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setProgressPercentInput(latestProgressUpdate?.progressPercent ?? 0);
                          setProgressNoteInput("");
                          setProgressFormOpen((v) => !v);
                        }}
                        className="h-7 px-2.5 text-[11.5px] border border-line"
                      >
                        {lang === "th" ? "อัปเดต %" : "Update %"}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-chrome">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all duration-300"
                    style={{
                      width: `${Math.max(
                        0,
                        Math.min(100, latestProgressUpdate?.progressPercent ?? 0),
                      )}%`,
                    }}
                  />
                </div>

                {progressFormOpen && canCreateWorkOrder && currentUserId && (
                  <div className="mt-2 rounded-md border border-line bg-surface p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {[0, 25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setProgressPercentInput(pct)}
                            className={cn(
                              "cursor-pointer rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition",
                              progressPercentInput === pct
                                ? "bg-teal-600 text-white"
                                : "bg-chrome text-ink-muted hover:text-ink",
                            )}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={progressPercentInput}
                          onChange={(e) => setProgressPercentInput(Number(e.target.value))}
                          className="w-28 accent-teal-600 cursor-pointer"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={progressPercentInput}
                          onChange={(e) => {
                            const n = Number(e.target.value);
                            setProgressPercentInput(
                              Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0,
                            );
                          }}
                          className="w-16 rounded border border-line bg-canvas px-2 py-1 text-right font-mono text-[12px] text-ink"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <Input
                        value={progressNoteInput}
                        onChange={(e) => setProgressNoteInput(e.target.value)}
                        placeholder={
                          lang === "th"
                            ? "หมายเหตุความคืบหน้า (ไม่บังคับ)..."
                            : "Progress note (optional)..."
                        }
                        className="h-8 text-[12.5px]"
                      />
                      <div className="flex items-center justify-end gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={createWorkProgress.isPending}
                          onClick={() => setProgressFormOpen(false)}
                          className="h-8 text-[12px]"
                        >
                          {t.common.cancel}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          disabled={createWorkProgress.isPending}
                          onClick={async () => {
                            try {
                              await createWorkProgress.mutateAsync({
                                teamMemberId: currentUserId,
                                progressPercent: progressPercentInput,
                                notes: progressNoteInput,
                                createdBy: currentUserId,
                              });
                              toast.success(
                                lang === "th"
                                  ? `บันทึกความคืบหน้า ${progressPercentInput}% เรียบร้อย`
                                  : `Saved ${progressPercentInput}% progress`,
                              );
                              setProgressFormOpen(false);
                              setProgressNoteInput("");
                            } catch (err) {
                              toast.error(
                                err instanceof ApiError
                                  ? err.message
                                  : lang === "th"
                                    ? "บันทึกความคืบหน้าไม่สำเร็จ"
                                    : "Failed to save progress",
                              );
                            }
                          }}
                          className="h-8 text-[12px]"
                        >
                          {createWorkProgress.isPending
                            ? lang === "th"
                              ? "กำลังบันทึก..."
                              : "Saving..."
                            : t.common.save}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {progressHistoryOpen && progressUpdates.length > 0 && (
                  <div className="mt-1 max-h-44 overflow-y-auto divide-y divide-line/60 rounded-md border border-line bg-surface px-3">
                    {progressUpdates.map((item) => {
                      const author =
                        teamMemberNameById.get(item.teamMemberId.toLowerCase()) ||
                        teamMemberNameById.get(item.createdBy.toLowerCase()) ||
                        "—";
                      const dateLabel = item.occurredAt
                        ? item.occurredAt.slice(0, 16).replace("T", " ")
                        : "—";
                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                              {item.progressPercent !== null ? `${item.progressPercent}%` : "—"}
                            </span>
                            <span className="font-medium text-ink">{author}</span>
                            {item.notes && (
                              <span className="truncate text-ink-muted max-w-[360px]">
                                — {item.notes}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-ink-faint">{dateLabel}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "คำอธิบายงาน" : "Description"}
                  </label>
                  <p className="mt-1.5 text-[13px] text-ink-muted whitespace-pre-wrap leading-relaxed">
                    {workOrder.description || (lang === "th" ? "ไม่มีคำอธิบายเพิ่มเติม" : "No description provided.")}
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    {t.common.notes}
                  </label>
                  <p className="mt-1.5 text-[13px] text-ink-muted whitespace-pre-wrap leading-relaxed">
                    {workOrder.notes || (lang === "th" ? "ไม่มีหมายเหตุ" : "No notes.")}
                  </p>
                </div>
              </div>
            </div>

            {/* Live Work Sessions (hr.work_sessions — Check-in / Check-out from Mobile App) */}
            <div className="rounded-xl border border-line/90 bg-surface/95 p-6 shadow-[0_2px_12px_rgba(11,27,51,0.045)]">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-display text-[16px] font-semibold text-ink">
                    {lang === "th" ? "ประวัติการลงเวลาทำงานจริง (Work Sessions)" : "Work Sessions (Check-In / Check-Out)"}
                  </h3>
                  <p className="text-[12px] text-ink-muted">
                    {lang === "th"
                      ? "ดึงตรงจากตาราง hr.work_sessions — แสดงรอบการเข้า-ออกงานจริงของช่างจากแอป"
                      : "Live records from hr.work_sessions — technician check-in and check-out history"}
                  </p>
                </div>
                <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                  {workSessions.length} {lang === "th" ? "รอบ" : "sessions"}
                </span>
              </div>

              {workSessions.length === 0 ? (
                <div className="rounded-(--radius-md) border border-dashed border-line bg-chrome/30 py-8 text-center text-[13px] text-ink-muted">
                  {lang === "th" ? "ยังไม่มีประวัติการเช็กอินทำงานในใบสั่งงานนี้" : "No check-in sessions recorded for this work order yet."}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-line">
                  <table className="w-full text-left text-[13px] min-w-[680px]">
                    <thead className="border-b border-line bg-chrome/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <tr>
                        <th className="px-3 py-2.5">Session</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "ช่าง" : "Technician"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เวลาเข้า (Check In)" : "Check In"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เวลาออก (Check Out)" : "Check Out"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "ระยะเวลา" : "Duration"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "สถานะ" : "Session Status"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "รายงาน" : "Report"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {workSessions.map((ws, idx) => {
                        const techId = ws.teamMemberId || "";
                        const techName =
                          (techId ? teamMembers.find((m) => m.id === techId)?.name : undefined) ||
                          (techId
                            ? `TECH-${techId.slice(0, 4).toUpperCase()}`
                            : lang === "th"
                              ? "ช่างเทคนิค"
                              : "Technician");
                        const startMs = new Date(ws.checkInAt).getTime();
                        const endMs = ws.checkOutAt ? new Date(ws.checkOutAt).getTime() : NaN;
                        const durationHrs =
                          Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
                            ? Math.round(((endMs - startMs) / (1000 * 60 * 60)) * 10) / 10
                            : null;
                        const wsDate = ws.checkInAt ? ws.checkInAt.slice(0, 10) : "";
                        const linkedReport = techReports.find(
                          (r) =>
                            r.workSessionId === ws.id ||
                            (!r.workSessionId && r.technicianId === ws.teamMemberId && (!wsDate || r.date === wsDate)),
                        );
                        return (
                          <tr key={ws.id} className="hover:bg-chrome/40">
                            <td className="px-3 py-2.5 font-mono font-semibold text-ink">Session {idx + 1}</td>
                            <td className="px-3 py-2.5 font-medium text-ink">{techName}</td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-ink-muted">
                              {formatSubmittedAt(ws.checkInAt)}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-ink-muted">
                              {ws.checkOutAt ? formatSubmittedAt(ws.checkOutAt) : "—"}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-ink">
                              {durationHrs !== null ? `${durationHrs}h` : "—"}
                            </td>
                            <td className="px-3 py-2.5">
                              <span
                                className={cn(
                                  "inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold border",
                                  ws.status === "completed"
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                    : ws.status === "active" || ws.status === "in_progress"
                                      ? "bg-blue-50 text-blue-800 border-blue-200"
                                      : "bg-slate-50 text-slate-700 border-slate-200",
                                )}
                              >
                                {ws.status}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              {linkedReport ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("qc")}
                                  className="cursor-pointer text-[12px] font-semibold text-teal-700 hover:underline"
                                >
                                  {lang === "th" ? "ดูรายงาน →" : "Created →"}
                                </button>
                              ) : (
                                <span className="text-[12px] text-ink-faint">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: JOB PARTS & MATERIALS (Warehouse Integration Ready) */}
        {activeTab === "parts" && (
          isJobPartsUnavailable ? (
            <div className="rounded-(--radius-lg) border border-line bg-surface p-8 text-center shadow-xs">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/10 text-amber-700">
                <Package className="h-5 w-5" />
              </div>
              <h3 className="mt-3 font-display text-[17px] font-bold text-ink">
                {lang === "th"
                  ? "ระบบเบิกอะไหล่ประจำใบสั่งงานอยู่ระหว่างปรับปรุง"
                  : "Work Order Parts Requisition Temporarily Unavailable"}
              </h3>
              <p className="mt-1.5 mx-auto max-w-lg text-[13px] text-ink-muted leading-relaxed">
                {lang === "th"
                  ? "Backend กำลังปรับระบบคลังสินค้าใหม่และปิดโมดูล /job-parts ชั่วคราว เมื่อ Backend เปิดใช้งานแล้วหน้านี้จะกลับมาทำงานอัตโนมัติ"
                  : "The Backend is upgrading to the new inventory system and has temporarily disabled /job-parts. This tab will resume automatically once enabled."}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* External Warehouse Integration Readiness Banner */}
            <div className="rounded-(--radius-lg) border border-accent/30 bg-linear-to-r from-accent-tint/40 via-surface to-surface p-5 shadow-xs">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-300/40">
                      <Globe className="h-3 w-3" />
                      {lang === "th" ? "operations.job_parts (v49)" : "operations.job_parts (v49)"}
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      REQ-NO: <strong className="text-ink">REQ-{workOrder.number}</strong>
                    </span>
                  </div>

                  <h3 className="mt-2 font-display text-[18px] font-bold text-ink">
                    {lang === "th" ? "รายการขอเบิกอะไหล่ประจำใบสั่งงาน" : "Work Order Parts & Materials Requisition"}
                  </h3>
                  <p className="mt-1 text-[13px] text-ink-muted max-w-2xl">
                    {lang === "th"
                      ? "ผูกข้อมูลตามโครงสร้าง operations.job_parts (work_order_id, source: planned/additional, status: requested → issued → used → returned) แยกเฉพาะใบสั่งงานนี้"
                      : "Aligned with operations.job_parts (work_order_id, source: planned/additional, status: requested → issued → used → returned)."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const opened = openPartsRequisitionPrint({
                        lang,
                        vesselName: vessel?.name ?? "",
                        projectName: project?.name ?? "",
                        workOrderNumber: workOrder.number,
                        workOrderTitle: workOrder.title,
                        parts: partsViewScope === "wo" ? relatedParts : (jobParts as JobPart[]),
                      });
                      if (!opened) {
                        toast.error(lang === "th" ? "เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาต Pop-up" : "Pop-up blocked by browser");
                      }
                    }}
                    className="gap-1.5 border border-line"
                  >
                    <Printer className="h-4 w-4" />
                    <span>{lang === "th" ? "พิมพ์ใบขอเบิก" : "Print Slip"}</span>
                  </Button>

                  {canCreateParts && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setJobPartDrawerOpen(true)}
                      className="gap-1.5 bg-accent text-white hover:bg-accent/90"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{lang === "th" ? "ขอเบิกอะไหล่" : "Request Part"}</span>
                    </Button>
                  )}
                </div>
              </div>

              {/* 4-Stage Requisition Workflow (operations.job_part_status) */}
              <div className="mt-5 rounded-(--radius-md) border border-line bg-surface p-4">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  {lang === "th" ? "สถานะการเบิกจ่ายตามฐานข้อมูล (job_part_status)" : "Requisition Lifecycle (job_part_status)"}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/20 text-blue-700 font-bold text-[11px]">1</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "1. ขอเบิก (Requested)" : "1. Requested"}</div>
                      <div className="text-[10px] text-blue-700 font-medium">{lang === "th" ? "ส่งคำขอจากใบสั่งงาน" : "Work order request"}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-amber-800 font-bold text-[11px]">2</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "2. คลังจ่ายของ (Issued)" : "2. Issued"}</div>
                      <div className="text-[10px] font-medium text-teal-800">
                        {lang === "th" ? "ตัดสต็อกคลังอัตโนมัติ (Live DB)" : "Auto-deducts warehouse stock"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-700 font-bold text-[11px]">3</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "3. ใช้งานจริง (Used)" : "3. Used"}</div>
                      <div className="text-[10px] text-ink-faint">{lang === "th" ? "บันทึกยอดใช้หน้างาน" : "Consumed on vessel"}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 rounded bg-chrome p-2.5 border border-line/60">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-700 font-bold text-[11px]">4</span>
                    <div>
                      <div className="text-[12px] font-semibold text-ink">{lang === "th" ? "4. คืนคลัง (Returned)" : "4. Returned"}</div>
                      <div className="text-[10px] text-ink-faint">{lang === "th" ? "คืนอะไหล่เหลือเข้าสต็อก" : "Returned to stock"}</div>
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
                    .reduce((sum, p) => sum + (p.totalCost > 0 ? p.totalCost : p.quantityRequested * p.unitCost), 0)
                    .toLocaleString()}
                </strong>
              </div>
            </div>

            {/* Pending Return Alert Banner */}
            {(() => {
              const pendingParts = relatedParts.filter(
                (p) => Math.max(0, p.quantityIssued - p.quantityUsed - p.quantityReturned) > 0,
              );
              if (pendingParts.length === 0) return null;
              return (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-900">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
                    <span>
                      {lang === "th"
                        ? `ยังมีอุปกรณ์ค้างคืนคลัง ${pendingParts.length} รายการ — กรุณาบันทึกยอดใช้จริงหรือกดคืนคลังก่อนปิดใบสั่งงาน`
                        : `${pendingParts.length} part(s) still pending usage or warehouse return before closing this work order.`}
                    </span>
                  </div>
                </div>
              );
            })()}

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
                    ? "กดปุ่ม 'ขอเบิกอะไหล่' เพื่อบันทึกรายการขอเบิก (อ้างอิงโครงสร้าง operations.job_parts)"
                    : "Click 'Request Part' to log materials using the operations.job_parts schema."}
                </p>
                {canCreateParts && (
                  <Button onClick={() => setJobPartDrawerOpen(true)} className="mt-4 gap-2">
                    <Plus className="h-4 w-4" />
                    {lang === "th" ? "ขอเบิกอะไหล่รายการแรก" : "Request First Part"}
                  </Button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-2xs">
                <table className="w-full text-left text-[13px] min-w-[860px]">
                  <thead className="border-b border-line bg-chrome text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-3">{lang === "th" ? "รายการอะไหล่ / รหัสพัสดุ" : "Part Name / Part No"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "จำนวน (ขอ / เบิก / ใช้ / คืน)" : "Qty (Req / Iss / Used / Ret)"}</th>
                      <th className="px-4 py-3 font-mono text-right">{lang === "th" ? "ต้นทุน/หน่วย" : "Unit Cost"}</th>
                      <th className="px-4 py-3 font-mono text-right">{lang === "th" ? "มูลค่ารวม" : "Total Cost"}</th>
                      <th className="px-4 py-3">{lang === "th" ? "สถานะการเบิก" : "Status"}</th>
                      <th className="px-4 py-3 text-right">{lang === "th" ? "จัดการ (เบิก / ใช้ / คืน)" : "Actions"}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {(partsViewScope === "wo" ? relatedParts : (jobParts as JobPart[])).map((p: JobPart) => {
                      const lineTotal = p.totalCost > 0 ? p.totalCost : p.quantityRequested * p.unitCost;
                      const remainingToIssue = Math.max(0, p.quantityRequested - p.quantityIssued);
                      const pendingReturn = Math.max(0, p.quantityIssued - p.quantityUsed - p.quantityReturned);
                      const defaultTechId =
                        workOrder.technicians[0]?.id ||
                        dispatches[0]?.technicianId ||
                        teamMembers.find((m) => m.isTechnician && m.isActive)?.id ||
                        "";
                      return (
                        <tr key={p.id} className="hover:bg-teal-50/35">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-ink text-[14px]">{p.partName}</p>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-ink-muted flex-wrap">
                              {p.partNo && <span className="font-mono text-ink-faint">#{p.partNo}</span>}
                              <span className="rounded bg-chrome px-1.5 py-0.2 border border-line/60">
                                {p.source === "planned"
                                  ? (lang === "th" ? "ตามแผน" : "Planned")
                                  : (lang === "th" ? "เบิกเพิ่ม" : "Additional")}
                              </span>
                              {p.workOrderNumber && (
                                <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.2 text-[10px] font-mono font-semibold text-teal-800">
                                  WO #{p.workOrderNumber}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-[12px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-ink-muted">{lang === "th" ? "ขอ" : "Req"}: <strong className="text-ink">{p.quantityRequested}</strong></span>
                              <span className="text-ink-faint">·</span>
                              <span className="text-ink-muted">{lang === "th" ? "เบิก" : "Iss"}: <strong className="text-sky-800">{p.quantityIssued}</strong></span>
                              <span className="text-ink-faint">·</span>
                              <span className="text-ink-muted">{lang === "th" ? "ใช้" : "Use"}: <strong className="text-emerald-800">{p.quantityUsed}</strong></span>
                              <span className="text-ink-faint">·</span>
                              <span className="text-ink-muted">{lang === "th" ? "คืน" : "Ret"}: <strong className="text-indigo-800">{p.quantityReturned}</strong></span>
                              <span className="text-[11px] text-ink-faint">{p.unit}</span>
                            </div>
                            {pendingReturn > 0 && (
                              <span className="mt-1 inline-block rounded bg-amber-50 border border-amber-300 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-900">
                                {lang === "th" ? `ค้างคืน ${pendingReturn} ${p.unit}` : `Pending return: ${pendingReturn} ${p.unit}`}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-right text-ink-muted">
                            {t.common.currency}{p.unitCost.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-mono font-bold text-right text-ink">
                            {t.common.currency}{lineTotal.toLocaleString()}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                "inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold border",
                                p.status === "used"
                                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                  : p.status === "returned"
                                  ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                                  : p.status === "issued"
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : p.status === "cancelled"
                                  ? "bg-rose-50 text-rose-800 border-rose-200"
                                  : "bg-sky-50 text-sky-800 border-sky-200",
                              )}
                            >
                              {p.status === "used"
                                ? (lang === "th" ? "ใช้งานแล้ว" : "Used")
                                : p.status === "returned"
                                ? (lang === "th" ? "คืนคลังแล้ว" : "Returned")
                                : p.status === "issued"
                                ? (lang === "th" ? "เบิกออกแล้ว" : "Issued")
                                : p.status === "planned"
                                ? (lang === "th" ? "วางแผน" : "Planned")
                                : p.status === "cancelled"
                                ? (lang === "th" ? "ยกเลิก" : "Cancelled")
                                : (lang === "th" ? "ขอเบิกแล้ว" : "Requested")}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {canManageParts && p.status === "planned" && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await requestJobPart.mutateAsync({ id: p.id, quantityRequested: p.quantityRequested });
                                      toast.success(lang === "th" ? "ส่งคำขอเบิกไปยังคลังแล้ว" : "Part request submitted");
                                    } catch (err) {
                                      toast.error(err instanceof Error ? err.message : "Failed");
                                    }
                                  }}
                                  disabled={requestJobPart.isPending}
                                  className="rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer"
                                >
                                  {lang === "th" ? "ส่งขอเบิก" : "Request"}
                                </button>
                              )}

                              {canManageParts && (p.status === "requested" || p.status === "issued") && remainingToIssue > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPartActionState({
                                      mode: "issue",
                                      part: p,
                                      quantity: String(remainingToIssue),
                                      teamMemberId: defaultTechId,
                                      warehouseId: p.warehouseId || warehouses[0]?.id || "",
                                      notes: "",
                                    })
                                  }
                                  className="rounded border border-teal-300 bg-teal-50 px-2 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
                                >
                                  {lang === "th" ? "เบิกออก" : "Issue"}
                                </button>
                              )}

                              {canManageParts && pendingReturn > 0 && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPartActionState({
                                        mode: "use",
                                        part: p,
                                        quantity: String(pendingReturn),
                                        teamMemberId: defaultTechId,
                                        warehouseId: p.warehouseId || "",
                                        notes: "",
                                      })
                                    }
                                    className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                                  >
                                    {lang === "th" ? "ใช้จริง" : "Use"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPartActionState({
                                        mode: "return",
                                        part: p,
                                        quantity: String(pendingReturn),
                                        teamMemberId: defaultTechId,
                                        warehouseId: p.warehouseId || warehouses[0]?.id || "",
                                        notes: "",
                                      })
                                    }
                                    className="rounded border border-indigo-300 bg-indigo-50 px-2 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                                  >
                                    {lang === "th" ? "คืนคลัง" : "Return"}
                                  </button>
                                </>
                              )}

                              {canCancelParts && (p.status === "planned" || p.status === "requested") && (
                                <button
                                  type="button"
                                  onClick={() => handleCancelJobPart(p)}
                                  disabled={deleteJobPart.isPending}
                                  className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 transition cursor-pointer disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>{lang === "th" ? "ยกเลิก" : "Cancel"}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            </div>
          )
        )}

        {/* TAB 4: QC INSPECTIONS & REPORTS */}
        {activeTab === "qc" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-line pb-3">
              <div>
                <h3 className="font-display text-[20px] font-bold text-ink flex items-center gap-2">
                  <Award className="h-5 w-5 text-accent" />
                  <span>{lang === "th" ? "รายงานการปฏิบัติงานช่าง (Field Reports)" : "Technician Field Reports"}</span>
                </h3>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {lang === "th"
                    ? "ตรวจสอบรายงาน รูปถ่ายหน้างาน ไฟล์ PDF และอนุมัติหรือส่งกลับแก้ไขได้ทันที"
                    : "Review technician findings, site photos, PDF attachments, and approve or request revision"}
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    refetchTechReports();
                    toast.success(lang === "th" ? "ตรวจสอบข้อมูลรายงานจากแอปช่างล่าสุดแล้ว" : "Checked for latest technician reports");
                  }}
                  className="gap-1.5 text-[12px] h-8 border border-line"
                  disabled={isFetchingReports}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5 text-accent", isFetchingReports && "animate-spin")} />
                  <span>{lang === "th" ? "รีเฟรชตรวจสอบรายงาน" : "Check for Reports"}</span>
                </Button>
              </div>
            </div>

            {/* ============================================================== */}
            {/* HERO FEATURE CARDS: TIER 1 - INDIVIDUAL TECHNICIAN REPORTS     */}
            {/* ============================================================== */}
            {techAssignmentSlots.length > 1 && (
              <div className="flex items-center justify-between px-1">
                <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <Wrench className="h-4 w-4 text-accent" />
                  <span>
                    {lang === "th"
                      ? `รายงานการปฏิบัติงานช่างรายบุคคล (${techAssignmentSlots.length} ท่าน) - ส่งจากแอปมือถือ`
                      : `Individual Technician Field Reports (${techAssignmentSlots.length} crew members)`}
                  </span>
                </span>
                <span className="text-[11px] text-ink-muted">
                  {lang === "th" ? "ช่างแต่ละคนมีรายงานผลและไฟล์ PDF ประจำตัว" : "Each technician submits their own report & PDF"}
                </span>
              </div>
            )}

            {/* Filter & Expand Toolbar */}
            {(() => {
              const submittedSlots = techAssignmentSlots.filter((s) => Boolean(s.report));
              const pendingSlots = techAssignmentSlots.filter((s) => !s.report);
              const visibleSlots =
                reportFilter === "submitted"
                  ? submittedSlots
                  : reportFilter === "pending"
                    ? pendingSlots
                    : techAssignmentSlots;

              const toggleAllReports = (expand: boolean) => {
                const next: Record<string, boolean> = {};
                for (const s of submittedSlots) {
                  next[s.key] = expand;
                }
                setExpandedReportKeys(next);
              };

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "all", labelTh: `ทั้งหมด (${techAssignmentSlots.length})`, labelEn: `All (${techAssignmentSlots.length})` },
                          { id: "submitted", labelTh: `ส่งแล้ว (${submittedSlots.length})`, labelEn: `Submitted (${submittedSlots.length})` },
                          { id: "pending", labelTh: `รอส่ง (${pendingSlots.length})`, labelEn: `Pending (${pendingSlots.length})` },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setReportFilter(tab.id)}
                          className={cn(
                            "rounded-[6px] px-2.5 py-1 text-[12px] font-semibold transition-colors cursor-pointer",
                            reportFilter === tab.id
                              ? "bg-[#0B1F3A] text-white"
                              : "bg-chrome text-ink-muted hover:text-ink",
                          )}
                        >
                          {lang === "th" ? tab.labelTh : tab.labelEn}
                        </button>
                      ))}
                    </div>

                    {submittedSlots.length > 0 && (
                      <div className="flex items-center gap-2 text-[12px]">
                        <button
                          type="button"
                          onClick={() => toggleAllReports(true)}
                          className="font-medium text-accent hover:underline cursor-pointer"
                        >
                          {lang === "th" ? "กางทั้งหมด" : "Expand all"}
                        </button>
                        <span className="text-line-strong">|</span>
                        <button
                          type="button"
                          onClick={() => toggleAllReports(false)}
                          className="font-medium text-ink-muted hover:text-ink hover:underline cursor-pointer"
                        >
                          {lang === "th" ? "ย่อทั้งหมด" : "Collapse all"}
                        </button>
                      </div>
                    )}
                  </div>

                  {visibleSlots.length === 0 ? (
                    <div className="rounded-[10px] border border-dashed border-line bg-surface p-8 text-center text-[13px] text-ink-muted">
                      {lang === "th" ? "ไม่มีรายการในหมวดนี้" : "No reports in this filter."}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {visibleSlots.map((slot) => {
                        const report = slot.report;

                        // Compact 1-line row for Pending / Awaiting Report
                        if (!report) {
                          return (
                            <div
                              key={slot.key}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-line bg-surface px-4 py-3 shadow-[0_1px_2px_0_rgba(11,31,58,0.04)]"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chrome text-[12px] font-bold text-ink-muted">
                                  {(slot.technicianName || "?").slice(0, 1).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-[13.5px] text-ink">{slot.technicianName}</span>
                                    <span className="font-mono text-[11px] text-ink-faint">#{slot.employeeCode}</span>
                                    <span className="rounded bg-chrome px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-muted">
                                      {slot.jobCode}
                                    </span>
                                  </div>
                                  <div className="text-[11.5px] text-ink-faint font-mono mt-0.5">
                                    {slot.date ? `${formatDateOnly(slot.date)} · ` : ""}
                                    {slot.startTime} - {slot.endTime} ({slot.hours}h) · {slot.location}
                                  </div>
                                </div>
                              </div>

                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B45309] shrink-0">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                                {lang === "th" ? "รอช่างส่งรายงาน" : "Awaiting Report"}
                              </span>
                            </div>
                          );
                        }

                        const parsed = parseTechnicianReportDescription(report.workDescription);
                        const summaryText =
                          parsed.summary ||
                          report.findings ||
                          (lang === "th" ? "ไม่มีบันทึกข้อตรวจพบเพิ่มเติม" : "No additional findings recorded");
                        const issuesText = parsed.issues;
                        const recommendationsText = parsed.recommendations || report.recommendations;
                        const lateMinutes = parsed.lateMinutes ?? report.lateMinutes ?? null;
                        const workTypeLabel = (report.workType || "service").toUpperCase();
                        const photos = report.photoUrls || [];
                        const isExpanded = expandedReportKeys[slot.key] ?? submittedSlots[0]?.key === slot.key;
                        const reportSession = report.workSessionId
                          ? workSessions.find((session) => session.id.toLowerCase() === report.workSessionId?.toLowerCase())
                          : undefined;
                        const checkoutStatus = (
                          report.jobStatusAtCheckout ||
                          reportSession?.jobStatusAtCheckout ||
                          ""
                        ).trim();
                        const checkoutStatusLabel =
                          isWorkSessionsLoading && report.workSessionId
                            ? lang === "th" ? "กำลังโหลดสถานะกะ…" : "Loading session status…"
                            : checkoutStatus === "in_progress"
                              ? lang === "th" ? "ตอนจบกะ: ยังทำต่อ" : "At checkout: In progress"
                              : checkoutStatus === "completed"
                                ? lang === "th" ? "ตอนจบกะ: เสร็จแล้ว" : "At checkout: Completed"
                                : lang === "th" ? "สถานะตอนจบกะ: ไม่ระบุ" : "At checkout: Unspecified";

                        const statusBadge =
                          report.status === "approved" || report.status === "invoiced"
                            ? {
                                label: lang === "th" ? "อนุมัติแล้ว" : "Approved",
                                cls: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]",
                                dot: "bg-[#10B981]",
                              }
                            : report.status === "draft"
                              ? {
                                  label: lang === "th" ? "ส่งกลับแก้ไข" : "Revision Required",
                                  cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
                                  dot: "bg-[#F59E0B]",
                                }
                              : {
                                  label: lang === "th" ? "รอตรวจอนุมัติ" : "Pending Review",
                                  cls: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
                                  dot: "bg-[#3B82F6]",
                                };

                        return (
                          <div
                            key={slot.key}
                            className="overflow-hidden rounded-[10px] border border-line bg-surface shadow-[0_1px_2px_0_rgba(11,31,58,0.05)]"
                          >
                            {/* Accordion Header */}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedReportKeys((prev) => ({
                                  ...prev,
                                  [slot.key]: !isExpanded,
                                }))
                              }
                              className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-accent-tint/50 cursor-pointer"
                            >
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B1F3A] text-[13px] font-bold text-white mt-0.5">
                                  {(slot.technicianName || "?").slice(0, 1).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-semibold text-[14px] text-ink">{slot.technicianName}</span>
                                    <span className="rounded bg-accent-tint border border-[#CCFBF1] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
                                      {slot.jobCode}
                                    </span>
                                    {report.reportNumber && (
                                      <span className="font-mono text-[11px] text-ink-faint">#{report.reportNumber}</span>
                                    )}
                                    {lateMinutes !== null && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-semibold text-[#B91C1C]">
                                        <Clock className="h-3 w-3" />+{lateMinutes}m
                                      </span>
                                    )}
                                    {issuesText && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-semibold text-[#B45309]">
                                        <AlertTriangle className="h-3 w-3" />
                                        {lang === "th" ? "พบปัญหา" : "Issues"}
                                      </span>
                                    )}
                                    {photos.length > 0 && (
                                      <span className="rounded bg-chrome px-1.5 py-0.5 text-[10.5px] font-medium text-ink-muted">
                                        {photos.length} {lang === "th" ? "รูป" : "photos"}
                                      </span>
                                    )}
                                    {report.pdfUrl && (
                                      <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                                        PDF
                                      </span>
                                    )}
                                  </div>

                                  {!isExpanded && (
                                    <p className="mt-1 text-[12.5px] text-ink-muted line-clamp-2 leading-relaxed">
                                      {summaryText}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold",
                                    statusBadge.cls,
                                  )}
                                >
                                  <span className={cn("h-1.5 w-1.5 rounded-full", statusBadge.dot)} />
                                  {statusBadge.label}
                                </span>
                                <span className="inline-flex items-center rounded-full border border-line bg-chrome px-2.5 py-0.5 text-[11px] font-medium text-ink-muted">
                                  {checkoutStatusLabel}
                                </span>
                                <ChevronDown
                                  className={cn(
                                    "h-4 w-4 text-ink-faint transition-transform duration-150",
                                    isExpanded && "rotate-180 text-ink",
                                  )}
                                />
                              </div>
                            </button>

                            {/* Accordion Expanded Content */}
                            {isExpanded && (
                              <div className="border-t border-line bg-canvas/50 px-4 py-4 space-y-3.5">
                                {/* Compact Metadata Strip */}
                                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-[6px] border border-line bg-surface px-3.5 py-2 text-[12px] text-ink-muted">
                                  <span>
                                    <strong className="text-ink">{lang === "th" ? "วันที่:" : "Date:"}</strong>{" "}
                                    <span className="font-mono">{formatDateOnly(slot.date)}</span>
                                  </span>
                                  <span>
                                    <strong className="text-ink">{lang === "th" ? "เวลา:" : "Hours:"}</strong>{" "}
                                    <span className="font-mono">
                                      {slot.startTime}-{slot.endTime} ({slot.hours}h)
                                    </span>
                                  </span>
                                  <span>
                                    <strong className="text-ink">{lang === "th" ? "ตำแหน่ง:" : "Location:"}</strong>{" "}
                                    {slot.location}
                                  </span>
                                  <span>
                                    <strong className="text-ink">{lang === "th" ? "ประเภท:" : "Type:"}</strong>{" "}
                                    <span className="font-mono">{workTypeLabel}</span>
                                  </span>
                                  {report.createdAt && (
                                    <span className="font-mono text-[11px] text-ink-faint ml-auto">
                                      {lang === "th" ? "ส่งเมื่อ:" : "Submitted:"} {formatSubmittedAt(report.createdAt)}
                                    </span>
                                  )}
                                </div>

                                {slot.dispatch?.taskDescription && (
                                  <div className="rounded-[6px] border border-[#CCFBF1] bg-accent-tint/60 px-3.5 py-2.5">
                                    <div className="text-[11px] font-semibold uppercase tracking-wider text-accent mb-0.5">
                                      {lang === "th" ? "คำสั่งงานที่มอบหมาย" : "Assigned Task Instructions"}
                                    </div>
                                    <p className="text-[13px] text-ink whitespace-pre-wrap">{slot.dispatch.taskDescription}</p>
                                  </div>
                                )}

                                {/* Summary */}
                                <div className="rounded-[6px] border border-line bg-surface p-3.5 space-y-2.5">
                                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
                                    {lang === "th" ? "รายละเอียดผลการปฏิบัติงาน" : "Work Summary"}
                                  </div>
                                  <p className="text-[13.5px] leading-relaxed text-ink whitespace-pre-wrap max-h-72 overflow-y-auto pr-1">
                                    {summaryText}
                                  </p>
                                </div>

                                {/* Issues */}
                                {issuesText && (
                                  <div className="rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] p-3.5 space-y-1">
                                    <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#B45309]">
                                      <AlertTriangle className="h-4 w-4 shrink-0" />
                                      <span>{lang === "th" ? "ปัญหาที่พบ (Issues)" : "Issues Found"}</span>
                                    </div>
                                    <p className="text-[13px] leading-relaxed text-ink whitespace-pre-wrap">{issuesText}</p>
                                  </div>
                                )}

                                {/* Recommendations */}
                                {recommendationsText && (
                                  <div className="rounded-[6px] border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 space-y-1">
                                    <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#1D4ED8]">
                                      <Wrench className="h-4 w-4 shrink-0" />
                                      <span>{lang === "th" ? "งานค้างต่อ / ข้อเสนอแนะ" : "Pending Work / Recommendations"}</span>
                                    </div>
                                    <p className="text-[13px] leading-relaxed text-ink whitespace-pre-wrap">{recommendationsText}</p>
                                  </div>
                                )}

                                {/* Single Photo Thumbnail Grid (Duplicate fixed) */}
                                {photos.length > 0 && (
                                  <div className="rounded-[6px] border border-line bg-surface p-3.5 space-y-2">
                                    <div className="text-[11.5px] font-semibold uppercase tracking-wider text-ink-muted">
                                      {lang === "th" ? `รูปถ่ายหน้างาน (${photos.length} รูป)` : `Site Photos (${photos.length})`}
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                      {photos.map((url, photoIdx) => (
                                        <button
                                          key={`${url}-${photoIdx}`}
                                          type="button"
                                          onClick={() => setPreviewPhotoUrl(url)}
                                          className="group relative aspect-video overflow-hidden rounded-[6px] border border-line bg-chrome cursor-pointer focus:outline-none focus:ring-2 focus:ring-accent"
                                          title={lang === "th" ? "คลิกเพื่อขยายดูรูปเต็ม" : "Click to enlarge"}
                                        >
                                          <AuthenticatedImage
                                            src={url}
                                            alt={`Report photo ${photoIdx + 1}`}
                                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                                            loading="lazy"
                                          />
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* PDF Attachment */}
                                {report.pdfUrl && (
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[6px] border border-line bg-surface p-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-rose-600 text-white font-bold text-[11px] shrink-0">
                                        PDF
                                      </div>
                                      <div className="min-w-0">
                                        <div className="truncate font-semibold text-[13px] text-ink">
                                          {report.pdfFileName || `Technician_Report_${slot.jobCode}.pdf`}
                                        </div>
                                        <div className="text-[11px] text-ink-faint">{report.pdfFileSize || "PDF Attachment"}</div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const pdfUrl = report.pdfUrl;
                                          if (!pdfUrl) return;
                                          void openAuthenticatedFile(
                                            pdfUrl,
                                            report.pdfFileName || `Technician_Report_${slot.jobCode}.pdf`,
                                            false,
                                          ).catch((err) => {
                                            toast.error(err instanceof Error ? err.message : "Failed to open PDF");
                                          });
                                        }}
                                        className="cursor-pointer inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-line-strong bg-surface px-3 text-[12px] font-semibold text-ink hover:bg-canvas transition"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
                                        <span>{lang === "th" ? "เปิดดู" : "View"}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const pdfUrl = report.pdfUrl;
                                          if (!pdfUrl) return;
                                          void openAuthenticatedFile(
                                            pdfUrl,
                                            report.pdfFileName || `Technician_Report_${slot.jobCode}.pdf`,
                                            true,
                                          ).catch((err) => {
                                            toast.error(err instanceof Error ? err.message : "Failed to download PDF");
                                          });
                                        }}
                                        className="cursor-pointer inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-accent px-3 text-[12px] font-semibold text-white hover:bg-accent-hover transition"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                        <span>{lang === "th" ? "ดาวน์โหลด" : "Download"}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {/* Customer Signature */}
                                {report.customerSignature && (
                                  <div className="flex items-center gap-2.5 rounded-[6px] border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-[12px]">
                                    <Fingerprint className="h-4 w-4 text-[#047857] shrink-0" />
                                    <div>
                                      <span className="font-semibold text-[#047857]">
                                        {lang === "th" ? `ลงนามรับมอบงานโดย: ${report.customerName || "ตัวแทนเรือ"}` : `Signed off by: ${report.customerName || "Vessel Representative"}`}
                                      </span>
                                      <span className="ml-2 text-[#047857]/80">{report.customerSignature}</span>
                                    </div>
                                  </div>
                                )}

                                {/* Review Action Bar: Approve / Request Revision */}
                                <div className="flex flex-col gap-2.5 border-t border-line pt-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[12px] text-ink-muted">
                                      {report.status === "approved" || report.status === "invoiced"
                                        ? (lang === "th" ? "✓ รายงานนี้ผ่านการตรวจอนุมัติแล้ว" : "✓ This report has been approved")
                                        : report.status === "draft"
                                          ? (lang === "th" ? "ส่งกลับให้ช่างแก้ไขแล้ว รอช่างส่งใหม่" : "Returned to technician for revision")
                                          : (lang === "th" ? "ตรวจสอบรายงานและกดอนุมัติหรือส่งกลับแก้ไข" : "Review findings and approve or request revision")}
                                    </span>

                                    {canReviewReport && (
                                      <div className="flex items-center gap-2">
                                        {report.status !== "draft" && report.status !== "invoiced" && (
                                          <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={reviewReport.isPending}
                                            onClick={() => {
                                              setRevisionTarget({
                                                reportId: report.id,
                                                currentDescription: report.workDescription,
                                              });
                                              setRevisionNote("");
                                            }}
                                            className="gap-1.5 text-[#B45309] border-[#FDE68A] hover:bg-[#FFFBEB]"
                                          >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            <span>{lang === "th" ? "ส่งกลับแก้ไข" : "Request Revision"}</span>
                                          </Button>
                                        )}

                                        {report.status !== "approved" && report.status !== "invoiced" && (
                                          <Button
                                            size="sm"
                                            variant="primary"
                                            disabled={reviewReport.isPending}
                                            onClick={async () => {
                                              try {
                                                await reviewReport.mutateAsync({
                                                  id: report.id,
                                                  status: "approved",
                                                  currentDescription: report.workDescription,
                                                });
                                                if (
                                                  slot.dispatch &&
                                                  canUpdateDispatch &&
                                                  slot.dispatch.status !== "completed"
                                                ) {
                                                  await updateDispatch
                                                    .mutateAsync({
                                                      id: slot.dispatch.id,
                                                      status: "completed",
                                                    })
                                                    .catch(() => undefined);
                                                }
                                                toast.success(lang === "th" ? "อนุมัติรายงานช่างเรียบร้อย" : "Technician report approved");
                                              } catch (err) {
                                                toast.error(err instanceof Error ? err.message : "Failed to approve report");
                                              }
                                            }}
                                            className="gap-1.5"
                                          >
                                            <CheckCircle2 className="h-3.5 w-3.5" />
                                            <span>{lang === "th" ? "อนุมัติรายงาน" : "Approve Report"}</span>
                                          </Button>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  {revisionTarget?.reportId === report.id && (
                                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-[6px] border border-[#FDE68A] bg-[#FFFBEB] p-2.5">
                                      <Input
                                        value={revisionNote}
                                        onChange={(e) => setRevisionNote(e.target.value)}
                                        placeholder={
                                          lang === "th"
                                            ? "ระบุสิ่งที่ต้องการให้ช่างแก้ไขเพิ่มเติม..."
                                            : "Explain what needs to be revised..."
                                        }
                                        className="h-9 bg-surface text-[13px]"
                                      />
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => {
                                            setRevisionTarget(null);
                                            setRevisionNote("");
                                          }}
                                        >
                                          {t.common.cancel}
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="primary"
                                          disabled={reviewReport.isPending}
                                          onClick={async () => {
                                            try {
                                              await reviewReport.mutateAsync({
                                                id: revisionTarget.reportId,
                                                status: "draft",
                                                revisionNote,
                                                currentDescription: revisionTarget.currentDescription,
                                              });
                                              if (
                                                slot.dispatch &&
                                                canUpdateDispatch &&
                                                slot.dispatch.status !== "in_progress"
                                              ) {
                                                await updateDispatch
                                                  .mutateAsync({
                                                    id: slot.dispatch.id,
                                                    status: "in_progress",
                                                  })
                                                  .catch(() => undefined);
                                              }
                                              toast.success(lang === "th" ? "ส่งรายงานกลับให้ช่างแก้ไขแล้ว" : "Returned report for revision");
                                              setRevisionTarget(null);
                                              setRevisionNote("");
                                            } catch (err) {
                                              toast.error(err instanceof Error ? err.message : "Failed to return report");
                                            }
                                          }}
                                          className="bg-[#B45309] hover:bg-[#92400E]"
                                        >
                                          {lang === "th" ? "ยืนยันส่งกลับ" : "Send Back"}
                                        </Button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Note: Tier 2 (QC Inspection) and Tier 3 (Final Delivery) are closed/hidden as requested */}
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
        workOrderStartDate={workOrder.scheduleStart}
        workOrderEndDate={workOrder.scheduleEnd}
        workOrderPriority={workOrder.priority}
        clientId={project?.clientId}
        clientName={project?.ownerName}
        currentTechnicianIds={(workOrder.technicians || []).map((t) => t.id)}
        prefillTechnicianId={prefillTechId}
        editTarget={editingDispatch}
      />

      <WorkOrderDrawer
        open={workOrderDrawerOpen}
        onOpenChange={setWorkOrderDrawerOpen}
        projectId={projectId}
        workOrder={workOrder}
        projectStartDate={project?.startDate || project?.berthArrivalDate}
        projectEndDate={project?.dueDate || project?.berthDepartureDate}
      />

      <JobPartDrawer
        open={jobPartDrawerOpen}
        onOpenChange={setJobPartDrawerOpen}
        projectId={projectId}
        workOrderId={workOrderId}
      />

      {/* Issue / Use / Return Job Part Modal */}
      {(() => {
        const partMaxQty = partActionState
          ? partActionState.mode === "issue"
            ? Math.max(0, partActionState.part.quantityRequested - partActionState.part.quantityIssued)
            : Math.max(
                0,
                partActionState.part.quantityIssued -
                  partActionState.part.quantityUsed -
                  partActionState.part.quantityReturned,
              )
          : 0;
        const parsedActionQty = partActionState ? Number(partActionState.quantity) : 0;
        const isActionQtyInvalid =
          !Number.isFinite(parsedActionQty) || parsedActionQty <= 0 || parsedActionQty > partMaxQty;

        return (
          <Drawer
            open={Boolean(partActionState)}
            onOpenChange={(open) => {
              if (!open) setPartActionState(null);
            }}
            width="440px"
            title={
              partActionState?.mode === "issue"
                ? lang === "th"
                  ? "เบิกจ่ายอะไหล่ออกจากคลัง"
                  : "Issue Part from Stock"
                : partActionState?.mode === "use"
                  ? lang === "th"
                    ? "บันทึกยอดใช้อะไหล่จริง"
                    : "Record Actual Part Usage"
                  : lang === "th"
                    ? "คืนอะไหล่กลับเข้าคลัง"
                    : "Return Unused Part to Stock"
            }
            subtitle={partActionState ? `${partActionState.part.partName} (${partActionState.part.unit})` : undefined}
            footer={({ requestClose }) => {
              const isBusy = issueJobPart.isPending || useJobPart.isPending || returnJobPart.isPending;
              return (
                <div className="flex w-full items-center justify-end gap-2">
                  <Button variant="ghost" onClick={requestClose} disabled={isBusy}>
                    {t.common.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    disabled={
                      isBusy ||
                      isActionQtyInvalid ||
                      (partActionState?.mode === "use" && !partActionState.teamMemberId)
                    }
                    onClick={async () => {
                      if (!partActionState) return;
                      const qty = Number(partActionState.quantity);
                      if (!Number.isFinite(qty) || qty <= 0) {
                        toast.error(lang === "th" ? "กรุณาระบุจำนวนมากกว่า 0" : "Quantity must be > 0");
                        return;
                      }
                      if (qty > partMaxQty) {
                        toast.error(
                          lang === "th"
                            ? `จำนวนต้องไม่เกิน ${partMaxQty} ${partActionState.part.unit}`
                            : `Quantity cannot exceed ${partMaxQty} ${partActionState.part.unit}`,
                        );
                        return;
                      }
                      try {
                        if (partActionState.mode === "issue") {
                          await issueJobPart.mutateAsync({
                            id: partActionState.part.id,
                            quantity: qty,
                            issuedBy: currentUserId ?? undefined,
                            warehouseId: partActionState.warehouseId || undefined,
                          });
                          toast.success(lang === "th" ? "ตัดสต็อกและเบิกจ่ายอะไหล่เรียบร้อย" : "Part issued and stock deducted");
                        } else if (partActionState.mode === "use") {
                          if (!partActionState.teamMemberId || !currentUserId) {
                            toast.error(lang === "th" ? "กรุณาเลือกช่างผู้เบิกใช้งาน" : "Please select a technician");
                            return;
                          }
                          await useJobPart.mutateAsync({
                            id: partActionState.part.id,
                            quantity: qty,
                            teamMemberId: partActionState.teamMemberId,
                            createdBy: currentUserId,
                            notes: partActionState.notes.trim() || undefined,
                          });
                          toast.success(lang === "th" ? "บันทึกยอดใช้งานจริงเรียบร้อย" : "Part usage recorded");
                        } else {
                          await returnJobPart.mutateAsync({
                            id: partActionState.part.id,
                            quantity: qty,
                            issuedBy: currentUserId ?? undefined,
                            warehouseId: partActionState.warehouseId || undefined,
                          });
                          toast.success(lang === "th" ? "คืนอะไหล่กลับเข้าคลังเรียบร้อย" : "Part returned to warehouse stock");
                        }
                        setPartActionState(null);
                      } catch (err) {
                        toast.error(err instanceof ApiError || err instanceof Error ? err.message : "Action failed");
                      }
                    }}
                  >
                    {isBusy ? t.common.saving : lang === "th" ? "ยืนยัน" : "Confirm"}
                  </Button>
                </div>
              );
            }}
          >
            {partActionState && (
              <div className="space-y-4">
                <Field
                  label={lang === "th" ? `จำนวน (${partActionState.part.unit})` : `Quantity (${partActionState.part.unit})`}
                  required
                  hint={
                    lang === "th"
                      ? `สูงสุด ${partMaxQty} ${partActionState.part.unit}`
                      : `Max: ${partMaxQty} ${partActionState.part.unit}`
                  }
                  error={
                    partActionState.quantity !== "" && isActionQtyInvalid
                      ? parsedActionQty > partMaxQty
                        ? lang === "th"
                          ? `จำนวนเกินยอดคงเหลือที่ทำรายการได้ (สูงสุด ${partMaxQty} ${partActionState.part.unit})`
                          : `Exceeds maximum allowed (${partMaxQty} ${partActionState.part.unit})`
                        : lang === "th"
                          ? "กรุณาระบุจำนวนมากกว่า 0"
                          : "Quantity must be greater than 0"
                      : undefined
                  }
                >
                  <Input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max={partMaxQty > 0 ? partMaxQty : undefined}
                    value={partActionState.quantity}
                    onChange={(e) => setPartActionState({ ...partActionState, quantity: e.target.value })}
                  />
                </Field>

                {partActionState.mode === "use" && (
                  <>
                    <Field label={lang === "th" ? "ช่างผู้ใช้งาน" : "Technician"} required>
                      <select
                        value={partActionState.teamMemberId}
                        onChange={(e) => setPartActionState({ ...partActionState, teamMemberId: e.target.value })}
                        className="flex h-10 w-full rounded-lg border border-line-strong/85 bg-canvas/45 px-3 text-[13.5px] text-ink outline-none focus:border-teal-500"
                      >
                        <option value="">
                          {lang === "th" ? "-- เลือกช่างผู้ใช้งาน --" : "-- Select technician --"}
                        </option>
                        {teamMembers
                          .filter((m) => m.isActive)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                      </select>
                    </Field>
                    <Field label={lang === "th" ? "หมายเหตุ (เช่น ชำรุด / ใช้หน้างาน)" : "Notes (Optional)"}>
                      <Input
                        value={partActionState.notes}
                        onChange={(e) => setPartActionState({ ...partActionState, notes: e.target.value })}
                        placeholder={lang === "th" ? "ระบุเพิ่มเติมถ้ามี..." : "Optional remarks..."}
                      />
                    </Field>
                  </>
                )}

                {(partActionState.mode === "issue" || partActionState.mode === "return") &&
                  warehouses.length > 0 &&
                  !partActionState.part.warehouseId && (
                    <Field label={lang === "th" ? "คลังสินค้า" : "Warehouse"}>
                      <select
                        value={partActionState.warehouseId}
                        onChange={(e) => setPartActionState({ ...partActionState, warehouseId: e.target.value })}
                        className="flex h-10 w-full rounded-lg border border-line-strong/85 bg-canvas/45 px-3 text-[13.5px] text-ink outline-none focus:border-teal-500"
                      >
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({w.code})
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
              </div>
            )}
          </Drawer>
        );
      })()}

      {/* Photo Lightbox Modal */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-[90vw]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="absolute -right-3 -top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg hover:bg-slate-100 cursor-pointer"
              aria-label={lang === "th" ? "ปิดรูปภาพ" : "Close preview"}
            >
              <X className="h-5 w-5" />
            </button>
            <AuthenticatedImage
              src={previewPhotoUrl}
              alt="Enlarged site photo"
              className="max-h-[85vh] max-w-[88vw] rounded-(--radius-lg) object-contain shadow-2xl"
              fallbackClassName="rounded-(--radius-lg) bg-surface p-6 text-ink"
            />
          </div>
        </div>
      )}
    </div>
  );
}
