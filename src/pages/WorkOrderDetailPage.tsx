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
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import { formatDeadlineTag, getEffectiveWorkOrderPriority } from "@/lib/priority-escalation.ts";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { ConfirmDialog, type ConfirmDialogTone } from "@/components/ui/ConfirmDialog.tsx";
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
  useAllDispatches,
  useWorkOrderDispatches,
  useCreateDispatch,
  useUpdateDispatch,
  useDeleteDispatch,
  checkTechnicianScheduleConflict,
  DISPATCH_STATUS_LABELS,
  DISPATCH_ROLE_LABELS,
  DISPATCH_LOCATIONS,
  type TechnicianDispatch,
  type DispatchStatus,
  type DispatchRole,
} from "@/api/technician-dispatches.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import {
  useProjectQcInspections,
  useProjectTechnicianReports,
  useReviewTechnicianReport,
  parseTechnicianReportDescription,
} from "@/api/project-qc.ts";
import { useTeamMembers } from "@/api/team-members.ts";
import {
  useApprovedLeaveRequests,
  getConflictingLeave,
  formatLeaveSummary,
} from "@/api/leave-requests.ts";
import { getSessionGpsLink, mergeReportAndSessionPhotos, useWorkOrderSessions } from "@/api/work-sessions.ts";
import { useWorkOrderProgress, useCreateWorkProgress } from "@/api/work-progress.ts";
import { DispatchTechnicianDrawer } from "@/components/drawers/DispatchTechnicianDrawer.tsx";
import { matchesWorkOrderNote, useInventoryRequisitions } from "@/api/inventory-requisitions.ts";
import { WarehouseRequisitionPanel } from "@/components/WarehouseRequisitionPanel.tsx";
import { WorkOrderDrawer } from "@/components/drawers/WorkOrderDrawer.tsx";
import { Input, Textarea } from "@/components/ui/Input.tsx";
import { useLanguage } from "@/contexts/language.tsx";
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
  const { data: dispatches = [] } = useWorkOrderDispatches(workOrderId);
  const dispatchScheduledJobIds = useMemo(
    () => Array.from(new Set(dispatches.map((d) => d.scheduledJobId).filter((id): id is string => Boolean(id)))),
    [dispatches],
  );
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
  const { data: allDispatches = [] } = useAllDispatches({ enabled: canCreateDispatch });
  const { data: approvedLeaves = [] } = useApprovedLeaveRequests({
    enabled: canCreateDispatch && hasPermission(PERMISSIONS.LEAVE_READ),
  });
  const canReviewReport =
    hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_APPROVE) ||
    hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_UPDATE);
  const canReadRequisitions = hasPermission(PERMISSIONS.REQUISITIONS_READ);
  const { data: warehouseRequisitions = [] } = useInventoryRequisitions({
    enabled: canReadRequisitions,
  });
  const woWarehouseRequisitions = useMemo(
    () =>
      workOrder?.number
        ? warehouseRequisitions.filter((r) => matchesWorkOrderNote(r.note, workOrder.number))
        : [],
    [warehouseRequisitions, workOrder?.number],
  );
  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrderId);
  const createDispatch = useCreateDispatch();
  const updateDispatch = useUpdateDispatch();
  const deleteDispatch = useDeleteDispatch();
  const reviewReport = useReviewTechnicianReport();

  const rawTabParam = searchParams.get("tab");
  const initialTab: "scope" | "dispatches" | "parts" | "qc" =
    rawTabParam === "scope" ||
    rawTabParam === "dispatches" ||
    rawTabParam === "parts" ||
    rawTabParam === "qc"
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
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [prefillTechId, setPrefillTechId] = useState<string | null>(null);
  const [duplicatingDispatchId, setDuplicatingDispatchId] = useState<string | null>(null);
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
      const resolvedTechName = memberName || disp.technicianName || (lang === "th" ? "เธเนเธฒเธเน€เธ—เธเธเธดเธ" : "Technician");
      const report = findReportForTech(disp.jobCode, disp.technicianId, resolvedTechName, disp.createdAt, disp.scheduledJobId);
      slots.push({
        key: `disp-${disp.id}`,
        technicianId: disp.technicianId,
        technicianName: resolvedTechName,
        employeeCode: meta?.employeeCode || "โ€”",
        roleTitle: meta?.roleTitle?.[lang] || (DISPATCH_ROLE_LABELS[disp.role as keyof typeof DISPATCH_ROLE_LABELS]?.[lang] ?? (lang === "th" ? "เธเนเธฒเธเน€เธ—เธเธเธดเธเธเธฒเธเธเนเธญเธกเน€เธฃเธทเธญ" : "Marine Technician")),
        phone: meta?.phone,
        jobCode: disp.scheduledJobNumber || disp.jobCode || workOrder?.number || disp.workOrderNumber || "โ€”",
        date: disp.date || report?.date || workOrder?.scheduleStart?.slice(0, 10) || "",
        startTime: disp.startTime,
        endTime: disp.endTime,
        hours: disp.hours,
        location: disp.location
          ? (DISPATCH_LOCATIONS.find((l) => l.value === disp.location)?.[lang] || disp.location)
          : (lang === "th" ? "เธซเนเธญเธเน€เธเธฃเธทเนเธญเธเธขเธเธ•เนเนเธซเธเน" : "Main Engine Room"),
        dispatch: disp,
        report,
      });
    }

    // 2. Map any assigned technicians in workOrder.technicians not already in dispatches
    if (workOrder?.technicians && workOrder.technicians.length > 0) {
      for (const tech of workOrder.technicians) {
        const member = teamMembers.find((m) => m.id === tech.id);
        const resolvedName = member?.name || tech.name;
        if (
          !slots.some(
            (s) =>
              s.technicianId === tech.id ||
              s.technicianName === resolvedName ||
              s.technicianName === tech.name,
          )
        ) {
          const meta = member?.profile;
          const prelimReport = findReportForTech("", tech.id, resolvedName);
          const slotDate = (prelimReport?.date || workOrder?.scheduleStart || new Date().toISOString()).slice(0, 10);
          const autoJobCode = workOrder.number || prelimReport?.jobCode || "โ€”";
          const report = prelimReport || findReportForTech(autoJobCode, tech.id, resolvedName);

          slots.push({
            key: `tech-${tech.id}`,
            technicianId: tech.id,
            technicianName: resolvedName,
            employeeCode: meta?.employeeCode || "โ€”",
            roleTitle: meta?.roleTitle?.[lang] || (lang === "th" ? "เธเนเธฒเธเน€เธ—เธเธเธดเธเธเธฒเธเธเนเธญเธกเน€เธฃเธทเธญ" : "Marine Technician"),
            phone: meta?.phone,
            jobCode: autoJobCode,
            date: slotDate,
            startTime: "08:00",
            endTime: "17:00",
            hours: 8,
            location: lang === "th" ? "เธซเนเธญเธเน€เธเธฃเธทเนเธญเธเธขเธเธ•เนเนเธซเธเน" : "Main Engine Room",
            report,
          });
        }
      }
    }

    // 3. Any reports from operations.technician_reports in DB
    for (const rep of techReports) {
      if (!matchedReportIds.has(rep.id)) {
        matchedReportIds.add(rep.id);
        const matchedMember = rep.technicianId
          ? teamMembers.find((m) => m.id === rep.technicianId)
          : teamMembers.find((m) => {
              if (!rep.technicianName) return false;
              const target = rep.technicianName.toLowerCase();
              return (
                m.name.toLowerCase() === target ||
                (m.fullName && m.fullName.toLowerCase() === target) ||
                (m.nickname && m.nickname.toLowerCase() === target)
              );
            });
        const repTechId = matchedMember?.id ?? rep.technicianId ?? undefined;
        const repTechName = matchedMember?.name || (rep.technicianName && rep.technicianName !== "เธเนเธฒเธเน€เธ—เธเธเธดเธ" ? rep.technicianName : "เธเนเธฒเธเน€เธ—เธเธเธดเธ");
        const meta = matchedMember?.profile;

        const repDate = (rep.date || rep.createdAt || workOrder?.scheduleStart || new Date().toISOString()).slice(0, 10);
        const autoJobCode = rep.jobCode || workOrder?.number || "โ€”";

        slots.push({
          key: `rep-${rep.id}`,
          technicianId: repTechId,
          technicianName: repTechName,
          employeeCode: meta?.employeeCode || (repTechId ? repTechId.slice(0, 6).toUpperCase() : "TECH"),
          roleTitle:
            meta?.roleTitle?.[lang] ||
            (lang === "th" ? "เธเนเธฒเธเธเธนเนเธชเนเธเธกเธญเธเธเธฒเธ" : "Reporting Technician"),
          phone: meta?.phone,
          jobCode: autoJobCode,
          date: repDate,
          startTime: "08:00",
          endTime: "17:00",
          hours: 8,
          location: lang === "th" ? "เธซเนเธญเธเน€เธเธฃเธทเนเธญเธเธขเธเธ•เนเนเธซเธเน" : "Main Engine Room",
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
      const fallbackJobCode = workOrder?.number || "โ€”";
      slots.push({
        key: "unassigned",
        technicianName: lang === "th" ? "เธขเธฑเธเนเธกเนเนเธ”เนเธฃเธฐเธเธธเธเนเธฒเธ" : "Unassigned",
        employeeCode: "โ€”",
        roleTitle: lang === "th" ? "เธขเธฑเธเนเธกเนเธกเธตเธเธฒเธฃเธเนเธฒเธขเธเธฒเธเธเนเธฒเธ" : "No crew assigned",
        jobCode: fallbackJobCode,
        date: workOrder?.scheduleStart?.slice(0, 10) || "",
        startTime: "08:00",
        endTime: "17:00",
        hours: 8,
        location: lang === "th" ? "เธซเนเธญเธเน€เธเธฃเธทเนเธญเธเธขเธเธ•เนเนเธซเธเน" : "Main Engine Room",
      });
    }

    return slots;
  }, [dispatches, workOrder, techReports, workSessions, workOrderId, lang, teamMembers]);

  const assignedTechnicianNames = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const slot of techAssignmentSlots) {
      if (slot.key === "unassigned") continue;
      const trimmed = slot.technicianName.trim();
      if (!trimmed || trimmed === "เธเนเธฒเธเน€เธ—เธเธเธดเธ" || trimmed === "Technician") continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      names.push(trimmed);
    }
    return names;
  }, [techAssignmentSlots]);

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

  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    tone: ConfirmDialogTone;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const executePatchWorkOrder = async (field: "status" | "priority", value: string) => {
    try {
      await updateWorkOrder.mutateAsync({ [field]: value } as never);
      toast.success(lang === "th" ? "เธญเธฑเธเน€เธ”เธ•เธชเธ–เธฒเธเธฐเธชเธณเน€เธฃเนเธ" : "Updated successfully");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Failed to update");
    }
  };

  const patchWorkOrder = async (field: "status" | "priority", value: string) => {
    if (field === "status" && value === "cancelled") {
      setConfirmState({
        title: lang === "th" ? "เธขเธเน€เธฅเธดเธเนเธเธชเธฑเนเธเธเธฒเธเธเธตเน?" : "Cancel this work order?",
        description:
          lang === "th"
            ? "เธเธธเธ“เนเธเนเนเธเธซเธฃเธทเธญเนเธกเนเธงเนเธฒเธ•เนเธญเธเธเธฒเธฃเธขเธเน€เธฅเธดเธเนเธเธชเธฑเนเธเธเธฒเธเธเธตเน? เธเธฒเธฃเธขเธเน€เธฅเธดเธเธเธฐเธกเธตเธเธฅเธ•เนเธญเธ•เธฒเธฃเธฒเธเธเธฒเธเธเนเธฒเธเนเธฅเธฐเธเธฑเธชเธ”เธธเธ—เธตเนเน€เธเธตเนเธขเธงเธเนเธญเธ"
            : "Are you sure you want to cancel this work order?",
        confirmLabel: lang === "th" ? "เธขเธทเธเธขเธฑเธเธเธฒเธฃเธขเธเน€เธฅเธดเธ" : "Cancel Work Order",
        tone: "danger",
        onConfirm: () => executePatchWorkOrder(field, value),
      });
      return;
    }

    await executePatchWorkOrder(field, value);
  };

  const handleApproveFinalDelivery = async () => {
    try {
      await updateWorkOrder.mutateAsync({ status: "completed" });
      toast.success(
        lang === "th"
          ? "เธเธนเนเธเธฑเธ”เธเธฒเธฃเนเธเธฃเธเธเธฒเธฃเธฅเธเธเธฒเธกเธญเธเธธเธกเธฑเธ•เธดเธชเนเธเธกเธญเธเธเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธข (เธเธดเธ”เนเธเธเธฒเธเธชเธกเธเธนเธฃเธ“เน)"
          : "Work order approved and closed successfully!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve");
    }
  };

  const handleUpdateDispatchStatus = async (dispatchId: string, status: DispatchStatus) => {
    try {
      await updateDispatch.mutateAsync({ id: dispatchId, status });
      toast.success(lang === "th" ? "เธญเธฑเธเน€เธ”เธ•เธชเธ–เธฒเธเธฐเธเธฒเธเธเนเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธข" : "Dispatch status updated");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "เน€เธเธดเธ”เธเนเธญเธเธดเธ”เธเธฅเธฒเธ”" : "Failed to update"));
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

      toast.success(lang === "th" ? "เธฅเธเธเธฒเธฃเธกเธญเธเธซเธกเธฒเธขเธเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธข" : "Dispatch removed");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "เน€เธเธดเธ”เธเนเธญเธเธดเธ”เธเธฅเธฒเธ”" : "Failed to remove"));
    }
  };

  const handleRepeatNextDay = async (disp: TechnicianDispatch) => {
    if (!workOrder || !disp.date || duplicatingDispatchId) return;
    const baseDate = new Date(disp.date.slice(0, 10) + "T00:00:00");
    if (Number.isNaN(baseDate.getTime())) return;
    baseDate.setDate(baseDate.getDate() + 1);
    const pad = (n: number) => String(n).padStart(2, "0");
    const nextDate = `${baseDate.getFullYear()}-${pad(baseDate.getMonth() + 1)}-${pad(baseDate.getDate())}`;

    const woMaxDate = workOrder.scheduleEnd?.slice(0, 10) || "";
    if (woMaxDate && nextDate > woMaxDate) {
      toast.error(
        lang === "th"
          ? `เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเนเธฒเธขเธเธฒเธเธเนเธณ: เธงเธฑเธเธ—เธตเน ${nextDate} เน€เธเธดเธเธเธณเธซเธเธ”เธชเธดเนเธเธชเธธเธ”เนเธเธชเธฑเนเธเธเธฒเธ (${woMaxDate})`
          : `Cannot repeat: ${nextDate} exceeds work order end date (${woMaxDate})`,
      );
      return;
    }

    const leaveConflict = getConflictingLeave(
      approvedLeaves,
      disp.technicianId,
      nextDate,
      disp.startTime,
      disp.endTime,
    );
    if (leaveConflict) {
      toast.error(
        lang === "th"
          ? `เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเนเธฒเธขเธเธฒเธเธเนเธณ: เธเนเธฒเธ ${disp.technicianName} เธฅเธฒเธเธฒเธเธงเธฑเธเธ—เธตเน ${nextDate} (${formatLeaveSummary(leaveConflict, lang)})`
          : `Cannot repeat: ${disp.technicianName} is on leave on ${nextDate} (${formatLeaveSummary(leaveConflict, lang)})`,
      );
      return;
    }

    const schedulePool = allDispatches.length > 0 ? allDispatches : dispatches;
    const conflict = checkTechnicianScheduleConflict({
      technicianId: disp.technicianId,
      date: nextDate,
      startTime: disp.startTime,
      endTime: disp.endTime,
      dispatches: schedulePool,
    });
    if (conflict) {
      toast.error(
        lang === "th"
          ? `เธเนเธฒเธ ${disp.technicianName} เธ•เธดเธ”เธเธฒเธ${conflict.vesselName ? ` เธ—เธตเนเน€เธฃเธทเธญ "${conflict.vesselName}"` : ""} เนเธเธงเธฑเธเธ—เธตเน ${nextDate} (${conflict.startTime}-${conflict.endTime} เธ.)`
          : `${disp.technicianName} is already scheduled on ${nextDate} (${conflict.startTime}-${conflict.endTime})`,
      );
      return;
    }

    setDuplicatingDispatchId(disp.id);
    try {
      await createDispatch.mutateAsync({
        workOrderId: disp.workOrderId || workOrder.id,
        projectId: disp.projectId || projectId,
        vesselId: disp.vesselId || vesselId,
        vesselName: disp.vesselName || vessel?.name,
        workOrderNumber: disp.workOrderNumber || workOrder.number,
        workOrderTitle: disp.workOrderTitle || workOrder.title,
        technicianId: disp.technicianId,
        technicianName: disp.technicianName,
        date: nextDate,
        startTime: disp.startTime,
        endTime: disp.endTime,
        role: disp.role,
        location: disp.location,
        taskDescription: disp.taskDescription || workOrder.title,
        status: "scheduled",
      });
      toast.success(
        lang === "th"
          ? `เธเนเธฒเธขเธเธฒเธเธเนเธณเนเธเธขเธฑเธเธงเธฑเธเธ—เธตเน ${nextDate} เน€เธฃเธตเธขเธเธฃเนเธญเธข`
          : `Repeated dispatch for ${nextDate}`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเนเธฒเธขเธเธฒเธเธเนเธณเนเธ”เน" : "Failed to repeat dispatch"));
    } finally {
      setDuplicatingDispatchId(null);
    }
  };

  // Total hours dispatched
  const totalDispatchedHours =
    Math.round(dispatches.reduce((acc, d) => acc + (d.status !== "cancelled" ? d.hours : 0), 0) * 10) / 10;

  // Active crew roster (combines formal dispatches, assigned crew, and reporting technicians, excluding cancelled)
  const rosterCrew = useMemo(() => {
    return techAssignmentSlots.filter((s) => s.key !== "unassigned" && s.dispatch?.status !== "cancelled");
  }, [techAssignmentSlots]);

  const uniqueCrewNames = useMemo(() => {
    return Array.from(new Set(rosterCrew.map((s) => s.technicianName).filter(Boolean)));
  }, [rosterCrew]);

  const totalCrewHours = useMemo(() => {
    if (rosterCrew.length > 0) {
      return (
        Math.round(
          rosterCrew.reduce(
            (acc, s) => acc + (typeof s.hours === "number" && Number.isFinite(s.hours) ? s.hours : 8),
            0,
          ) * 10,
        ) / 10
      );
    }
    return totalDispatchedHours;
  }, [rosterCrew, totalDispatchedHours]);

  const actualWorkedStats = useMemo(() => {
    let rawHours = 0;
    let activeSessions = 0;
    for (const ws of workSessions) {
      if (!ws.checkOutAt) {
        if (ws.status !== "completed") activeSessions += 1;
        continue;
      }
      const startMs = new Date(ws.checkInAt).getTime();
      const endMs = new Date(ws.checkOutAt).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
        rawHours += (endMs - startMs) / 3_600_000;
      }
    }
    const displayHours =
      rawHours === 0
        ? 0
        : rawHours < 1
          ? Math.round(rawHours * 100) / 100
          : Math.round(rawHours * 10) / 10;
    return { displayHours, activeSessions };
  }, [workSessions]);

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

      toast.success(lang === "th" ? "เธเธณเธเนเธฒเธเธญเธญเธเธเธฒเธเนเธเธเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธข" : "Technician removed from work order");
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (lang === "th" ? "เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธณเธเนเธฒเธเธญเธญเธเนเธ”เน" : "Failed to remove technician"));
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1400px] p-8 text-center text-ink-muted">
        {lang === "th" ? "เธเธณเธฅเธฑเธเนเธซเธฅเธ”เธเนเธญเธกเธนเธฅเนเธเธชเธฑเนเธเธเธฒเธโ€ฆ" : "Loading work order detailsโ€ฆ"}
      </div>
    );
  }

  if (!workOrder) {
    return (
      <div className="mx-auto max-w-[1400px] p-8 text-center">
        <p className="text-danger">{lang === "th" ? "เนเธกเนเธเธเธเนเธญเธกเธนเธฅเนเธเธชเธฑเนเธเธเธฒเธ" : "Work order not found"}</p>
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

  const priorityMeta = getEffectiveWorkOrderPriority(workOrder);

  return (
    <div className="min-h-full pb-16">
      {/* Breadcrumb Navigation */}
      <Breadcrumb
        items={[
          { label: t.nav.vessels, to: "/vessels" },
          { label: vessel?.name ?? (lang === "th" ? "เน€เธฃเธทเธญ" : "Vessel"), to: `/vessels/${vesselId}` },
          { label: project?.name ?? (lang === "th" ? "เนเธเธฃเธเธเธฒเธฃ" : "Project"), to: `/vessels/${vesselId}/projects/${projectId}` },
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
                title={lang === "th" ? "เธเธฅเธฑเธเนเธเธซเธเนเธฒเนเธเธฃเธเธเธฒเธฃ" : "Back to project"}
                aria-label={lang === "th" ? "เธเธฅเธฑเธเนเธเธซเธเนเธฒเนเธเธฃเธเธเธฒเธฃ" : "Back to project"}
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
                      ๐ข {vessel.name} {project?.name ? `ยท ${project.name}` : ""}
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
                  <span>{lang === "th" ? "เธเธฃเธฐเธเธฒเธขเธเธฒเธเนเธซเนเธเนเธฒเธ" : "Dispatch Technician"}</span>
                </Button>
              )}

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

          {/* Integrated Operational Metrics Strip (4 High-Density KPI Blocks) */}
          <div className="relative z-10 mt-5 pt-4.5 border-t border-white/10 grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-4">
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
                  value={priorityMeta.priority}
                  options={WORK_ORDER_PRIORITIES}
                  onChange={(v) => patchWorkOrder("priority", v)}
                  disabled={!canUpdateWorkOrder || updateWorkOrder.isPending}
                />
                {priorityMeta.escalated && priorityMeta.daysLeft !== null && (
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold",
                      priorityMeta.daysLeft <= 1
                        ? "border-rose-300/50 bg-rose-500/20 text-rose-200"
                        : "border-amber-300/50 bg-amber-500/20 text-amber-200",
                    )}
                    title={
                      lang === "th"
                        ? "เธฃเธฐเธเธเธเธฃเธฑเธเธฃเธฐเธ”เธฑเธเธเธงเธฒเธกเธชเธณเธเธฑเธเธเธถเนเธเธญเธฑเธ•เนเธเธกเธฑเธ•เธดเธ•เธฒเธกเธเธณเธซเธเธ”เธชเนเธ"
                        : "Auto-escalated based on remaining deadline"
                    }
                  >
                    โก {lang === "th" ? "เธญเธฑเธ•เนเธเธกเธฑเธ•เธด" : "Auto"} ยท {formatDeadlineTag(priorityMeta.daysLeft, lang)}
                  </span>
                )}
              </div>
            </div>

            {/* Assigned Crew */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
                {lang === "th" ? "เธ—เธตเธกเธเนเธฒเธเธ—เธตเนเธฃเธฑเธเธเธดเธ”เธเธญเธ" : "Assigned Crew"}
              </p>
              <div className="mt-2 flex items-center gap-1.5 font-semibold text-white text-[13px] truncate">
                <UserCheck className="h-4 w-4 text-[#40E0D0] shrink-0" />
                <span className="truncate">
                  {uniqueCrewNames.length === 0
                    ? (lang === "th" ? "เธขเธฑเธเนเธกเนเนเธ”เนเธฃเธฐเธเธธเธเนเธฒเธ" : "Unassigned")
                    : uniqueCrewNames.length <= 2
                    ? uniqueCrewNames.join(", ")
                    : (lang === "th" ? `${uniqueCrewNames.length} เธเธ` : `${uniqueCrewNames.length} Technicians`)}
                </span>
              </div>
              {uniqueCrewNames.length === 0 ? (
                <p className="mt-1 text-[11px] text-white/50 truncate">
                  {lang === "th" ? "เธกเธญเธเธซเธกเธฒเธขเธเนเธฒเธเธเธธเนเธกเธเนเธฒเธขเธเธฒเธ" : "Assign via Dispatch"}
                </p>
              ) : uniqueCrewNames.length > 2 ? (
                <p className="mt-1 text-[11px] text-white/55 truncate" title={uniqueCrewNames.join(", ")}>
                  {uniqueCrewNames.join(", ")}
                </p>
              ) : null}
            </div>

            {/* Schedule */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">{t.common.schedule}</p>
              <div className="mt-2 flex items-center gap-1.5 font-mono text-[13px] font-semibold text-white">
                <Calendar className="h-4 w-4 text-[#40E0D0]" />
                <span>{workOrder.scheduleStart}</span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-white/50">
                {lang === "th" ? "เธ–เธถเธ" : "to"} {workOrder.scheduleEnd}
              </p>
            </div>

            {/* Actual Hours Worked (from Check-In / Check-Out Work Sessions) */}
            <div className="rounded-(--radius-md) border border-white/10 bg-white/5 p-3 backdrop-blur-xs">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/60">
                {lang === "th" ? "เธเธฑเนเธงเนเธกเธเธ—เธณเธเธฒเธเธเธฃเธดเธ" : "Actual Hours Worked"}
              </p>
              <div className="mt-2 flex items-baseline gap-1 font-mono text-[17px] font-bold text-white">
                <Clock className="h-4 w-4 text-[#40E0D0] self-center" />
                <span>{actualWorkedStats.displayHours}</span>
                <span className="text-[11.5px] font-normal text-white/60">{t.common.hours}</span>
              </div>
              <p className="mt-1 text-[11px] text-white/50">
                {workSessions.length === 0
                  ? lang === "th"
                    ? "เธขเธฑเธเนเธกเนเธกเธตเธเธฒเธฃเน€เธเนเธเธญเธดเธ"
                    : "No check-ins yet"
                  : `${
                      lang === "th"
                        ? `${workSessions.length} เธฃเธญเธเธฅเธเน€เธงเธฅเธฒ`
                        : `${workSessions.length} ${workSessions.length === 1 ? "session" : "sessions"}`
                    }${
                      actualWorkedStats.activeSessions > 0
                        ? lang === "th"
                          ? " ยท เธเธณเธฅเธฑเธเธ—เธณเธเธฒเธ"
                          : " ยท active"
                        : ""
                    }`}
              </p>
            </div>
          </div>
        </div>

        {/* Tab Navigation (Ordered by Operational Lifecycle: Scope -> Dispatches -> Parts -> QC) */}
        <SegmentedControl
          ariaLabel={lang === "th" ? "เนเธ—เนเธเนเธเธชเธฑเนเธเธเธฒเธ" : "Work order sections"}
          value={activeTab}
          onChange={setActiveTab}
          className="mb-6 max-w-full overflow-x-auto no-scrollbar whitespace-nowrap"
          options={[
            {
              value: "scope",
              label: lang === "th" ? "เธเธญเธเน€เธเธ•เธเธฒเธ & เธฃเธฐเธเธเน€เธฃเธทเธญ" : "Scope & Vessel Systems",
              icon: Wrench,
            },
            {
              value: "dispatches",
              label: lang === "th" ? "เธเธฒเธฃเธเธฃเธฐเธเธฒเธขเธเธฒเธเนเธซเนเธเนเธฒเธ" : "Technician Dispatches",
              icon: Clock,
              count: rosterCrew.length,
            },
            {
              value: "parts",
              label: lang === "th" ? "เธญเธฐเนเธซเธฅเนเนเธฅเธฐเธญเธธเธเธเธฃเธ“เน" : "Job Parts & Materials",
              icon: Package,
              count: woWarehouseRequisitions.length,
            },
            {
              value: "qc",
              label: lang === "th" ? "เธฃเธฒเธขเธเธฒเธเธเนเธฒเธ & เธ•เธฃเธงเธเธชเธญเธเธเธธเธ“เธ เธฒเธ" : "Tech Reports & QC",
              icon: ShieldCheck,
            },
          ]}
        />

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
                        ? "เธ•เธฒเธฃเธฒเธเน€เธงเธฅเธฒเธเธฒเธฃเธเธฃเธฐเธเธฒเธขเธเธฒเธเธเนเธฒเธเธเนเธญเธกเธเธณเธฃเธธเธ"
                        : "Technician Working Schedule"}
                    </span>
                  </h3>
                  <p className="mt-1 text-[13px] text-ink-muted">
                    {lang === "th"
                      ? "เธเธณเธซเธเธ”เธเนเธฒเธเธเธนเนเธฃเธฑเธเธเธดเธ”เธเธญเธ, เธงเธฑเธเธ—เธตเน เนเธฅเธฐเธเนเธงเธเน€เธงเธฅเธฒ (เธฃเธญเธเธเธฐเธเธเธ•เธด 08:00-17:00 เธ. เธซเธฃเธทเธญเน€เธฅเธทเธญเธเน€เธงเธฅเธฒเธเธญเธเธเธฐเนเธ”เนเธ•เธฒเธกเธเธฃเธดเธ)"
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
                      {lang === "th" ? "เธเธฃเธฐเธเธฒเธขเธเธฒเธเนเธซเนเธเนเธฒเธ" : "Dispatch Technician"}
                    </Button>
                  )}
                </div>
              </div>

              {/* Visual Schedule Timeline Bar */}
              <div className="mt-5 rounded-(--radius-md) border border-line bg-surface p-4">
                <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
                  <span className="flex items-center gap-1 text-accent">
                    <Sunrise className="h-3.5 w-3.5" /> {lang === "th" ? "08:00 เธ. เน€เธฃเธดเนเธกเธเธฒเธ" : "08:00 Shift Start"}
                  </span>
                  <span className="text-ink-faint">{lang === "th" ? "10:00 เธ." : "10:00"}</span>
                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-600 font-mono">
                    {lang === "th" ? "12:00 - 13:00 เธเธฑเธเน€เธ—เธตเนเธขเธ" : "12:00 - 13:00 Lunch"}
                  </span>
                  <span className="text-ink-faint">{lang === "th" ? "15:00 เธ." : "15:00"}</span>
                  <span className="flex items-center gap-1 text-rose-500">
                    <Sunset className="h-3.5 w-3.5" /> {lang === "th" ? "17:00 เธ. เน€เธฅเธดเธเธเธฒเธ" : "17:00 Shift End"}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="rounded bg-blue-500/10 p-2 text-center text-[11px] font-medium text-blue-700 border border-blue-200">
                    {lang === "th" ? "เธเนเธงเธเน€เธเนเธฒ: 08:00 - 12:00 เธ. (4 เธเธฑเนเธงเนเธกเธ)" : "Morning: 08:00 - 12:00 (4 hours)"}
                  </div>
                  <div className="rounded bg-emerald-500/10 p-2 text-center text-[11px] font-medium text-emerald-700 border border-emerald-200">
                    {lang === "th" ? "เธเนเธงเธเธเนเธฒเธข: 13:00 - 17:00 เธ. (4 เธเธฑเนเธงเนเธกเธ)" : "Afternoon: 13:00 - 17:00 (4 hours)"}
                  </div>
                </div>
              </div>
            </div>

            {/* Dispatches List */}
            {rosterCrew.length === 0 ? (
              <div className="rounded-(--radius-lg) border border-dashed border-line bg-surface/50 p-12 text-center">
                <Clock className="mx-auto h-10 w-10 text-ink-faint" />
                <h3 className="mt-3 font-semibold text-ink">
                  {lang === "th" ? "เธขเธฑเธเนเธกเนเธกเธตเธเธฒเธฃเธเธฃเธฐเธเธฒเธขเธเธฒเธเนเธซเนเธเนเธฒเธ" : "No technician dispatches scheduled"}
                </h3>
                <p className="mt-1 text-[13px] text-ink-muted max-w-md mx-auto">
                  {lang === "th"
                    ? "เธเธธเธ“เธชเธฒเธกเธฒเธฃเธ–เธเธณเธซเธเธ”เธเนเธฒเธเนเธฅเธฐเธเธฑเธ”เธชเธฃเธฃเธเนเธงเธเน€เธงเธฅเธฒเธฃเธฐเธซเธงเนเธฒเธ 08:00 - 17:00 เนเธซเนเธเนเธฒเธเน€เธเนเธฒเธกเธฒเธเธเธดเธเธฑเธ•เธดเธเธฒเธเนเธเธชเธฑเนเธเธเธฒเธเธเธตเนเนเธ”เน"
                    : "Assign technicians with working time slots between 08:00 and 17:00 to start this work order."}
                </p>
                {canCreateDispatch && (
                  <Button onClick={openNewDispatch} className="mt-4 gap-2">
                    <Plus className="h-4 w-4" />
                    {lang === "th" ? "เธเธฃเธฐเธเธฒเธขเธเธฒเธเธเนเธฒเธเธเธเนเธฃเธ" : "Dispatch First Technician"}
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
                      {lang === "th" ? "เธเนเธฒเธเธเธฃเธฐเธเธณเธเธฒเธฃเนเธเนเธเธชเธฑเนเธเธเธฒเธเธเธตเน (On-Duty Crew Roster)" : "Active Crew On-Duty"}
                    </span>
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#0b1b33] text-[#40E0D0]">
                      {uniqueCrewNames.length} {lang === "th" ? "เธเธ" : "techs"}
                      {rosterCrew.length > uniqueCrewNames.length
                        ? ` ยท ${rosterCrew.length} ${lang === "th" ? "เธเธฐ" : "shifts"}`
                        : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[12px] font-mono text-ink-muted">
                    <span>
                      {lang === "th" ? "เธเธฑเนเธงเนเธกเธเธฃเธงเธก:" : "Total Hours:"}{" "}
                      <strong className="text-ink">{totalCrewHours} {t.common.hours}</strong>
                    </span>
                    <span>โ€ข</span>
                    <span className="text-emerald-600 font-semibold">
                      {lang === "th" ? "เธเธฐเธเธเธ•เธด 08:00-17:00 เธ." : "Normal Shift 08:00-17:00"}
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
                                  <span>{lang === "th" ? "เน€เธชเธฃเนเธเธชเธดเนเธ" : "Completed"}</span>
                                </span>
                              ) : isInProgress ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700">
                                  <Clock className="h-3 w-3" />
                                  <span>{lang === "th" ? "เธขเธฑเธเธ—เธณเธ•เนเธญ (In Progress)" : "In Progress"}</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">
                                  <Clock className="h-3 w-3" />
                                  <span>{lang === "th" ? "เธฃเธญเธ”เธณเน€เธเธดเธเธเธฒเธ" : "Scheduled"}</span>
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(jobCode);
                                    toast.success(lang === "th" ? `เธเธฑเธ”เธฅเธญเธ Job Code: ${jobCode}` : `Copied: ${jobCode}`);
                                  } catch {
                                    toast.error(lang === "th" ? "เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธฑเธ”เธฅเธญเธเนเธ”เน" : "Failed to copy to clipboard");
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted hover:text-ink hover:border-focus-ring/60 transition cursor-pointer shadow-2xs"
                                title={lang === "th" ? "เธเธฑเธ”เธฅเธญเธ Job Code" : "Copy Job Code"}
                              >
                                <Copy className="h-3 w-3" />
                                <span>{lang === "th" ? "เธเธฑเธ”เธฅเธญเธ" : "Copy"}</span>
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
                                  <span className="font-medium text-accent">#{slot.employeeCode} ยท {roleLabel}</span>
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
                                        ? "เธฃเธฒเธขเธเธฒเธเธ–เธนเธเธญเธเธธเธกเธฑเธ•เธดเนเธฅเนเธง โ€” เธซเธฒเธเธ•เนเธญเธเธเธฒเธฃเนเธเนเนเธเนเธซเนเธเธ”เธชเนเธเธเธฅเธฑเธเนเธเนเนเธ (Request Revision) เธ—เธตเนเธฃเธฒเธขเธเธฒเธ"
                                        : "Report is approved โ€” use Request Revision on the report to unlock editing"
                                    }
                                  >
                                    {lang === "th"
                                      ? disp.status === "scheduled"
                                        ? "เธ•เธฒเธกเธเธณเธซเธเธ”เธเธฒเธฃ"
                                        : disp.status === "in_progress"
                                          ? "เธเธณเธฅเธฑเธเธ—เธณ"
                                          : disp.status === "completed"
                                            ? "เน€เธชเธฃเนเธเธชเธดเนเธ"
                                            : "เธขเธเน€เธฅเธดเธ"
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
                                    <option value="scheduled">{lang === "th" ? "เธ•เธฒเธกเธเธณเธซเธเธ”เธเธฒเธฃ" : "Scheduled"}</option>
                                    <option value="in_progress">{lang === "th" ? "เธเธณเธฅเธฑเธเธ—เธณ" : "In Progress"}</option>
                                    <option value="completed">{lang === "th" ? "เน€เธชเธฃเนเธเธชเธดเนเธ" : "Completed"}</option>
                                    <option value="cancelled">{lang === "th" ? "เธขเธเน€เธฅเธดเธ" : "Cancelled"}</option>
                                  </select>
                                )
                              ) : (
                                <span className={cn(
                                  "rounded px-2 py-0.5 text-[11px] font-semibold border",
                                  isCompleted
                                    ? "bg-emerald-500/10 text-emerald-700 border-emerald-300/40"
                                    : "bg-amber-500/10 text-amber-700 border-amber-300/40"
                                )}>
                                  {isCompleted ? (lang === "th" ? "เธชเนเธเธเธฒเธเนเธฅเนเธง" : "Submitted") : (lang === "th" ? "เธเนเธฒเธเธ•เธฒเธกเนเธเธเธฒเธ" : "Assigned")}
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
                              <span>{slot.startTime} - {slot.endTime}{lang === "th" ? " เธ." : ""}</span>
                              <span className="text-[11px] font-normal text-ink-muted">({slot.hours} {t.common.hours})</span>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded bg-surface border border-line/70 px-2 py-0.5 text-[11px] font-medium text-ink-muted">
                              <MapPin className="h-3 w-3 text-accent" /> {slot.location}
                            </span>
                          </div>

                          {/* If technician already submitted report, show summary findings */}
                          {slot.report && (() => {
                            const parsedPreview = parseTechnicianReportDescription(slot.report.workDescription);
                            const previewSummary = parsedPreview.summary || slot.report.findings || slot.report.workDescription || "เธชเนเธเธกเธญเธเธเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธข";
                            const previewLate = parsedPreview.lateMinutes ?? slot.report.lateMinutes ?? null;
                            const submittedAtText = formatSubmittedAt(slot.report.createdAt) || slot.report.date;
                            const reportStatus = slot.report.status;
                            const isDraftReport = reportStatus === "draft";
                            const isApprovedReport = reportStatus === "approved" || reportStatus === "invoiced";
                            const reportStatusBadge = isDraftReport
                              ? {
                                  label: lang === "th" ? "เธฃเธญเนเธเนเนเธ (Draft)" : "Revision Required",
                                  cls: "border-amber-300 bg-amber-100 text-amber-800",
                                }
                              : isApprovedReport
                                ? {
                                    label: lang === "th" ? "เธญเธเธธเธกเธฑเธ•เธดเนเธฅเนเธง" : "Approved",
                                    cls: "border-emerald-300 bg-emerald-100 text-emerald-800",
                                  }
                                : {
                                    label: lang === "th" ? "เธฃเธญเธ•เธฃเธงเธ" : "Pending Review",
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
                                    <span className="truncate">{lang === "th" ? "เธเธฑเธเธ—เธถเธเธเธฅเธเธฒเธฃเธเธเธดเธเธฑเธ•เธดเธเธฒเธเธเธฃเธดเธ (เนเธญเธเธกเธทเธญเธ–เธทเธญ):" : "Field Report Findings:"}</span>
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span className={cn("rounded border px-1.5 py-0.2 text-[10px] font-bold", reportStatusBadge.cls)}>
                                      {reportStatusBadge.label}
                                    </span>
                                    {previewLate !== null && (
                                      <span className="rounded bg-red-500/15 border border-red-500/30 px-1.5 py-0.2 text-[10px] font-bold text-red-700 dark:text-red-300">
                                        {lang === "th" ? `เธเนเธฒ +${previewLate} เธเธฒเธ—เธต` : `+${previewLate}m late`}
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
                                    {lang === "th" ? `เธชเนเธเธฃเธฒเธขเธเธฒเธเน€เธกเธทเนเธญ: ${submittedAtText}` : `Submitted: ${submittedAtText}`}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {disp?.taskDescription && (
                            <div className="mt-3 rounded-(--radius-sm) border border-line/80 bg-surface-subtle/60 px-2.5 py-2 text-[12px]">
                              <div className="text-[10.5px] font-bold uppercase tracking-wider text-accent mb-0.5">
                                {lang === "th" ? "เธเธณเธชเธฑเนเธเธเธฒเธ / เธชเธดเนเธเธ—เธตเนเธ•เนเธญเธเธ—เธณ:" : "Task Instructions:"}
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
                                      ? "เธญเธญเธเธเธดเธฅเนเธฅเนเธง (เธฅเนเธญเธเธ–เธฒเธงเธฃ)"
                                      : "Invoiced (locked)"
                                    : lang === "th"
                                      ? "เธญเธเธธเธกเธฑเธ•เธดเธฃเธฒเธขเธเธฒเธเนเธฅเนเธง (เธฅเนเธญเธเธเธฒเธฃเนเธเนเนเธ)"
                                      : "Report approved (locked)"}
                                </span>
                              </span>
                              {slot.report ? (
                                <Link
                                  to={`/reports/${slot.report.id}`}
                                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-muted hover:text-accent px-1.5 py-1"
                                  title={lang === "th" ? "เน€เธเธดเธ”เธซเธเนเธฒเธฃเธฒเธขเธเธฒเธเธเธเธฑเธเน€เธ•เนเธก" : "Open full report"}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>{lang === "th" ? "เธ”เธนเธฃเธฒเธขเธเธฒเธ" : "Report"}</span>
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("qc")}
                                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-muted hover:text-accent cursor-pointer px-1.5 py-1"
                                  title={lang === "th" ? "เนเธเธ—เธตเนเธฃเธฒเธขเธเธฒเธเน€เธเธทเนเธญเธ”เธนเธซเธฃเธทเธญเธชเนเธเธเธฅเธฑเธเนเธเนเนเธ" : "Go to report"}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>{lang === "th" ? "เธ”เธนเธฃเธฒเธขเธเธฒเธ" : "Report"}</span>
                                </button>
                              )}
                            </div>
                          ) : disp ? (
                            <>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {canUpdateDispatch && (
                                  <button
                                    type="button"
                                    onClick={() => openEditDispatch(disp)}
                                    className="inline-flex items-center gap-1.5 rounded-(--radius-sm) bg-accent-tint/60 px-2.5 py-1 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white transition cursor-pointer"
                                    title={lang === "th" ? "เธเธฅเธดเธเน€เธเธทเนเธญเธเธฃเธฑเธเนเธเนเธเธฒเธเนเธฅเธฐเน€เธงเธฅเธฒเธเนเธฒเธ" : "Edit assigned task and time"}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    <span>{lang === "th" ? "เธเธฃเธฑเธเนเธเนเธเธฒเธ & เน€เธงเธฅเธฒ" : "Edit Task & Time"}</span>
                                  </button>
                                )}
                                {canCreateDispatch && (
                                  <button
                                    type="button"
                                    disabled={duplicatingDispatchId === disp.id}
                                    onClick={() => void handleRepeatNextDay(disp)}
                                    className="inline-flex items-center gap-1 rounded-(--radius-sm) border border-line bg-surface px-2 py-1 text-[11.5px] font-semibold text-ink-muted hover:border-accent/50 hover:text-accent transition cursor-pointer disabled:opacity-50"
                                    title={lang === "th" ? "เธเนเธฒเธขเธเธฒเธเธเนเธณเนเธเธงเธฑเธเธ–เธฑเธ”เนเธ (+1 เธงเธฑเธ)" : "Repeat this shift for the next day (+1d)"}
                                  >
                                    <Copy className="h-3 w-3" />
                                    <span>{lang === "th" ? "+1 เธงเธฑเธ" : "+1d"}</span>
                                  </button>
                                )}
                              </div>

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
                                  title={lang === "th" ? "เธฅเธเธเธฒเธฃเธกเธญเธเธซเธกเธฒเธขเธเธฒเธเธเธตเน?" : "Remove this dispatch?"}
                                  description={lang === "th" ? "เธ•เนเธญเธเธเธฒเธฃเธขเธเน€เธฅเธดเธเธเนเธงเธเน€เธงเธฅเธฒเธเธญเธเธเนเธฒเธเธเธเธเธตเนเนเธเนเธซเธฃเธทเธญเนเธกเน" : "Are you sure you want to remove this shift?"}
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
                                  title={lang === "th" ? "เธเธฅเธดเธเน€เธเธทเนเธญเธเธณเธซเธเธ”เธงเธฑเธเธ—เธตเนเนเธฅเธฐเน€เธงเธฅเธฒเธ—เธณเธเธฒเธ" : "Set date and working hours"}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>{lang === "th" ? "เธเธฃเธฑเธเนเธเนเธเธฒเธ & เน€เธงเธฅเธฒ" : "Edit Task & Time"}</span>
                                </button>
                              ) : (
                                <span />
                              )}

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setActiveTab("qc")}
                                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-muted hover:text-accent cursor-pointer px-1.5 py-1"
                                  title={lang === "th" ? "เธ”เธนเธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ”เธเธฒเธฃเธฅเธเธเธฒเธกเนเธฅเธฐเธฃเธฒเธขเธเธฒเธเธเนเธฒเธ" : "View Field Sign-off & Report"}
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                  <span>{lang === "th" ? "เธ”เธนเธฃเธฒเธขเธเธฒเธ" : "Report"}</span>
                                </button>
                                {slot.technicianId &&
                                  !isCompleted &&
                                  (slot.dispatch ? canDeleteDispatch : canUpdateWorkOrder) && (
                                  <ConfirmPopover
                                    trigger={
                                      <button
                                        type="button"
                                        className="rounded p-1 text-ink-faint hover:bg-danger-tint hover:text-danger cursor-pointer"
                                        title={lang === "th" ? "เธเธณเธเนเธฒเธเธญเธญเธเธเธฒเธเนเธเธเธฒเธ" : "Remove technician"}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    }
                                    title={lang === "th" ? "เธเธณเธเนเธฒเธเธญเธญเธเธเธฒเธเนเธเธเธฒเธเธเธตเน?" : "Remove technician from work order?"}
                                    description={lang === "th" ? `เธ•เนเธญเธเธเธฒเธฃเธเธณ ${slot.technicianName} เธญเธญเธเธเธฒเธเนเธเธชเธฑเนเธเธเธฒเธเธเธตเนเนเธเนเธซเธฃเธทเธญเนเธกเน` : `Remove ${slot.technicianName} from this work order?`}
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
                    {lang === "th" ? "เธเธญเธเน€เธเธ•เธเธฒเธเนเธฅเธฐเธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ”" : "Work Scope & Details"}
                  </h3>
                  <p className="mt-0.5 text-[12px] text-ink-muted">
                    {lang === "th"
                      ? "เธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ”เธเธฒเธเธเนเธญเธก เธซเธกเธฒเธขเน€เธซเธ•เธธ เนเธฅเธฐเธเนเธญเธกเธนเธฅเธชเนเธเธ•เนเธญเธ—เธตเธกเธเนเธฒเธเนเธฅเธฐ QC"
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
                    <span>{lang === "th" ? "เนเธเนเนเธเธเธญเธเน€เธเธ•เธเธฒเธ" : "Edit Scope"}</span>
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-lg border border-line/70 bg-canvas px-4 py-3">
                <div>
                  <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "เธเธฃเธฐเน€เธ เธ—เธเธฒเธ" : "Work Type"}
                  </span>
                  <span className="mt-0.5 block text-[13.5px] font-semibold text-ink">
                    {workTypeName ?? (lang === "th" ? "เธเธฒเธเธเนเธญเธกเธ—เธฑเนเธงเนเธ" : "Standard Work Type")}
                  </span>
                </div>

                <div>
                  <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                    {lang === "th" ? "เธเธฒเธฃเธเธดเธ”เธเนเธฒเธเธฃเธดเธเธฒเธฃ" : "Billing"}
                  </span>
                  <span className="mt-0.5 inline-block rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                    {workOrder.billable
                      ? lang === "th"
                        ? "เธเธดเธ”เธเนเธฒเธเธฃเธดเธเธฒเธฃ (Billable)"
                        : "Billable"
                      : lang === "th"
                        ? "เนเธกเนเธเธดเธ”เธเนเธฒเธเธฃเธดเธเธฒเธฃ"
                        : "Non-billable"}
                  </span>
                </div>

                {jobSystemLabel && (
                  <div>
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                      {lang === "th" ? "เธฃเธฐเธเธเธเธญเธเน€เธฃเธทเธญ" : "Ship System"}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] font-semibold text-ink">{jobSystemLabel}</span>
                  </div>
                )}

                {workNatureLabel && (
                  <div>
                    <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
                      {lang === "th" ? "เธฅเธฑเธเธฉเธ“เธฐเธเธฒเธ" : "Work Nature"}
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
                      {lang === "th" ? "เธเธงเธฒเธกเธเธทเธเธซเธเนเธฒเธเธฒเธ" : "Work Progress"}
                    </span>
                    <span className="font-mono text-[14px] font-bold text-teal-700">
                      {latestProgressUpdate?.progressPercent !== null &&
                      latestProgressUpdate?.progressPercent !== undefined
                        ? `${latestProgressUpdate.progressPercent}%`
                        : "โ€”"}
                    </span>
                    {latestProgressUpdate?.notes && (
                      <span className="truncate text-[12px] text-ink-muted max-w-[320px]">
                        ยท {latestProgressUpdate.notes}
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
                          ? `เธเธฃเธฐเธงเธฑเธ•เธด (${progressUpdates.length})`
                          : `History (${progressUpdates.length})`}
                      </button>
                    )}
                    {(canUpdateWorkOrder || canCreateWorkOrder) && currentUserId && (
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
                        {lang === "th" ? "เธญเธฑเธเน€เธ”เธ• %" : "Update %"}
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

                {progressFormOpen && (canUpdateWorkOrder || canCreateWorkOrder) && currentUserId && (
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
                            ? "เธซเธกเธฒเธขเน€เธซเธ•เธธเธเธงเธฒเธกเธเธทเธเธซเธเนเธฒ (เนเธกเนเธเธฑเธเธเธฑเธ)..."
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
                                  ? `เธเธฑเธเธ—เธถเธเธเธงเธฒเธกเธเธทเธเธซเธเนเธฒ ${progressPercentInput}% เน€เธฃเธตเธขเธเธฃเนเธญเธข`
                                  : `Saved ${progressPercentInput}% progress`,
                              );
                              setProgressFormOpen(false);
                              setProgressNoteInput("");
                            } catch (err) {
                              toast.error(
                                err instanceof ApiError
                                  ? err.message
                                  : lang === "th"
                                    ? "เธเธฑเธเธ—เธถเธเธเธงเธฒเธกเธเธทเธเธซเธเนเธฒเนเธกเนเธชเธณเน€เธฃเนเธ"
                                    : "Failed to save progress",
                              );
                            }
                          }}
                          className="h-8 text-[12px]"
                        >
                          {createWorkProgress.isPending
                            ? lang === "th"
                              ? "เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ..."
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
                        "โ€”";
                      const dateLabel = item.occurredAt
                        ? item.occurredAt.slice(0, 16).replace("T", " ")
                        : "โ€”";
                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-[12px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                              {item.progressPercent !== null ? `${item.progressPercent}%` : "โ€”"}
                            </span>
                            <span className="font-medium text-ink">{author}</span>
                            {item.notes && (
                              <span className="truncate text-ink-muted max-w-[360px]">
                                โ€” {item.notes}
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
                    {lang === "th" ? "เธเธณเธญเธเธดเธเธฒเธขเธเธฒเธ" : "Description"}
                  </label>
                  <p className="mt-1.5 text-[13px] text-ink-muted whitespace-pre-wrap leading-relaxed">
                    {workOrder.description || (lang === "th" ? "เนเธกเนเธกเธตเธเธณเธญเธเธดเธเธฒเธขเน€เธเธดเนเธกเน€เธ•เธดเธก" : "No description provided.")}
                  </p>
                </div>

                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    {t.common.notes}
                  </label>
                  <p className="mt-1.5 text-[13px] text-ink-muted whitespace-pre-wrap leading-relaxed">
                    {workOrder.notes || (lang === "th" ? "เนเธกเนเธกเธตเธซเธกเธฒเธขเน€เธซเธ•เธธ" : "No notes.")}
                  </p>
                </div>
              </div>
            </div>

            {/* Live Work Sessions (hr.work_sessions โ€” Check-in / Check-out from Mobile App) */}
            <div className="rounded-xl border border-line/90 bg-surface/95 p-6 shadow-[0_2px_12px_rgba(11,27,51,0.045)]">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h3 className="font-display text-[16px] font-semibold text-ink">
                    {lang === "th" ? "เธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเธฅเธเน€เธงเธฅเธฒเธ—เธณเธเธฒเธเธเธฃเธดเธ (Work Sessions)" : "Work Sessions (Check-In / Check-Out)"}
                  </h3>
                  <p className="text-[12px] text-ink-muted">
                    {lang === "th"
                      ? "เธ”เธถเธเธ•เธฃเธเธเธฒเธเธ•เธฒเธฃเธฒเธ hr.work_sessions โ€” เนเธชเธ”เธเธฃเธญเธเธเธฒเธฃเน€เธเนเธฒ-เธญเธญเธเธเธฒเธเธเธฃเธดเธเธเธญเธเธเนเธฒเธเธเธฒเธเนเธญเธ"
                      : "Live records from hr.work_sessions โ€” technician check-in and check-out history"}
                  </p>
                </div>
                <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                  {workSessions.length} {lang === "th" ? "เธฃเธญเธ" : "sessions"}
                </span>
              </div>

              {workSessions.length === 0 ? (
                <div className="rounded-(--radius-md) border border-dashed border-line bg-chrome/30 py-8 text-center text-[13px] text-ink-muted">
                  {lang === "th" ? "เธขเธฑเธเนเธกเนเธกเธตเธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเน€เธเนเธเธญเธดเธเธ—เธณเธเธฒเธเนเธเนเธเธชเธฑเนเธเธเธฒเธเธเธตเน" : "No check-in sessions recorded for this work order yet."}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-line">
                  <table className="w-full text-left text-[13px] min-w-[680px]">
                    <thead className="border-b border-line bg-chrome/60 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <tr>
                        <th className="px-3 py-2.5">Session</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เธเนเธฒเธ" : "Technician"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เน€เธงเธฅเธฒเน€เธเนเธฒ (Check In)" : "Check In"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เน€เธงเธฅเธฒเธญเธญเธ (Check Out)" : "Check Out"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เธฃเธฐเธขเธฐเน€เธงเธฅเธฒ" : "Duration"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เธชเธ–เธฒเธเธฐ" : "Session Status"}</th>
                        <th className="px-3 py-2.5">{lang === "th" ? "เธฃเธฒเธขเธเธฒเธ" : "Report"}</th>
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
                              ? "เธเนเธฒเธเน€เธ—เธเธเธดเธ"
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
                        const checkInGpsUrl = getSessionGpsLink(ws.checkInLatitude, ws.checkInLongitude, ws.notes);
                        const checkOutGpsUrl = getSessionGpsLink(ws.checkOutLatitude, ws.checkOutLongitude);
                        const isAutoCheckout = ws.checkoutType?.trim().toLowerCase() === "auto";
                        return (
                          <tr key={ws.id} className="hover:bg-chrome/40">
                            <td className="px-3 py-2.5 font-mono font-semibold text-ink">Session {idx + 1}</td>
                            <td className="px-3 py-2.5 font-medium text-ink">{techName}</td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-ink-muted">
                              <div>{formatSubmittedAt(ws.checkInAt)}</div>
                              {checkInGpsUrl && (
                                <a
                                  href={checkInGpsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-teal-700 hover:underline"
                                >
                                  <MapPin className="h-3 w-3" />
                                  <span>GPS</span>
                                </a>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-ink-muted">
                              <div>{ws.checkOutAt ? formatSubmittedAt(ws.checkOutAt) : "โ€”"}</div>
                              {checkOutGpsUrl && (
                                <a
                                  href={checkOutGpsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-0.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-teal-700 hover:underline"
                                >
                                  <MapPin className="h-3 w-3" />
                                  <span>GPS</span>
                                </a>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-[12px] text-ink">
                              {durationHrs !== null ? `${durationHrs}h` : "โ€”"}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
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
                                {isAutoCheckout && (
                                  <span
                                    title={
                                      lang === "th"
                                        ? "เธฃเธฐเธเธเน€เธเนเธเน€เธญเธฒเธ•เนเนเธซเนเธญเธฑเธ•เนเธเธกเธฑเธ•เธด"
                                        : "Auto checked out by system"
                                    }
                                    className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                                  >
                                    Auto
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              {linkedReport ? (
                                <Link
                                  to={`/reports/${linkedReport.id}`}
                                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-teal-700 hover:underline"
                                >
                                  {lang === "th" ? "เธ”เธนเธฃเธฒเธขเธเธฒเธ โ’" : "View Report โ’"}
                                </Link>
                              ) : (
                                <span className="text-[12px] text-ink-faint">โ€”</span>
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
            <WarehouseRequisitionPanel
              workOrderNumber={workOrder.number}
              defaultNote={`${workOrder.number} ยท ${workOrder.title}`}
              assignedTechnicians={assignedTechnicianNames}
            />
        )}

        {/* TAB 4: QC INSPECTIONS & REPORTS */}
        {activeTab === "qc" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-line pb-3">
              <div>
                <h3 className="font-display text-[20px] font-bold text-ink flex items-center gap-2">
                  <Award className="h-5 w-5 text-accent" />
                  <span>{lang === "th" ? "เธฃเธฒเธขเธเธฒเธเธเธฒเธฃเธเธเธดเธเธฑเธ•เธดเธเธฒเธเธเนเธฒเธ (Field Reports)" : "Technician Field Reports"}</span>
                </h3>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {lang === "th"
                    ? "เธ•เธฃเธงเธเธชเธญเธเธฃเธฒเธขเธเธฒเธ เธฃเธนเธเธ–เนเธฒเธขเธซเธเนเธฒเธเธฒเธ เนเธเธฅเน PDF เนเธฅเธฐเธญเธเธธเธกเธฑเธ•เธดเธซเธฃเธทเธญเธชเนเธเธเธฅเธฑเธเนเธเนเนเธเนเธ”เนเธ—เธฑเธเธ—เธต"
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
                    toast.success(lang === "th" ? "เธ•เธฃเธงเธเธชเธญเธเธเนเธญเธกเธนเธฅเธฃเธฒเธขเธเธฒเธเธเธฒเธเนเธญเธเธเนเธฒเธเธฅเนเธฒเธชเธธเธ”เนเธฅเนเธง" : "Checked for latest technician reports");
                  }}
                  className="gap-1.5 text-[12px] h-8 border border-line"
                  disabled={isFetchingReports}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5 text-accent", isFetchingReports && "animate-spin")} />
                  <span>{lang === "th" ? "เธฃเธตเน€เธเธฃเธเธ•เธฃเธงเธเธชเธญเธเธฃเธฒเธขเธเธฒเธ" : "Check for Reports"}</span>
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
                      ? `เธฃเธฒเธขเธเธฒเธเธเธฒเธฃเธเธเธดเธเธฑเธ•เธดเธเธฒเธเธเนเธฒเธเธฃเธฒเธขเธเธธเธเธเธฅ (${techAssignmentSlots.length} เธ—เนเธฒเธ) - เธชเนเธเธเธฒเธเนเธญเธเธกเธทเธญเธ–เธทเธญ`
                      : `Individual Technician Field Reports (${techAssignmentSlots.length} crew members)`}
                  </span>
                </span>
                <span className="text-[11px] text-ink-muted">
                  {lang === "th" ? "เธเนเธฒเธเนเธ•เนเธฅเธฐเธเธเธกเธตเธฃเธฒเธขเธเธฒเธเธเธฅเนเธฅเธฐเนเธเธฅเน PDF เธเธฃเธฐเธเธณเธ•เธฑเธง" : "Each technician submits their own report & PDF"}
                </span>
              </div>
            )}

            {/* Filter Toolbar & Clean Report Cards */}
            {(() => {
              const submittedSlots = techAssignmentSlots.filter((s) => Boolean(s.report));
              const pendingSlots = techAssignmentSlots.filter((s) => !s.report);
              const visibleSlots =
                reportFilter === "submitted"
                  ? submittedSlots
                  : reportFilter === "pending"
                    ? pendingSlots
                    : techAssignmentSlots;

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3.5 py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { id: "all", labelTh: `เธ—เธฑเนเธเธซเธกเธ” (${techAssignmentSlots.length})`, labelEn: `All (${techAssignmentSlots.length})` },
                          { id: "submitted", labelTh: `เธชเนเธเนเธฅเนเธง (${submittedSlots.length})`, labelEn: `Submitted (${submittedSlots.length})` },
                          { id: "pending", labelTh: `เธฃเธญเธชเนเธ (${pendingSlots.length})`, labelEn: `Pending (${pendingSlots.length})` },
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
                  </div>

                  {visibleSlots.length === 0 ? (
                    <div className="rounded-[10px] border border-dashed border-line bg-surface p-8 text-center text-[13px] text-ink-muted">
                      {lang === "th" ? "เนเธกเนเธกเธตเธฃเธฒเธขเธเธฒเธฃเนเธเธซเธกเธงเธ”เธเธตเน" : "No reports in this filter."}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {visibleSlots.map((slot) => {
                        const report = slot.report;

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
                                    {slot.date ? `${formatDateOnly(slot.date)} ยท ` : ""}
                                    {slot.startTime} - {slot.endTime} ({slot.hours}h) ยท {slot.location}
                                  </div>
                                </div>
                              </div>

                              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B45309] shrink-0">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                                {lang === "th" ? "เธฃเธญเธเนเธฒเธเธชเนเธเธฃเธฒเธขเธเธฒเธ" : "Awaiting Report"}
                              </span>
                            </div>
                          );
                        }

                        const parsed = parseTechnicianReportDescription(report.workDescription);
                        const summaryText =
                          parsed.summary ||
                          report.findings ||
                          (lang === "th" ? "เนเธกเนเธกเธตเธเธฑเธเธ—เธถเธเธเนเธญเธ•เธฃเธงเธเธเธเน€เธเธดเนเธกเน€เธ•เธดเธก" : "No additional findings recorded");
                        const issuesText = parsed.issues;
                        const lateMinutes = parsed.lateMinutes ?? report.lateMinutes ?? null;
                        const reportSession = report.workSessionId
                          ? workSessions.find((session) => session.id.toLowerCase() === report.workSessionId?.toLowerCase())
                          : undefined;
                        const photos = mergeReportAndSessionPhotos(report.photoUrls, reportSession);
                        const checkoutStatus = (
                          report.jobStatusAtCheckout ||
                          reportSession?.jobStatusAtCheckout ||
                          ""
                        ).trim();
                        const checkoutStatusLabel =
                          isWorkSessionsLoading && report.workSessionId
                            ? lang === "th" ? "เธเธณเธฅเธฑเธเนเธซเธฅเธ”เธชเธ–เธฒเธเธฐเธเธฐโ€ฆ" : "Loading session statusโ€ฆ"
                            : checkoutStatus === "in_progress"
                              ? lang === "th" ? "เธ•เธญเธเธเธเธเธฐ: เธขเธฑเธเธ—เธณเธ•เนเธญ" : "At checkout: In progress"
                              : checkoutStatus === "completed"
                                ? lang === "th" ? "เธ•เธญเธเธเธเธเธฐ: เน€เธชเธฃเนเธเนเธฅเนเธง" : "At checkout: Completed"
                                : lang === "th" ? "เธชเธ–เธฒเธเธฐเธ•เธญเธเธเธเธเธฐ: เนเธกเนเธฃเธฐเธเธธ" : "At checkout: Unspecified";

                        const createdMs = report.createdAt ? new Date(report.createdAt).getTime() : NaN;
                        const updatedMs = report.updatedAt ? new Date(report.updatedAt).getTime() : NaN;
                        const isRevised =
                          Number.isFinite(createdMs) &&
                          Number.isFinite(updatedMs) &&
                          updatedMs - createdMs > 60_000;

                        const statusBadge =
                          report.status === "approved" || report.status === "invoiced"
                            ? {
                                label: lang === "th" ? "เธญเธเธธเธกเธฑเธ•เธดเนเธฅเนเธง" : "Approved",
                                cls: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]",
                                dot: "bg-[#10B981]",
                              }
                            : report.status === "draft"
                              ? {
                                  label: lang === "th" ? "เธชเนเธเธเธฅเธฑเธเนเธเนเนเธ" : "Revision Required",
                                  cls: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
                                  dot: "bg-[#F59E0B]",
                                }
                              : isRevised
                                ? {
                                    label: lang === "th" ? "เธชเนเธเนเธเนเนเธซเธกเน ยท เธฃเธญเธ•เธฃเธงเธ" : "Resubmitted",
                                    cls: "border-indigo-200 bg-indigo-50 text-indigo-800",
                                    dot: "bg-indigo-500",
                                  }
                                : {
                                    label: lang === "th" ? "เธฃเธญเธ•เธฃเธงเธเธญเธเธธเธกเธฑเธ•เธด" : "Pending Review",
                                    cls: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
                                    dot: "bg-[#3B82F6]",
                                  };

                        return (
                          <Link
                            key={slot.key}
                            to={`/reports/${report.id}`}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[10px] border border-line bg-surface px-4 py-3.5 shadow-[0_1px_2px_0_rgba(11,31,58,0.05)] transition-colors duration-150 hover:border-accent/50 hover:bg-accent-tint/20"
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
                                  {lateMinutes !== null && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-semibold text-[#B91C1C]">
                                      <Clock className="h-3 w-3" />+{lateMinutes}m
                                    </span>
                                  )}
                                  {issuesText && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-semibold text-[#B45309]">
                                      <AlertTriangle className="h-3 w-3" />
                                      {lang === "th" ? "เธเธเธเธฑเธเธซเธฒ" : "Issues"}
                                    </span>
                                  )}
                                  {photos.length > 0 && (
                                    <span className="rounded bg-chrome px-1.5 py-0.5 text-[10.5px] font-medium text-ink-muted">
                                      {photos.length} {lang === "th" ? "เธฃเธนเธ" : "photos"}
                                    </span>
                                  )}
                                  {report.pdfUrl && (
                                    <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700">
                                      PDF
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-[12.5px] text-ink-muted line-clamp-1">
                                  {summaryText}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                              <span className="inline-flex items-center gap-1 rounded-[5px] border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11.5px] font-semibold text-teal-800">
                                <span>{lang === "th" ? "เน€เธเธดเธ”เธ”เธน" : "Open"}</span>
                                <ExternalLink className="h-3 w-3" />
                              </span>
                            </div>
                          </Link>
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
        workOrderPriority={priorityMeta.priority}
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

      <ConfirmDialog
        open={confirmState !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmState(null);
        }}
        title={confirmState?.title ?? ""}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel ?? (lang === "th" ? "เธขเธทเธเธขเธฑเธ" : "Confirm")}
        cancelLabel={t.common.cancel}
        tone={confirmState?.tone ?? "danger"}
        loading={updateWorkOrder.isPending}
        onConfirm={async () => {
          if (confirmState) await confirmState.onConfirm();
        }}
      />
    </div>
  );
}
