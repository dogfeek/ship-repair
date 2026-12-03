import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  FileText,
  RefreshCw,
  AlertTriangle,
  Clock,
  Camera,
  Lightbulb,
  ArrowRight,
  CheckCircle2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { Panel } from "@/components/ui/Panel.tsx";
import { FilterToolbar } from "@/components/ui/FilterToolbar.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { AuthenticatedImage } from "@/components/AuthenticatedImage.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { Select, SelectOption } from "@/components/ui/Select.tsx";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { useOperationsOverview } from "@/api/operations-overview.ts";
import { deriveReportWorkType, useDeleteTechnicianReport, useReviewTechnicianReport } from "@/api/project-qc.ts";
import { useUpdateDispatch } from "@/api/technician-dispatches.ts";
import { cn } from "@/lib/utils.ts";

type QuickFilter = "all" | "pending" | "approved" | "issues" | "late" | "photos";

function formatSubmittedAt(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function FieldReportsPage() {
  const { lang } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canReviewReport = hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_UPDATE);
  const canDeleteReport = hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_DELETE);
  const canUpdateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_UPDATE);
  const {
    reports,
    dispatches,
    teamMembers,
    isReportsLoading: isLoading,
    isReportsFetching: isFetching,
    isReportsError: isError,
    refetchAll,
  } = useOperationsOverview();
  const reviewReport = useReviewTechnicianReport();
  const deleteReport = useDeleteTechnicianReport();
  const updateDispatch = useUpdateDispatch();

  const findMatchedDispatch = (rep: (typeof reports)[number]) => {
    if (rep.scheduledJobId) {
      const bySj = dispatches.find(
        (d) =>
          d.scheduledJobId &&
          d.scheduledJobId.toLowerCase() === rep.scheduledJobId!.toLowerCase(),
      );
      if (bySj) return bySj;
    }
    if (!rep.workOrderId || !rep.technicianId) return undefined;
    const candidates = dispatches.filter(
      (d) => d.workOrderId === rep.workOrderId && d.technicianId === rep.technicianId,
    );
    return candidates.length === 1 ? candidates[0] : undefined;
  };

  const [search, setSearch] = useState("");
  const [techFilter, setTechFilter] = useState("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState<string | null>(null);
  const [revisionTarget, setRevisionTarget] = useState<{ id: string; desc: string } | null>(null);
  const [revisionNote, setRevisionNote] = useState("");

  const technicianOptions = useMemo(() => {
    const names = new Set<string>();
    for (const m of teamMembers) {
      if (m.isTechnician && m.name) names.add(m.name);
    }
    for (const r of reports) {
      if (r.resolvedTechnicianName) names.add(r.resolvedTechnicianName);
    }
    return Array.from(names).sort();
  }, [teamMembers, reports]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let issues = 0;
    let late = 0;
    let photos = 0;
    for (const r of reports) {
      if (r.status === "submitted") pending++;
      if (r.status === "approved" || r.status === "invoiced") approved++;
      if (r.parsed.issues) issues++;
      if ((r.lateMinutes ?? 0) > 0) late++;
      if ((r.photoUrls?.length ?? 0) > 0) photos++;
    }
    return { all: reports.length, pending, approved, issues, late, photos };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (techFilter !== "all" && r.resolvedTechnicianName !== techFilter) return false;
      if (quickFilter === "pending" && r.status !== "submitted") return false;
      if (quickFilter === "approved" && r.status !== "approved" && r.status !== "invoiced") return false;
      if (quickFilter === "issues" && !r.parsed.issues) return false;
      if (quickFilter === "late" && !(r.lateMinutes && r.lateMinutes > 0)) return false;
      if (quickFilter === "photos" && (!r.photoUrls || r.photoUrls.length === 0)) return false;

      if (!q) return true;
      return (
        (r.resolvedTechnicianName || "").toLowerCase().includes(q) ||
        (r.parsed.summary || "").toLowerCase().includes(q) ||
        (r.parsed.issues || "").toLowerCase().includes(q) ||
        (r.parsed.recommendations || "").toLowerCase().includes(q) ||
        (r.workDescription || "").toLowerCase().includes(q) ||
        (r.jobCode || "").toLowerCase().includes(q) ||
        (r.matchedWorkOrder?.number || "").toLowerCase().includes(q) ||
        (r.matchedWorkOrder?.title || "").toLowerCase().includes(q)
      );
    });
  }, [reports, search, techFilter, quickFilter]);

  const hasActiveFilters = Boolean(search.trim()) || techFilter !== "all" || quickFilter !== "all";
  const resetFilters = () => {
    setSearch("");
    setTechFilter("all");
    setQuickFilter("all");
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <PageHeader
        title={lang === "th" ? "ศูนย์รวมรายงานผลจากแอปช่าง" : "Field Reports Center"}
        description={
          lang === "th"
            ? "ติดตามรายงานผลการปฏิบัติงานจริงจากหน้างาน พร้อมอัปเดตสถานะอัตโนมัติทุก 15 วินาที"
            : "Live field technician reports and site updates · Auto-refreshed every 15 seconds"
        }
        leading={<FileText className="h-5 w-5 text-accent" />}
        className="mb-0"
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => refetchAll()}
            disabled={isFetching}
          >
            <RefreshCw className={cn("h-3.5 w-3.5 text-accent", isFetching && "animate-spin")} />
            <span>{lang === "th" ? "รีเฟรชรายงาน" : "Refresh Reports"}</span>
          </Button>
        }
      />

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => setQuickFilter("all")}
          className={cn(
            "cursor-pointer rounded-(--radius-lg) border p-4 text-left transition-colors",
            quickFilter === "all" ? "border-teal-600 bg-teal-50/60" : "border-line bg-surface hover:bg-chrome/50",
          )}
        >
          <div className="text-[12px] font-semibold text-ink-muted">{lang === "th" ? "รายงานทั้งหมด" : "All Reports"}</div>
          <div className="mt-1 font-mono text-[24px] font-bold text-ink">{counts.all}</div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("pending")}
          className={cn(
            "cursor-pointer rounded-(--radius-lg) border p-4 text-left transition-colors",
            quickFilter === "pending" ? "border-amber-600 bg-amber-50/70" : "border-line bg-surface hover:bg-chrome/50",
          )}
        >
          <div className="text-[12px] font-semibold text-amber-800">{lang === "th" ? "รออนุมัติ" : "Pending"}</div>
          <div className="mt-1 font-mono text-[24px] font-bold text-amber-900">{counts.pending}</div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("approved")}
          className={cn(
            "cursor-pointer rounded-(--radius-lg) border p-4 text-left transition-colors",
            quickFilter === "approved" ? "border-emerald-600 bg-emerald-50/70" : "border-line bg-surface hover:bg-chrome/50",
          )}
        >
          <div className="text-[12px] font-semibold text-emerald-800">{lang === "th" ? "อนุมัติแล้ว" : "Approved"}</div>
          <div className="mt-1 font-mono text-[24px] font-bold text-emerald-900">{counts.approved}</div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("issues")}
          className={cn(
            "cursor-pointer rounded-(--radius-lg) border p-4 text-left transition-colors",
            quickFilter === "issues" ? "border-amber-600 bg-amber-50/70" : "border-line bg-surface hover:bg-chrome/50",
          )}
        >
          <div className="text-[12px] font-semibold text-amber-800 flex items-center gap-1">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{lang === "th" ? "พบปัญหาหน้างาน" : "With Issues"}</span>
          </div>
          <div className="mt-1 font-mono text-[24px] font-bold text-amber-900">{counts.issues}</div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("late")}
          className={cn(
            "cursor-pointer rounded-(--radius-lg) border p-4 text-left transition-colors",
            quickFilter === "late" ? "border-rose-600 bg-rose-50/70" : "border-line bg-surface hover:bg-chrome/50",
          )}
        >
          <div className="text-[12px] font-semibold text-rose-800 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            <span>{lang === "th" ? "ส่งงานช้ากว่ากำหนด" : "Late Submissions"}</span>
          </div>
          <div className="mt-1 font-mono text-[24px] font-bold text-rose-900">{counts.late}</div>
        </button>

        <button
          type="button"
          onClick={() => setQuickFilter("photos")}
          className={cn(
            "cursor-pointer rounded-(--radius-lg) border p-4 text-left transition-colors",
            quickFilter === "photos" ? "border-sky-600 bg-sky-50/70" : "border-line bg-surface hover:bg-chrome/50",
          )}
        >
          <div className="text-[12px] font-semibold text-sky-800 flex items-center gap-1">
            <Camera className="h-3.5 w-3.5" />
            <span>{lang === "th" ? "มีรูปถ่ายประกอบ" : "With Photos"}</span>
          </div>
          <div className="mt-1 font-mono text-[24px] font-bold text-sky-900">{counts.photos}</div>
        </button>
      </div>

      {/* Filters */}
      <FilterToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder={
          lang === "th"
            ? "ค้นหาชื่อช่าง, เลขใบสั่งงาน, ปัญหา, ข้อเสนอแนะ..."
            : "Search technician, work order #, issues, recommendations..."
        }
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
        summary={
          <>
            {lang === "th" ? "แสดง " : "Showing "}
            <span className="font-semibold text-ink">{filteredReports.length}</span>
            {lang === "th" ? " จาก " : " of "}
            <span className="font-semibold text-ink">{reports.length}</span>
            {lang === "th" ? " รายการ" : " reports"}
          </>
        }
        actions={
          <div className="w-full sm:w-56">
            <Select value={techFilter} onValueChange={setTechFilter}>
              <SelectOption value="all">{lang === "th" ? "ช่างทั้งหมด" : "All Technicians"}</SelectOption>
              {technicianOptions.map((name) => (
                <SelectOption key={name} value={name}>
                  {name}
                </SelectOption>
              ))}
            </Select>
          </div>
        }
      />

      {/* Reports List */}
      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Panel key={i} className="p-5 animate-pulse space-y-3">
              <div className="flex items-center justify-between">
                <div className="h-4 w-44 rounded bg-line/60" />
                <div className="h-5 w-24 rounded-full bg-line/60" />
              </div>
              <div className="h-3.5 w-3/4 rounded bg-line/50" />
              <div className="h-3.5 w-1/2 rounded bg-line/40" />
            </Panel>
          ))}
        </div>
      ) : isError && reports.length === 0 ? (
        <Panel>
          <EmptyState
            icon={AlertTriangle}
            title={lang === "th" ? "โหลดรายงานไม่สำเร็จ" : "Could not load reports"}
            description={lang === "th" ? "ตรวจการเชื่อมต่อแล้วลองใหม่อีกครั้ง" : "Check the connection and try again."}
            action={
              <Button size="sm" variant="secondary" onClick={() => refetchAll()}>
                {lang === "th" ? "ลองอีกครั้ง" : "Try again"}
              </Button>
            }
          />
        </Panel>
      ) : filteredReports.length === 0 ? (
        <Panel>
          <EmptyState
            icon={FileText}
            title={lang === "th" ? "ไม่พบรายงานที่ตรงกับเงื่อนไข" : "No matching field reports"}
            description={
              hasActiveFilters
                ? lang === "th"
                  ? "ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองเพื่อดูรายงานทั้งหมด"
                  : "Try adjusting your search or resetting active filters."
                : undefined
            }
            action={
              hasActiveFilters ? (
                <Button size="sm" variant="secondary" onClick={resetFilters}>
                  {lang === "th" ? "ล้างตัวกรอง" : "Reset filters"}
                </Button>
              ) : undefined
            }
          />
        </Panel>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((rep) => {
            const matchedDispatch = findMatchedDispatch(rep);
            const displayJobCode = rep.jobCode || matchedDispatch?.jobCode || null;
            const createdMs = rep.createdAt ? new Date(rep.createdAt).getTime() : NaN;
            const updatedMs = rep.updatedAt ? new Date(rep.updatedAt).getTime() : NaN;
            const isRevised =
              Number.isFinite(createdMs) &&
              Number.isFinite(updatedMs) &&
              updatedMs - createdMs > 60_000;

            return (
              <div key={rep.id} className="rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-[15px] text-ink">{rep.resolvedTechnicianName}</span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                        rep.status === "approved" || rep.status === "invoiced"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : rep.status === "draft"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : isRevised
                              ? "border-indigo-200 bg-indigo-50 text-indigo-800"
                              : "border-sky-200 bg-sky-50 text-sky-800",
                      )}
                    >
                      {rep.status === "approved" || rep.status === "invoiced"
                        ? lang === "th"
                          ? "อนุมัติแล้ว"
                          : "Approved"
                        : rep.status === "draft"
                          ? lang === "th"
                            ? "รอแก้ไข (Draft)"
                            : "Revision Required"
                          : isRevised
                            ? lang === "th"
                              ? "ส่งแก้ใหม่ · รอตรวจ"
                              : "Resubmitted · Pending Review"
                            : lang === "th"
                              ? "รอตรวจอนุมัติ"
                              : "Pending Review"}
                    </span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                        rep.jobStatusAtCheckout === "completed"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : rep.jobStatusAtCheckout === "in_progress"
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-slate-200 bg-slate-50 text-slate-600",
                      )}
                      title={lang === "th" ? "สถานะความคืบหน้าของงานที่ช่างเลือกตอนจบกะ" : "Job progress selected at checkout"}
                    >
                      {rep.jobStatusAtCheckout === "completed"
                        ? lang === "th"
                          ? "ความคืบหน้า: เสร็จแล้ว"
                          : "Work: Completed"
                        : rep.jobStatusAtCheckout === "in_progress"
                          ? lang === "th"
                            ? "ความคืบหน้า: ยังทำต่อ"
                            : "Work: In progress"
                          : lang === "th"
                            ? "ความคืบหน้า: ไม่ระบุ"
                            : "Work: Unspecified"}
                    </span>
                    {rep.currentJobStatus && rep.currentJobStatus !== rep.jobStatusAtCheckout && (
                      <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-medium text-ink-muted">
                        {lang === "th" ? "สถานะกะล่าสุด: " : "Latest shift: "}
                        {rep.currentJobStatus}
                      </span>
                    )}
                    <span className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                      {rep.workType || "service"}
                    </span>
                    {displayJobCode && (
                      <span className="rounded bg-teal-50 border border-teal-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                        {displayJobCode}
                      </span>
                    )}
                    {rep.lateMinutes && rep.lateMinutes > 0 && (
                      <span className="rounded bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                        {lang === "th" ? `ส่งช้า ${rep.lateMinutes} นาที` : `Late ${rep.lateMinutes} mins`}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[12px] text-ink-muted font-mono">
                    <span
                      title={
                        isRevised && rep.createdAt
                          ? `${lang === "th" ? "ส่งครั้งแรก:" : "Created:"} ${formatSubmittedAt(rep.createdAt)}`
                          : undefined
                      }
                    >
                      {isRevised && rep.updatedAt
                        ? `${lang === "th" ? "อัปเดต:" : "Updated:"} ${formatSubmittedAt(rep.updatedAt)}`
                        : formatSubmittedAt(rep.createdAt)}
                    </span>
                    {rep.matchedWorkOrder && (
                      <Link
                        to={`/vessels/${rep.matchedWorkOrder.vesselId}/projects/${rep.matchedWorkOrder.projectId}/work-orders/${rep.matchedWorkOrder.id}?tab=qc`}
                        className="inline-flex items-center gap-1 font-sans font-semibold text-ink-muted hover:text-ink hover:underline"
                      >
                        <span>#{rep.matchedWorkOrder.number}</span>
                      </Link>
                    )}
                    <Link
                      to={`/reports/${rep.id}`}
                      className="inline-flex items-center gap-1 rounded-[5px] border border-teal-200 bg-teal-50 px-2 py-0.5 font-sans font-semibold text-teal-800 hover:bg-teal-100 transition"
                    >
                      <span>{lang === "th" ? "เปิดดู" : "Open"}</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>

                {rep.matchedWorkOrder && (
                  <div className="text-[12.5px] text-ink-muted">
                    🚢 <strong className="text-ink">{rep.matchedWorkOrder.vesselName}</strong> · {rep.matchedWorkOrder.projectName} ·{" "}
                    {rep.matchedWorkOrder.title}
                    {matchedDispatch?.date && (
                      <span className="ml-1.5 font-mono text-[11.5px] text-ink-faint">
                        · {matchedDispatch.date} {matchedDispatch.startTime}-{matchedDispatch.endTime}
                      </span>
                    )}
                  </div>
                )}

              <div className="rounded-(--radius-md) border border-line bg-chrome/40 px-3.5 py-2.5 text-[13.5px] text-ink leading-relaxed whitespace-pre-wrap">
                {rep.parsed.summary || rep.workDescription}
              </div>

              {(rep.parsed.issues || rep.parsed.recommendations) && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {rep.parsed.issues && (
                    <div className="rounded-(--radius-md) border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-950">
                      <div className="font-bold text-amber-900 flex items-center gap-1.5 mb-1">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                        <span>{lang === "th" ? "ปัญหา / อุปสรรคที่พบ" : "Issues Encountered"}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{rep.parsed.issues}</p>
                    </div>
                  )}
                  {rep.parsed.recommendations && (
                    <div className="rounded-(--radius-md) border border-sky-200 bg-sky-50 p-3 text-[12.5px] text-sky-950">
                      <div className="font-bold text-sky-900 flex items-center gap-1.5 mb-1">
                        <Lightbulb className="h-3.5 w-3.5 text-sky-700" />
                        <span>{lang === "th" ? "ข้อเสนอแนะจากช่าง" : "Recommendations"}</span>
                      </div>
                      <p className="whitespace-pre-wrap">{rep.parsed.recommendations}</p>
                    </div>
                  )}
                </div>
              )}

              {rep.photoUrls && rep.photoUrls.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rep.photoUrls.map((url, idx) => (
                    <button
                      key={`${rep.id}-photo-${idx}`}
                      type="button"
                      onClick={() => setPreviewPhotoUrl(url)}
                      className="cursor-pointer group relative h-20 w-24 overflow-hidden rounded-(--radius-md) border border-line bg-chrome"
                    >
                      <AuthenticatedImage
                        src={url}
                        alt={`Report photo ${idx + 1}`}
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              )}

              {(canReviewReport || canDeleteReport) && (
                <div className="pt-2 border-t border-line/60 flex flex-col gap-2">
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
                              ? `ต้องการลบรายงานของ ${rep.resolvedTechnicianName} ออกจากฐานข้อมูลใช่หรือไม่?`
                              : `Permanently delete this report by ${rep.resolvedTechnicianName}?`
                          }
                          loading={deleteReport.isPending}
                          onConfirm={async () => {
                            try {
                              await deleteReport.mutateAsync(rep.id);
                              toast.success(lang === "th" ? "ลบรายงานเรียบร้อยแล้ว" : "Report deleted");
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Failed to delete report");
                            }
                          }}
                        />
                      )}
                    </div>

                    {canReviewReport && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {rep.status !== "approved" && rep.status !== "invoiced" && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={reviewReport.isPending}
                            onClick={async () => {
                              try {
                                await reviewReport.mutateAsync({
                                  id: rep.id,
                                  status: "approved",
                                  currentDescription: rep.workDescription,
                                  ...(!rep.rawWorkType
                                    ? {
                                        workType: deriveReportWorkType(
                                          rep.matchedWorkOrder?.workNature,
                                          rep.matchedWorkOrder?.type,
                                        ),
                                      }
                                    : {}),
                                  ...(!rep.projectId && rep.matchedWorkOrder?.projectId
                                    ? { projectId: rep.matchedWorkOrder.projectId }
                                    : {}),
                                  ...(!rep.workOrderId && rep.matchedWorkOrder?.id
                                    ? { workOrderId: rep.matchedWorkOrder.id }
                                    : {}),
                                  ...(!rep.location && matchedDispatch?.location
                                    ? { location: matchedDispatch.location }
                                    : {}),
                                });
                                if (canUpdateDispatch) {
                                  const targetDispatch = findMatchedDispatch(rep);
                                  if (targetDispatch && targetDispatch.status !== "completed") {
                                    await updateDispatch
                                      .mutateAsync({
                                        id: targetDispatch.id,
                                        status: "completed",
                                      })
                                      .catch(() => undefined);
                                  }
                                }
                                toast.success(lang === "th" ? "อนุมัติรายงานเรียบร้อย" : "Report approved");
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : "Failed to approve report");
                              }
                            }}
                            className="gap-1.5"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{lang === "th" ? "อนุมัติรายงาน" : "Approve"}</span>
                          </Button>
                        )}
                        {rep.status !== "draft" && rep.status !== "invoiced" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={reviewReport.isPending}
                            onClick={() => {
                              setRevisionTarget({ id: rep.id, desc: rep.workDescription || "" });
                              setRevisionNote("");
                            }}
                            className="gap-1.5"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{lang === "th" ? "ส่งกลับแก้ไข" : "Request Revision"}</span>
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  {revisionTarget?.id === rep.id && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-(--radius-md) border border-amber-200 bg-amber-50/70 p-2.5">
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
                          {lang === "th" ? "ยกเลิก" : "Cancel"}
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={reviewReport.isPending}
                          onClick={async () => {
                            try {
                              await reviewReport.mutateAsync({
                                id: revisionTarget.id,
                                status: "draft",
                                revisionNote,
                                currentDescription: revisionTarget.desc,
                                ...(!rep.rawWorkType
                                  ? {
                                      workType: deriveReportWorkType(
                                        rep.matchedWorkOrder?.workNature,
                                        rep.matchedWorkOrder?.type,
                                      ),
                                    }
                                  : {}),
                                ...(!rep.projectId && rep.matchedWorkOrder?.projectId
                                  ? { projectId: rep.matchedWorkOrder.projectId }
                                  : {}),
                                ...(!rep.workOrderId && rep.matchedWorkOrder?.id
                                  ? { workOrderId: rep.matchedWorkOrder.id }
                                  : {}),
                                ...(!rep.location && matchedDispatch?.location
                                  ? { location: matchedDispatch.location }
                                  : {}),
                              });
                              if (canUpdateDispatch) {
                                const targetDispatch = findMatchedDispatch(rep);
                                if (targetDispatch && targetDispatch.status !== "in_progress") {
                                  await updateDispatch
                                    .mutateAsync({
                                      id: targetDispatch.id,
                                      status: "in_progress",
                                    })
                                    .catch(() => undefined);
                                }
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
              )}
            </div>
            );
          })}
        </div>
      )}

      {/* Photo Lightbox Modal */}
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
