import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Fingerprint,
  Lightbulb,
  MapPin,
  Printer,
  RotateCcw,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { AuthenticatedImage } from "@/components/AuthenticatedImage.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { openAuthenticatedFile } from "@/lib/authenticated-file.ts";
import { openFieldReportPrint } from "@/lib/export-field-report.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import {
  deriveReportWorkType,
  parseTechnicianReportDescription,
  useDeleteTechnicianReport,
  useReviewTechnicianReport,
  useTechnicianReport,
} from "@/api/project-qc.ts";
import { useUpdateDispatch } from "@/api/technician-dispatches.ts";
import { cn } from "@/lib/utils.ts";

function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function FieldReportDetailPage() {
  const { reportId = "" } = useParams();
  const navigate = useNavigate();
  const { lang } = useLanguage();
  const { hasPermission } = useCurrentUser();

  const canReviewReport = hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_UPDATE);
  const canDeleteReport = hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_DELETE);
  const canUpdateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_UPDATE);

  const { data: report, isLoading, isError, refetch } = useTechnicianReport(reportId);
  const { workOrders, dispatches, teamMembers, workSessions } = useOperationsOverview();

  const reviewReport = useReviewTechnicianReport();
  const deleteReport = useDeleteTechnicianReport();
  const updateDispatch = useUpdateDispatch();

  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [revisionNote, setRevisionNote] = useState("");

  const matchedDispatch = useMemo(() => {
    if (!report) return undefined;
    if (report.scheduledJobId) {
      const bySj = dispatches.find(
        (d) =>
          d.scheduledJobId &&
          d.scheduledJobId.toLowerCase() === report.scheduledJobId!.toLowerCase(),
      );
      if (bySj) return bySj;
    }
    if (!report.workOrderId || !report.technicianId) return undefined;
    const candidates = dispatches.filter(
      (d) => d.workOrderId === report.workOrderId && d.technicianId === report.technicianId,
    );
    return candidates.length === 1 ? candidates[0] : undefined;
  }, [report, dispatches]);

  const matchedSession = useMemo(() => {
    if (!report?.workSessionId) return undefined;
    return workSessions.find(
      (s) => s.id.toLowerCase() === report.workSessionId!.toLowerCase(),
    );
  }, [report, workSessions]);

  const matchedWorkOrder = useMemo(() => {
    if (!report) return undefined;
    const targetWoId =
      report.workOrderId || matchedDispatch?.workOrderId || matchedSession?.workOrderId;
    if (targetWoId) {
      const byId = workOrders.find((w) => w.id === targetWoId);
      if (byId) return byId;
    }
    const cleanJobCode = (report.jobCode ?? "").trim().toUpperCase();
    if (cleanJobCode) {
      const byCode = workOrders.find((w) => {
        const num = (w.number ?? "").trim().toUpperCase();
        return Boolean(num) && (cleanJobCode === num || cleanJobCode.startsWith(`${num}-`));
      });
      if (byCode) return byCode;
    }
    return undefined;
  }, [report, matchedDispatch, matchedSession, workOrders]);

  const technicianName = useMemo(() => {
    if (!report) return "—";
    if (report.technicianId) {
      const member = teamMembers.find((m) => m.id === report.technicianId);
      if (member?.name) return member.name;
    }
    return report.technicianName || matchedDispatch?.technicianName || "ช่างเทคนิค";
  }, [report, teamMembers, matchedDispatch]);

  const parsed = useMemo(
    () => parseTechnicianReportDescription(report?.workDescription),
    [report?.workDescription],
  );

  const revisionReasonText = useMemo(() => {
    const raw = report?.workDescription ?? "";
    const match = raw.match(/\[ขอแก้ไข\s*\/\s*Revision Required\]\s*([^\n]+)/i);
    return match?.[1]?.trim() || null;
  }, [report?.workDescription]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/reports");
    }
  };

  if (isLoading && !report) {
    return (
      <div className="mx-auto max-w-[960px] px-5 py-8">
        <div className="h-44 animate-pulse rounded-xl bg-chrome" />
      </div>
    );
  }

  if ((isError && !report) || !report) {
    return (
      <div className="mx-auto max-w-[720px] px-5 py-12 text-center space-y-4">
        <AlertTriangle className="mx-auto h-10 w-10 text-rose-600" />
        <p className="text-[15px] font-semibold text-ink">
          {lang === "th" ? "ไม่พบรายงาน หรือโหลดข้อมูลไม่สำเร็จ" : "Report not found or failed to load"}
        </p>
        <div className="flex items-center justify-center gap-2">
          <Button variant="secondary" onClick={handleBack}>
            {lang === "th" ? "ย้อนกลับ" : "Go Back"}
          </Button>
          <Button variant="primary" onClick={() => void refetch()}>
            {lang === "th" ? "ลองอีกครั้ง" : "Try again"}
          </Button>
        </div>
      </div>
    );
  }

  const jobCode = report.jobCode || matchedDispatch?.jobCode || matchedWorkOrder?.number || "—";
  const checkoutProgress = report.jobStatusAtCheckout || matchedSession?.jobStatusAtCheckout || null;
  const createdMs = report.createdAt ? new Date(report.createdAt).getTime() : NaN;
  const updatedMs = report.updatedAt ? new Date(report.updatedAt).getTime() : NaN;
  const isRevised =
    Number.isFinite(createdMs) && Number.isFinite(updatedMs) && updatedMs - createdMs > 60_000;

  const isApproved = report.status === "approved" || report.status === "invoiced";
  const isDraft = report.status === "draft";

  const statusBadge = isApproved
    ? {
        label: lang === "th" ? "อนุมัติแล้ว" : "Approved",
        cls: "border-emerald-300/60 bg-emerald-500/20 text-emerald-200",
      }
    : isDraft
      ? {
          label: lang === "th" ? "รอแก้ไข (Draft)" : "Revision Required",
          cls: "border-amber-300/60 bg-amber-500/20 text-amber-200",
        }
      : isRevised
        ? {
            label: lang === "th" ? "ส่งแก้ใหม่ · รอตรวจ" : "Resubmitted · Pending Review",
            cls: "border-indigo-300/60 bg-indigo-500/20 text-indigo-200",
          }
        : {
            label: lang === "th" ? "รอตรวจอนุมัติ" : "Pending Review",
            cls: "border-sky-300/60 bg-sky-500/20 text-sky-200",
          };

  const woUrl = matchedWorkOrder
    ? `/vessels/${matchedWorkOrder.vesselId}/projects/${matchedWorkOrder.projectId}/work-orders/${matchedWorkOrder.id}?tab=qc`
    : null;

  const photos = report.photoUrls ?? [];

  const backfillFields = {
    ...(!report.rawWorkType && report.reportKind !== "office"
      ? { workType: deriveReportWorkType(matchedWorkOrder?.workNature, matchedWorkOrder?.type) }
      : {}),
    ...(!report.projectId && matchedWorkOrder?.projectId
      ? { projectId: matchedWorkOrder.projectId }
      : {}),
    ...(!report.workOrderId && !report.scheduledJobId && matchedWorkOrder?.id
      ? { workOrderId: matchedWorkOrder.id }
      : {}),
    ...(!report.location && matchedDispatch?.location ? { location: matchedDispatch.location } : {}),
  };

  return (
    <div className="mx-auto max-w-[960px] px-4 py-6 sm:px-6 space-y-5">
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleBack}
          className="cursor-pointer inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-ink hover:bg-chrome transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === "th" ? "ย้อนกลับ" : "Back"}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              try {
                const ok = await openFieldReportPrint({
                  lang,
                  report,
                  technicianName,
                  jobCode,
                  vesselName: matchedWorkOrder?.vesselName,
                  projectName: matchedWorkOrder?.projectName,
                  workOrderNumber: matchedWorkOrder?.number,
                  workOrderTitle: matchedWorkOrder?.title,
                  location: report.location || matchedDispatch?.location,
                  checkoutProgress,
                  statusLabel: statusBadge.label,
                });
                if (!ok) {
                  toast.error(
                    lang === "th"
                      ? "เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาต Pop-up เพื่อพิมพ์รายงาน"
                      : "Pop-up blocked. Please allow pop-ups to print the report.",
                  );
                }
              } finally {
                setExporting(false);
              }
            }}
            className="gap-1.5"
          >
            <Printer className="h-3.5 w-3.5 text-accent" />
            <span>
              {exporting
                ? lang === "th"
                  ? "กำลังเตรียมเอกสาร…"
                  : "Preparing…"
                : lang === "th"
                  ? "ส่งออก PDF / พิมพ์"
                  : "Export PDF / Print"}
            </span>
          </Button>

          {woUrl && matchedWorkOrder && (
            <Link
              to={woUrl}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3 py-1.5 text-[12.5px] font-semibold text-accent hover:bg-accent-tint/40 transition"
            >
              <span>
                #{matchedWorkOrder.number} · {matchedWorkOrder.title}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Header Card */}
      <div className="rounded-xl border border-white/10 bg-[#0B1F3A] p-6 text-white shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-[16px] font-bold text-[#40E0D0] border border-[#40E0D0]/30">
              {technicianName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-[19px] font-bold text-white truncate">
                  {technicianName}
                </h1>
                <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#40E0D0]">
                  {jobCode}
                </span>
                {report.reportNumber && (
                  <span className="font-mono text-[11px] text-white/60">#{report.reportNumber}</span>
                )}
              </div>
              {matchedWorkOrder && (
                <p className="mt-0.5 text-[12.5px] text-white/75 truncate">
                  {matchedWorkOrder.vesselName} · {matchedWorkOrder.projectName} · {matchedWorkOrder.title}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("rounded-full border px-2.5 py-1 text-[11px] font-semibold", statusBadge.cls)}>
              {statusBadge.label}
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85">
              {checkoutProgress === "completed"
                ? lang === "th"
                  ? "ความคืบหน้า: เสร็จแล้ว"
                  : "Work: Completed"
                : checkoutProgress === "in_progress"
                  ? lang === "th"
                    ? "ความคืบหน้า: ยังทำต่อ"
                    : "Work: In Progress"
                  : lang === "th"
                    ? "ความคืบหน้า: ไม่ระบุ"
                    : "Work: Unspecified"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-3 text-[12px] text-white/75">
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Calendar className="h-3.5 w-3.5 text-[#40E0D0]" />
            {matchedDispatch?.date || report.date || "—"}
          </span>
          {matchedDispatch && (
            <span className="inline-flex items-center gap-1.5 font-mono">
              <Clock className="h-3.5 w-3.5 text-[#40E0D0]" />
              {matchedDispatch.startTime}-{matchedDispatch.endTime} ({matchedDispatch.hours}h)
            </span>
          )}
          {matchedDispatch?.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#40E0D0]" />
              {matchedDispatch.location}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-mono uppercase">
            <Wrench className="h-3.5 w-3.5 text-[#40E0D0]" />
            {report.workType || "service"}
          </span>
          <span className="ml-auto font-mono text-[11px] text-white/60">
            {isRevised && report.updatedAt
              ? `${lang === "th" ? "อัปเดตล่าสุด:" : "Updated:"} ${formatDateTime(report.updatedAt)}`
              : `${lang === "th" ? "ส่งเมื่อ:" : "Submitted:"} ${formatDateTime(report.createdAt)}`}
          </span>
        </div>
      </div>

      {/* Revision Banner when Draft */}
      {isDraft && revisionReasonText && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-[13px] text-amber-950">
          <RotateCcw className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">
              {lang === "th" ? "เหตุผลที่ส่งกลับแก้ไข:" : "Revision Requested:"}{" "}
            </span>
            <span>{revisionReasonText}</span>
          </div>
        </div>
      )}

      {/* Main Content Card */}
      <div className="rounded-xl border border-line bg-surface p-6 shadow-2xs space-y-5">
        {matchedDispatch?.taskDescription && (
          <div className="rounded-lg border border-accent/25 bg-accent-tint/25 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-accent mb-1">
              {lang === "th" ? "คำสั่งงานที่ได้รับมอบหมาย" : "Assigned Task Instructions"}
            </div>
            <p className="text-[13px] text-ink leading-relaxed whitespace-pre-wrap">
              {matchedDispatch.taskDescription}
            </p>
          </div>
        )}

        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1.5">
            {lang === "th" ? "สรุปผลการปฏิบัติงาน" : "Work Summary"}
          </div>
          <div className="rounded-lg border border-line bg-canvas/60 p-4 text-[14px] text-ink leading-relaxed whitespace-pre-wrap">
            {parsed.summary || report.workDescription || "—"}
          </div>
        </div>

        {(parsed.issues || parsed.recommendations) && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {parsed.issues && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-[13px] text-amber-950">
                <div className="font-bold text-amber-900 flex items-center gap-1.5 mb-1">
                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                  <span>{lang === "th" ? "ปัญหา / อุปสรรคที่พบ" : "Issues Encountered"}</span>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{parsed.issues}</p>
              </div>
            )}
            {parsed.recommendations && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3.5 text-[13px] text-sky-950">
                <div className="font-bold text-sky-900 flex items-center gap-1.5 mb-1">
                  <Lightbulb className="h-4 w-4 text-sky-700" />
                  <span>{lang === "th" ? "ข้อเสนอแนะจากช่าง" : "Recommendations"}</span>
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{parsed.recommendations}</p>
              </div>
            )}
          </div>
        )}

        {/* Site Photos */}
        {photos.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              <Camera className="h-3.5 w-3.5 text-accent" />
              <span>
                {lang === "th" ? `รูปถ่ายหน้างาน (${photos.length})` : `Site Photos (${photos.length})`}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((url, idx) => (
                <button
                  key={`${report.id}-photo-${idx}`}
                  type="button"
                  onClick={() => setPreviewPhotoUrl(url)}
                  className="cursor-pointer group relative aspect-4/3 overflow-hidden rounded-lg border border-line bg-chrome"
                >
                  <AuthenticatedImage
                    src={url}
                    alt={`Report photo ${idx + 1}`}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* PDF Attachment */}
        {report.pdfUrl && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-line bg-canvas p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 items-center justify-center rounded-md bg-rose-600 text-white font-bold text-[11px] shrink-0">
                PDF
              </div>
              <div className="min-w-0">
                <div className="truncate font-semibold text-[13px] text-ink">
                  {report.pdfFileName || `Technician_Report_${jobCode}.pdf`}
                </div>
                <div className="text-[11px] text-ink-faint">{report.pdfFileSize || "PDF Attachment"}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!report.pdfUrl) return;
                  void openAuthenticatedFile(
                    report.pdfUrl,
                    report.pdfFileName || `Technician_Report_${jobCode}.pdf`,
                    false,
                  ).catch((err) => {
                    toast.error(err instanceof Error ? err.message : "Failed to open PDF");
                  });
                }}
                className="cursor-pointer inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-line-strong bg-surface px-3 text-[12px] font-semibold text-ink hover:bg-chrome transition"
              >
                <ExternalLink className="h-3.5 w-3.5 text-ink-muted" />
                <span>{lang === "th" ? "เปิดดู" : "View"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!report.pdfUrl) return;
                  void openAuthenticatedFile(
                    report.pdfUrl,
                    report.pdfFileName || `Technician_Report_${jobCode}.pdf`,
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
          <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-[12.5px] text-emerald-900">
            <Fingerprint className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              <strong>
                {lang === "th"
                  ? `ลงนามรับมอบงานโดย: ${report.customerName || "ตัวแทนเรือ"}`
                  : `Signed off by: ${report.customerName || "Vessel Representative"}`}
              </strong>{" "}
              {report.customerSignature}
            </span>
          </div>
        )}

        {/* Action Bar */}
        {(canReviewReport || canDeleteReport) && (
          <div className="border-t border-line pt-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                {canDeleteReport && (
                  <ConfirmPopover
                    trigger={
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={deleteReport.isPending}
                        className="gap-1.5 text-ink-faint hover:bg-danger-tint hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{lang === "th" ? "ลบรายงาน" : "Delete"}</span>
                      </Button>
                    }
                    title={lang === "th" ? "ยืนยันการลบรายงาน?" : "Delete this report?"}
                    description={
                      lang === "th"
                        ? `ต้องการลบรายงานของ ${technicianName} ออกจากฐานข้อมูลใช่หรือไม่?`
                        : `Permanently delete this report by ${technicianName}?`
                    }
                    loading={deleteReport.isPending}
                    onConfirm={async () => {
                      try {
                        await deleteReport.mutateAsync(report.id);
                        toast.success(lang === "th" ? "ลบรายงานเรียบร้อยแล้ว" : "Report deleted");
                        handleBack();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Failed to delete report");
                      }
                    }}
                  />
                )}
              </div>

              {canReviewReport && (
                <div className="flex flex-wrap items-center gap-2">
                  {report.status !== "draft" && report.status !== "invoiced" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={reviewReport.isPending}
                      onClick={() => {
                        setRevisionOpen((v) => !v);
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
                            ...backfillFields,
                          });
                          if (
                            matchedDispatch &&
                            canUpdateDispatch &&
                            matchedDispatch.status !== "completed"
                          ) {
                            await updateDispatch
                              .mutateAsync({
                                id: matchedDispatch.id,
                                status: "completed",
                              })
                              .catch(() => undefined);
                          }
                          toast.success(lang === "th" ? "อนุมัติรายงานเรียบร้อย" : "Report approved");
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

            {revisionOpen && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-2.5">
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
                      setRevisionOpen(false);
                      setRevisionNote("");
                    }}
                  >
                    {lang === "th" ? "ยกเลิก" : "Cancel"}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={reviewReport.isPending || !revisionNote.trim()}
                    onClick={async () => {
                      if (!revisionNote.trim()) {
                        toast.error(
                          lang === "th" ? "กรุณาระบุสิ่งที่ต้องการให้ช่างแก้ไข" : "Please enter a revision reason",
                        );
                        return;
                      }
                      try {
                        await reviewReport.mutateAsync({
                          id: report.id,
                          status: "draft",
                          revisionNote,
                          currentDescription: report.workDescription,
                          ...backfillFields,
                        });
                        if (
                          matchedDispatch &&
                          canUpdateDispatch &&
                          matchedDispatch.status !== "in_progress"
                        ) {
                          await updateDispatch
                            .mutateAsync({
                              id: matchedDispatch.id,
                              status: "in_progress",
                            })
                            .catch(() => undefined);
                        }
                        toast.success(
                          lang === "th" ? "ส่งรายงานกลับให้ช่างแก้ไขแล้ว" : "Returned report for revision",
                        );
                        setRevisionOpen(false);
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
        )}
      </div>

      {/* Photo Lightbox */}
      {previewPhotoUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewPhotoUrl(null)}
        >
          <button
            type="button"
            onClick={() => setPreviewPhotoUrl(null)}
            className="cursor-pointer absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
          <AuthenticatedImage
            src={previewPhotoUrl}
            alt="Full preview"
            className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
            fallbackClassName="rounded-lg bg-surface p-6 text-ink"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
