import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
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
  Ship,
  Eye,
  X,
  Printer,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import {
  downloadFieldReportsCsv,
  openFieldReportsSummaryPrint,
  type FieldReportSummaryRow,
} from "@/lib/export-field-report.ts";
import { Panel } from "@/components/ui/Panel.tsx";
import { FilterToolbar } from "@/components/ui/FilterToolbar.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { ExpandableText } from "@/components/ui/ExpandableText.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Pagination } from "@/components/ui/Pagination.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.tsx";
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

const PAGE_SIZE = 10;

function formatSubmittedAt(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const WORK_TYPE_LABELS: Record<string, { th: string; en: string }> = {
  service: { th: "บริการ", en: "Service" },
  installation: { th: "ติดตั้ง", en: "Installation" },
  repair: { th: "ซ่อมบำรุง", en: "Repair" },
  maintenance: { th: "บำรุงรักษา", en: "Maintenance" },
  inspection: { th: "ตรวจสอบ", en: "Inspection" },
  other: { th: "อื่นๆ", en: "Other" },
};

function formatWorkTypeLabel(workType: string | null | undefined, lang: "th" | "en"): string {
  const key = (workType || "service").trim().toLowerCase();
  const matched = WORK_TYPE_LABELS[key];
  if (matched) return matched[lang];
  return key.charAt(0).toUpperCase() + key.slice(1);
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
  const [workTypeFilter, setWorkTypeFilter] = useState("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [page, setPage] = useState(1);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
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

  const workTypeOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) {
      set.add((r.workType || "service").trim().toLowerCase());
    }
    return Array.from(set).sort();
  }, [reports]);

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
      if (workTypeFilter !== "all" && (r.workType || "service").trim().toLowerCase() !== workTypeFilter) {
        return false;
      }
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
  }, [reports, search, techFilter, workTypeFilter, quickFilter]);

  const totalPages = Math.ceil(filteredReports.length / PAGE_SIZE) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginatedReports = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredReports.slice(start, start + PAGE_SIZE);
  }, [filteredReports, currentPage]);

  const hasActiveFilters =
    Boolean(search.trim()) || techFilter !== "all" || workTypeFilter !== "all" || quickFilter !== "all";
  const resetFilters = () => {
    setSearch("");
    setTechFilter("all");
    setWorkTypeFilter("all");
    setQuickFilter("all");
    setPage(1);
  };

  const selectedReport = useMemo(() => {
    if (!selectedReportId) return null;
    return reports.find((r) => r.id === selectedReportId) ?? null;
  }, [reports, selectedReportId]);

  const handleApprove = async (rep: (typeof reports)[number]) => {
    const matchedDispatch = findMatchedDispatch(rep);
    try {
      await reviewReport.mutateAsync({
        id: rep.id,
        status: "approved",
        currentDescription: rep.workDescription,
        ...(!rep.rawWorkType && rep.reportKind !== "office"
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
        ...(!rep.workOrderId && !rep.scheduledJobId && rep.matchedWorkOrder?.id
          ? { workOrderId: rep.matchedWorkOrder.id }
          : {}),
        ...(!rep.location && matchedDispatch?.location
          ? { location: matchedDispatch.location }
          : {}),
      });
      if (canUpdateDispatch && matchedDispatch && matchedDispatch.status !== "completed") {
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
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={filteredReports.length === 0}
              onClick={() => {
                const rows: FieldReportSummaryRow[] = filteredReports.map((r) => ({
                  date: (r.date || r.createdAt || "").slice(0, 10),
                  jobCode: r.jobCode || r.matchedWorkOrder?.number || "—",
                  technicianName: r.resolvedTechnicianName,
                  vesselName: r.matchedWorkOrder?.vesselName || "—",
                  workOrderTitle: r.matchedWorkOrder?.title || "",
                  workType: formatWorkTypeLabel(r.rawWorkType || r.workType, lang),
                  hoursWorked: r.hoursWorked != null ? String(r.hoursWorked) : "",
                  status: r.status,
                  summary: r.parsed?.summary || "",
                  issues: r.parsed?.issues || "",
                  recommendations: r.parsed?.recommendations || "",
                }));
                const ok = openFieldReportsSummaryPrint(rows, lang);
                if (!ok) {
                  toast.error(
                    lang === "th"
                      ? "เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาต Pop-up เพื่อพิมพ์สรุป"
                      : "Pop-up blocked. Please allow pop-ups to print summary.",
                  );
                }
              }}
            >
              <Printer className="h-3.5 w-3.5 text-accent" />
              <span>{lang === "th" ? "พิมพ์สรุป / PDF" : "Print / PDF"}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={filteredReports.length === 0}
              onClick={() => {
                const rows: FieldReportSummaryRow[] = filteredReports.map((r) => ({
                  date: (r.date || r.createdAt || "").slice(0, 10),
                  jobCode: r.jobCode || r.matchedWorkOrder?.number || "—",
                  technicianName: r.resolvedTechnicianName,
                  vesselName: r.matchedWorkOrder?.vesselName || "—",
                  workOrderTitle: r.matchedWorkOrder?.title || "",
                  workType: formatWorkTypeLabel(r.rawWorkType || r.workType, lang),
                  hoursWorked: r.hoursWorked != null ? String(r.hoursWorked) : "",
                  status: r.status,
                  summary: r.parsed?.summary || "",
                  issues: r.parsed?.issues || "",
                  recommendations: r.parsed?.recommendations || "",
                }));
                downloadFieldReportsCsv(rows, lang);
                toast.success(
                  lang === "th"
                    ? `ส่งออกไฟล์ CSV (${rows.length} รายการ) เรียบร้อย`
                    : `Exported ${rows.length} reports to CSV`,
                );
              }}
            >
              <Download className="h-3.5 w-3.5 text-accent" />
              <span>{lang === "th" ? "ส่งออก CSV" : "Export CSV"}</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => refetchAll()}
              disabled={isFetching}
            >
              <RefreshCw className={cn("h-3.5 w-3.5 text-accent", isFetching && "animate-spin")} />
              <span>{lang === "th" ? "รีเฟรชรายงาน" : "Refresh Reports"}</span>
            </Button>
          </div>
        }
      />

      <FilterToolbar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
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
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <div className="w-full sm:w-44">
              <Select
                value={workTypeFilter}
                onValueChange={(val) => {
                  setWorkTypeFilter(val);
                  setPage(1);
                }}
              >
                <SelectOption value="all">{lang === "th" ? "ประเภททั้งหมด" : "All Types"}</SelectOption>
                {workTypeOptions.map((wt) => (
                  <SelectOption key={wt} value={wt}>
                    {formatWorkTypeLabel(wt, lang)}
                  </SelectOption>
                ))}
              </Select>
            </div>
            <div className="w-full sm:w-48">
              <Select
                value={techFilter}
                onValueChange={(val) => {
                  setTechFilter(val);
                  setPage(1);
                }}
              >
                <SelectOption value="all">{lang === "th" ? "ช่างทั้งหมด" : "All Technicians"}</SelectOption>
                {technicianOptions.map((name) => (
                  <SelectOption key={name} value={name}>
                    {name}
                  </SelectOption>
                ))}
              </Select>
            </div>
          </div>
        }
        filters={
          <>
            {(
              [
                { id: "all", label: lang === "th" ? "ทั้งหมด" : "All", count: counts.all },
                { id: "pending", label: lang === "th" ? "รออนุมัติ" : "Pending", count: counts.pending },
                { id: "approved", label: lang === "th" ? "อนุมัติแล้ว" : "Approved", count: counts.approved },
                { id: "issues", label: lang === "th" ? "พบปัญหา" : "With Issues", count: counts.issues, icon: AlertTriangle },
                { id: "late", label: lang === "th" ? "ส่งช้า" : "Late", count: counts.late, icon: Clock },
                { id: "photos", label: lang === "th" ? "มีรูปถ่าย" : "With Photos", count: counts.photos, icon: Camera },
              ] as const
            ).map((pill) => {
              const active = quickFilter === pill.id;
              const PillIcon = "icon" in pill ? pill.icon : undefined;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setQuickFilter(pill.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer",
                    active
                      ? "border-navbar bg-navbar text-white"
                      : "border-line bg-canvas text-ink-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  {PillIcon && <PillIcon className="h-3 w-3" aria-hidden="true" />}
                  <span>{pill.label}</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.2 font-mono text-[10.5px] tabular-nums",
                      active ? "bg-white/15 text-white" : "bg-surface text-ink-faint",
                    )}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </>
        }
      />

      {isLoading ? (
        <Panel className="overflow-hidden">
          <div className="h-11 bg-navbar" />
          <div className="divide-y divide-line">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex h-14 items-center gap-4 px-5 animate-pulse">
                <div className="h-4 w-28 rounded bg-line/60" />
                <div className="h-4 w-48 rounded bg-line/50" />
                <div className="ml-auto h-4 w-24 rounded bg-line/60" />
              </div>
            ))}
          </div>
        </Panel>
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
        <div className="overflow-hidden rounded-(--radius-lg) border border-line bg-surface shadow-sm">
          <div className="overflow-x-auto">
            <Table>
            <TableHeader className="bg-navbar [&_th]:text-white">
              <TableRow className="hover:bg-transparent">
                <TableHead className="px-4 pl-5">{lang === "th" ? "ช่าง / รหัสงาน" : "Technician"}</TableHead>
                <TableHead className="hidden px-4 md:table-cell">{lang === "th" ? "เรือ / ประเภท" : "Vessel / WO"}</TableHead>
                <TableHead className="px-4">{lang === "th" ? "สรุปรายงาน" : "Summary"}</TableHead>
                <TableHead className="px-4">{lang === "th" ? "สถานะ / เวลา" : "Status / Time"}</TableHead>
                <TableHead className="px-4 pr-5 text-right">{lang === "th" ? "จัดการ" : "Actions"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedReports.map((rep) => {
                const matchedDispatch = findMatchedDispatch(rep);
                const displayJobCode = rep.jobCode || matchedDispatch?.jobCode || null;
                const createdMs = rep.createdAt ? new Date(rep.createdAt).getTime() : NaN;
                const updatedMs = rep.updatedAt ? new Date(rep.updatedAt).getTime() : NaN;
                const isRevised =
                  Number.isFinite(createdMs) &&
                  Number.isFinite(updatedMs) &&
                  updatedMs - createdMs > 60_000;
                const summaryText = rep.parsed.summary || rep.workDescription || "—";

                return (
                  <TableRow
                    key={rep.id}
                    onClick={() => setSelectedReportId(rep.id)}
                    className="cursor-pointer"
                  >
                    <TableCell className="px-4 py-3.5 pl-5">
                      <div className="min-w-0">
                        <span className="block truncate font-semibold text-[13.5px] text-ink">
                          {rep.resolvedTechnicianName}
                        </span>
                        {displayJobCode && (
                          <div className="mt-1">
                            <span className="inline-block whitespace-nowrap rounded border border-teal-200 bg-teal-50 px-1.5 py-0.2 font-mono text-[10.5px] font-semibold text-teal-800">
                              {displayJobCode}
                            </span>
                          </div>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="hidden px-4 py-3.5 md:table-cell">
                      <div className="min-w-0">
                        <span className="block truncate text-[13px] font-medium text-ink max-w-[190px]">
                          {rep.matchedWorkOrder ? rep.matchedWorkOrder.vesselName : "—"}
                        </span>
                        <div className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted whitespace-nowrap">
                          {rep.matchedWorkOrder && (
                            <>
                              <span className="font-mono">#{rep.matchedWorkOrder.number}</span>
                              <span className="text-line-strong">·</span>
                            </>
                          )}
                          <span>{formatWorkTypeLabel(rep.workType, lang)}</span>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3.5">
                      <div className="min-w-[160px] max-w-[380px] space-y-1.5">
                        <ExpandableText
                          text={summaryText}
                          maxChars={68}
                          singleLinePreview
                          stopPropagation
                          className="text-[13px] text-ink"
                        />
                        {(rep.parsed.issues || (rep.lateMinutes ?? 0) > 0 || (rep.photoUrls?.length ?? 0) > 0) && (
                          <div className="flex items-center gap-3 text-[11px]">
                            {rep.parsed.issues && (
                              <span className="inline-flex items-center gap-0.5 font-medium text-amber-800">
                                <AlertTriangle className="h-3 w-3" />
                                {lang === "th" ? "พบปัญหา" : "Issue"}
                              </span>
                            )}
                            {(rep.lateMinutes ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-rose-700">
                                <Clock className="h-3 w-3" />
                                +{rep.lateMinutes}m
                              </span>
                            )}
                            {rep.photoUrls && rep.photoUrls.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 font-mono text-sky-700">
                                <Camera className="h-3 w-3" />
                                {rep.photoUrls.length}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3.5 whitespace-nowrap">
                      <div>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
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
                                ? "รอแก้ไข"
                                : "Revision"
                              : isRevised
                                ? lang === "th"
                                  ? "ส่งแก้ใหม่"
                                  : "Resubmitted"
                                : lang === "th"
                                  ? "รออนุมัติ"
                                  : "Pending"}
                        </span>
                        <span className="mt-1 block font-mono text-[11px] text-ink-faint">
                          {formatSubmittedAt(isRevised && rep.updatedAt ? rep.updatedAt : rep.createdAt)}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="px-4 py-3.5 pr-5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5">
                        {canReviewReport && rep.status !== "approved" && rep.status !== "invoiced" && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={reviewReport.isPending}
                            onClick={() => void handleApprove(rep)}
                            className="h-7.5 px-2.5 text-[11.5px]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">{lang === "th" ? "อนุมัติ" : "Approve"}</span>
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedReportId(rep.id)}
                          className="h-7.5 px-2.5 text-[11.5px]"
                          title={lang === "th" ? "ดูรายละเอียด" : "View report"}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{lang === "th" ? "ตรวจดู" : "View"}</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
            </Table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredReports.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Slide-Over Report Inspector Drawer */}
      <Drawer
        open={Boolean(selectedReport)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedReportId(null);
            setRevisionTarget(null);
            setRevisionNote("");
          }
        }}
        title={selectedReport?.resolvedTechnicianName ?? ""}
        subtitle={
          selectedReport
            ? [
                selectedReport.matchedWorkOrder ? `#${selectedReport.matchedWorkOrder.number}` : null,
                selectedReport.jobCode || findMatchedDispatch(selectedReport)?.jobCode || null,
                formatSubmittedAt(selectedReport.updatedAt || selectedReport.createdAt),
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        width="600px"
        footer={
          selectedReport ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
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
                        ? `ต้องการลบรายงานของ ${selectedReport.resolvedTechnicianName} ออกจากฐานข้อมูลใช่หรือไม่?`
                        : `Permanently delete this report by ${selectedReport.resolvedTechnicianName}?`
                    }
                    loading={deleteReport.isPending}
                    onConfirm={async () => {
                      try {
                        await deleteReport.mutateAsync(selectedReport.id);
                        setSelectedReportId(null);
                        toast.success(lang === "th" ? "ลบรายงานเรียบร้อยแล้ว" : "Report deleted");
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Failed to delete report");
                      }
                    }}
                  />
                )}
                <Link
                  to={`/reports/${selectedReport.id}`}
                  className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-line bg-surface px-3 text-[12.5px] font-medium text-ink-muted hover:text-ink"
                >
                  <span>{lang === "th" ? "เปิดเต็มหน้า" : "Full page"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {canReviewReport && (
                <div className="flex items-center gap-2">
                  {selectedReport.status !== "draft" && selectedReport.status !== "invoiced" && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={reviewReport.isPending}
                      onClick={() => {
                        setRevisionTarget({
                          id: selectedReport.id,
                          desc: selectedReport.workDescription || "",
                        });
                        setRevisionNote("");
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{lang === "th" ? "ส่งกลับแก้ไข" : "Request Revision"}</span>
                    </Button>
                  )}
                  {selectedReport.status !== "approved" && selectedReport.status !== "invoiced" && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={reviewReport.isPending}
                      onClick={() => void handleApprove(selectedReport)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{lang === "th" ? "อนุมัติรายงาน" : "Approve"}</span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          ) : undefined
        }
      >
        {selectedReport && (() => {
          const rep = selectedReport;
          const matchedDispatch = findMatchedDispatch(rep);
          return (
            <div className="space-y-4">
              {/* Status & Metadata Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                    rep.status === "approved" || rep.status === "invoiced"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : rep.status === "draft"
                        ? "border-amber-200 bg-amber-50 text-amber-800"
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
                      : lang === "th"
                        ? "รอตรวจอนุมัติ"
                        : "Pending Review"}
                </span>
                <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                  {rep.workType || "service"}
                </span>
                {rep.lateMinutes && rep.lateMinutes > 0 && (
                  <span className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                    {lang === "th" ? `ส่งช้า ${rep.lateMinutes} นาที` : `Late ${rep.lateMinutes} mins`}
                  </span>
                )}
              </div>

              {rep.matchedWorkOrder && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 py-2.5 text-[12.5px] text-ink-muted">
                  <Ship className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                  <strong className="text-ink">{rep.matchedWorkOrder.vesselName}</strong>
                  <span>· {rep.matchedWorkOrder.projectName} ·</span>
                  <span>{rep.matchedWorkOrder.title}</span>
                  {matchedDispatch?.date && (
                    <span className="font-mono text-[11.5px] text-ink-faint">
                      · {matchedDispatch.date} {matchedDispatch.startTime}-{matchedDispatch.endTime}
                    </span>
                  )}
                </div>
              )}

              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                  {lang === "th" ? "รายละเอียดผลการปฏิบัติงาน" : "Work Summary"}
                </p>
                <div className="rounded-(--radius-md) border border-line bg-chrome/40 px-3.5 py-3 text-[13.5px] leading-relaxed text-ink">
                  <ExpandableText
                    text={rep.parsed.summary || rep.workDescription || "—"}
                    maxChars={220}
                    maxLines={4}
                  />
                </div>
              </div>

              {rep.parsed.issues && (
                <div className="rounded-(--radius-md) border border-amber-200 bg-amber-50 p-3 text-[12.5px] text-amber-950">
                  <div className="mb-1 flex items-center gap-1.5 font-bold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                    <span>{lang === "th" ? "ปัญหา / อุปสรรคที่พบ" : "Issues Encountered"}</span>
                  </div>
                  <ExpandableText text={rep.parsed.issues} maxChars={180} maxLines={3} />
                </div>
              )}

              {rep.parsed.recommendations && (
                <div className="rounded-(--radius-md) border border-sky-200 bg-sky-50 p-3 text-[12.5px] text-sky-950">
                  <div className="mb-1 flex items-center gap-1.5 font-bold text-sky-900">
                    <Lightbulb className="h-3.5 w-3.5 text-sky-700" />
                    <span>{lang === "th" ? "ข้อเสนอแนะจากช่าง" : "Recommendations"}</span>
                  </div>
                  <ExpandableText text={rep.parsed.recommendations} maxChars={180} maxLines={3} />
                </div>
              )}

              {rep.photoUrls && rep.photoUrls.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-faint">
                    {lang === "th" ? `รูปถ่ายหน้างาน (${rep.photoUrls.length})` : `Site Photos (${rep.photoUrls.length})`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {rep.photoUrls.map((url, idx) => (
                      <button
                        key={`${rep.id}-photo-${idx}`}
                        type="button"
                        onClick={() => setPreviewPhotoUrl(url)}
                        className="group relative h-20 w-24 cursor-pointer overflow-hidden rounded-(--radius-md) border border-line bg-chrome"
                      >
                        <AuthenticatedImage
                          src={url}
                          alt={`Report photo ${idx + 1}`}
                          className="h-full w-full object-cover transition-transform group-hover:scale-105"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {revisionTarget?.id === rep.id && (
                <div className="space-y-2 rounded-(--radius-md) border border-amber-200 bg-amber-50/70 p-3">
                  <p className="text-[12px] font-semibold text-amber-900">
                    {lang === "th" ? "ระบุหมายเหตุส่งกลับแก้ไข" : "Revision Note"}
                  </p>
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
                  <div className="flex justify-end gap-1.5">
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
                            id: revisionTarget.id,
                            status: "draft",
                            revisionNote,
                            currentDescription: revisionTarget.desc,
                            ...(!rep.rawWorkType && rep.reportKind !== "office"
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
                            ...(!rep.workOrderId && !rep.scheduledJobId && rep.matchedWorkOrder?.id
                              ? { workOrderId: rep.matchedWorkOrder.id }
                              : {}),
                            ...(!rep.location && matchedDispatch?.location
                              ? { location: matchedDispatch.location }
                              : {}),
                          });
                          if (canUpdateDispatch && matchedDispatch && matchedDispatch.status !== "in_progress") {
                            await updateDispatch
                              .mutateAsync({
                                id: matchedDispatch.id,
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
          );
        })()}
      </Drawer>

      {/* Photo Lightbox Modal (Radix Portal stacks cleanly above Drawer) */}
      <Dialog.Root
        open={Boolean(previewPhotoUrl)}
        onOpenChange={(open) => {
          if (!open) setPreviewPhotoUrl(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/80" />
          <Dialog.Content
            onClick={() => setPreviewPhotoUrl(null)}
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 outline-none"
          >
            <Dialog.Title className="sr-only">
              {lang === "th" ? "ดูรูปถ่ายหน้างาน" : "Site Photo Preview"}
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              {lang === "th" ? "ขยายรูปถ่ายจากรายงานช่าง" : "Expanded field report photo"}
            </Dialog.Description>
            <button
              type="button"
              onClick={() => setPreviewPhotoUrl(null)}
              className="cursor-pointer absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            {previewPhotoUrl && (
              <AuthenticatedImage
                src={previewPhotoUrl}
                alt="Full preview"
                className="max-h-[90vh] max-w-[92vw] rounded-lg object-contain shadow-2xl"
                fallbackClassName="rounded-lg bg-surface p-6 text-ink"
                onClick={(e) => e.stopPropagation()}
              />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
