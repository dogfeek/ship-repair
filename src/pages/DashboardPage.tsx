import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Ship,
  FolderKanban,
  ClipboardList,
  AlertTriangle,
  FileText,
  RefreshCw,
  ArrowRight,
  Clock,
  Wrench,
  Calendar,
  Search,
  Users,
  LayoutGrid,
  Columns3,
  UserCheck,
  UserPlus,
  X,
  ChevronDown,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/Button.tsx";
import { BorderBeam } from "@/components/ui/BorderBeam.tsx";
import { StatCard } from "@/components/ui/StatCard.tsx";
import {
  SortableTableHead,
  TableDensityToggle,
  type TableDensity,
} from "@/components/ui/table.tsx";
import { OperationsAnalyticsStrip } from "@/components/OperationsAnalyticsStrip.tsx";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import { StatusTag, PriorityTag } from "@/components/ui/Tag.tsx";
import { DispatchTechnicianDrawer } from "@/components/drawers/DispatchTechnicianDrawer.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useOperationsOverview, type OverviewWorkOrder } from "@/api/operations-overview.ts";
import { getEffectiveWorkOrderPriority } from "@/lib/priority-escalation.ts";
import { toLocalDateKey } from "@/lib/date-utils.ts";
import { cn } from "@/lib/utils.ts";

type ViewMode = "overview" | "board" | "crew";
type WoFilter = "all" | "unassigned" | "urgent" | "in_progress" | "open" | "on_hold" | "completed";
type WoSortKey = "number" | "vessel" | "priority" | "status" | "schedule";

function formatShortDate(val: string | null | undefined): string {
  if (!val) return "—";
  return toLocalDateKey(val) || "—";
}

function getDaysRemaining(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr.slice(0, 10) + "T00:00:00");
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getInitials(name: string): string {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function DashboardPage() {
  const { lang } = useLanguage();
  const { hasPermission } = useCurrentUser();
  const canCreateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_CREATE);
  const canViewVessels = hasPermission(PERMISSIONS.PROJECTS_READ) || hasPermission(PERMISSIONS.WORK_ORDERS_READ);
  const canViewTechs = hasPermission(PERMISSIONS.TEAM_MEMBERS_READ);
  const canViewReports = hasPermission(PERMISSIONS.TECHNICIAN_REPORTS_READ);
  const [viewMode, setViewMode] = useState<ViewMode>("overview");
  const [woFilter, setWoFilter] = useState<WoFilter>("all");
  const [woSearch, setWoSearch] = useState("");
  const [woSort, setWoSort] = useState<{ key: WoSortKey; dir: "asc" | "desc" }>({
    key: "priority",
    dir: "desc",
  });
  const [woDensity, setWoDensity] = useState<TableDensity>("comfortable");
  const [expandedWoId, setExpandedWoId] = useState<string | null>(null);
  const [quickDispatchWo, setQuickDispatchWo] = useState<OverviewWorkOrder | null>(null);

  const toggleWoSort = (key: WoSortKey) => {
    setWoSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "priority" ? "desc" : "asc" },
    );
  };

  const {
    vessels,
    projects,
    workOrders,
    dispatches,
    teamMembers,
    reports,
    isLoading,
    isFetching,
    isError,
    refetchAll,
  } = useOperationsOverview();
  const metricsUnavailable = isLoading || isError;

  const activeProjects = useMemo(
    () => projects.filter((p) => p.status !== "cancelled" && p.status !== "completed"),
    [projects],
  );

  const visibleWorkOrders = useMemo(() => workOrders.filter((w) => w.status !== "cancelled"), [workOrders]);

  const activeWorkOrders = useMemo(
    () => visibleWorkOrders.filter((w) => w.status !== "completed"),
    [visibleWorkOrders],
  );

  const dispatchCountByWo = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of dispatches) {
      if (d.status !== "cancelled" && d.workOrderId) {
        map.set(d.workOrderId, (map.get(d.workOrderId) ?? 0) + 1);
      }
    }
    return map;
  }, [dispatches]);

  const unassignedActiveWorkOrders = useMemo(() => {
    return activeWorkOrders.filter(
      (wo) => wo.technicians.length === 0 && (dispatchCountByWo.get(wo.id) ?? 0) === 0,
    );
  }, [activeWorkOrders, dispatchCountByWo]);

  const urgentActiveWorkOrders = useMemo(
    () =>
      activeWorkOrders.filter((wo) => {
        const eff = getEffectiveWorkOrderPriority(wo).priority;
        return eff === "urgent" || eff === "high";
      }),
    [activeWorkOrders],
  );

  const inProgressWorkOrders = useMemo(
    () => activeWorkOrders.filter((wo) => wo.status === "in_progress"),
    [activeWorkOrders],
  );

  const openWorkOrders = useMemo(
    () => activeWorkOrders.filter((wo) => wo.status === "open"),
    [activeWorkOrders],
  );

  const onHoldWorkOrders = useMemo(
    () => activeWorkOrders.filter((wo) => wo.status === "on_hold"),
    [activeWorkOrders],
  );

  const completedWorkOrders = useMemo(
    () => visibleWorkOrders.filter((wo) => wo.status === "completed"),
    [visibleWorkOrders],
  );

  const filteredWorkOrders = useMemo(() => {
    const q = woSearch.trim().toLowerCase();
    const sourceList = woFilter === "completed" ? completedWorkOrders : activeWorkOrders;
    const base = sourceList.filter((wo) => {
      if (woFilter === "unassigned") {
        if (wo.technicians.length > 0 || (dispatchCountByWo.get(wo.id) ?? 0) > 0) return false;
      } else if (woFilter === "urgent") {
        const eff = getEffectiveWorkOrderPriority(wo).priority;
        if (eff !== "urgent" && eff !== "high") return false;
      } else if (woFilter === "in_progress") {
        if (wo.status !== "in_progress") return false;
      } else if (woFilter === "open") {
        if (wo.status !== "open") return false;
      } else if (woFilter === "on_hold") {
        if (wo.status !== "on_hold") return false;
      }
      if (!q) return true;
      return (
        (wo.number ?? "").toLowerCase().includes(q) ||
        (wo.title ?? "").toLowerCase().includes(q) ||
        (wo.vesselName ?? "").toLowerCase().includes(q) ||
        (wo.projectName ?? "").toLowerCase().includes(q)
      );
    });
    const weight: Record<string, number> = { urgent: 4, high: 3, medium: 2, low: 1 };
    const statusWeight: Record<string, number> = {
      open: 1,
      in_progress: 2,
      on_hold: 3,
      completed: 4,
      cancelled: 5,
    };
    const mult = woSort.dir === "asc" ? 1 : -1;
    return [...base].sort((a, b) => {
      if (woSort.key === "number") {
        return mult * (a.number ?? "").localeCompare(b.number ?? "", undefined, { numeric: true });
      }
      if (woSort.key === "vessel") {
        return mult * (a.vesselName ?? "").localeCompare(b.vesselName ?? "");
      }
      if (woSort.key === "status") {
        return mult * ((statusWeight[a.status] ?? 99) - (statusWeight[b.status] ?? 99));
      }
      if (woSort.key === "schedule") {
        const da = a.scheduleEnd || a.scheduleStart || "9999-12-31";
        const db = b.scheduleEnd || b.scheduleStart || "9999-12-31";
        return mult * da.localeCompare(db);
      }
      return (
        mult *
        ((weight[getEffectiveWorkOrderPriority(a).priority] ?? 0) -
          (weight[getEffectiveWorkOrderPriority(b).priority] ?? 0))
      );
    });
  }, [activeWorkOrders, completedWorkOrders, woFilter, woSearch, dispatchCountByWo, woSort]);

  const statusBreakdown = useMemo(() => {
    const counts = { open: 0, in_progress: 0, on_hold: 0, completed: 0 };
    for (const wo of visibleWorkOrders) {
      if (wo.status in counts) {
        counts[wo.status as keyof typeof counts]++;
      }
    }
    const total = visibleWorkOrders.length || 1;
    return [
      {
        key: "open",
        label: lang === "th" ? "เปิดงาน (Open)" : "Open",
        shortLabel: lang === "th" ? "เปิดงาน" : "Open",
        count: counts.open,
        pct: Math.round((counts.open / total) * 100),
        bar: "bg-sky-600",
        pill: "bg-sky-50 text-sky-800 border-sky-200",
      },
      {
        key: "in_progress",
        label: lang === "th" ? "กำลังซ่อม (In Progress)" : "In Progress",
        shortLabel: lang === "th" ? "กำลังซ่อม" : "In Progress",
        count: counts.in_progress,
        pct: Math.round((counts.in_progress / total) * 100),
        bar: "bg-teal-600",
        pill: "bg-teal-50 text-teal-800 border-teal-200",
      },
      {
        key: "on_hold",
        label: lang === "th" ? "รอดำเนินการ (On Hold)" : "On Hold",
        shortLabel: lang === "th" ? "รอดำเนินการ" : "On Hold",
        count: counts.on_hold,
        pct: Math.round((counts.on_hold / total) * 100),
        bar: "bg-amber-500",
        pill: "bg-amber-50 text-amber-800 border-amber-200",
      },
      {
        key: "completed",
        label: lang === "th" ? "เสร็จสิ้น (Completed)" : "Completed",
        shortLabel: lang === "th" ? "เสร็จสิ้น" : "Completed",
        count: counts.completed,
        pct: Math.round((counts.completed / total) * 100),
        bar: "bg-emerald-600",
        pill: "bg-emerald-50 text-emerald-800 border-emerald-200",
      },
    ];
  }, [visibleWorkOrders, lang]);

  const reportsWithIssuesCount = useMemo(
    () => reports.filter((r) => Boolean(r.parsed.issues)).length,
    [reports],
  );
  const lateReportsCount = useMemo(() => reports.filter((r) => (r.lateMinutes ?? 0) > 0).length, [reports]);

  // Real 7-day daily activity buckets (Asia/Bangkok) for KPI sparklines
  const { workOrderSparkline, reportSparkline } = useMemo(() => {
    const keys: string[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86_400_000);
      keys.push(toLocalDateKey(d.toISOString()));
    }
    const woCounts = new Map<string, number>();
    for (const wo of visibleWorkOrders) {
      const k = toLocalDateKey(wo.createdAt);
      if (k) woCounts.set(k, (woCounts.get(k) ?? 0) + 1);
    }
    const repCounts = new Map<string, number>();
    for (const r of reports) {
      const k = toLocalDateKey(r.date || r.createdAt || "");
      if (k) repCounts.set(k, (repCounts.get(k) ?? 0) + 1);
    }
    return {
      workOrderSparkline: keys.map((k) => woCounts.get(k) ?? 0),
      reportSparkline: keys.map((k) => repCounts.get(k) ?? 0),
    };
  }, [visibleWorkOrders, reports]);

  const sortedActiveProjects = useMemo(() => {
    return [...activeProjects]
      .sort((a, b) => {
        const da = getDaysRemaining(a.dueDate ?? a.berthDepartureDate) ?? 9999;
        const db = getDaysRemaining(b.dueDate ?? b.berthDepartureDate) ?? 9999;
        return da - db;
      })
      .slice(0, 6);
  }, [activeProjects]);

  const activeTechs = useMemo(
    () => teamMembers.filter((m) => m.isTechnician && m.isActive),
    [teamMembers],
  );

  const activeDispatches = useMemo(
    () =>
      dispatches
        .filter((d) => d.status !== "cancelled" && d.status !== "completed")
        .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`)),
    [dispatches],
  );

  const crewLoad = useMemo(() => {
    return activeTechs.map((tech) => {
      const assigned = activeDispatches.filter((d) => d.technicianId === tech.id);
      const totalHours = assigned.reduce((acc, d) => acc + (d.hours || 0), 0);
      return {
        tech,
        assigned,
        totalHours,
      };
    });
  }, [activeTechs, activeDispatches]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-5">
      {/* Maritime Command Header (Deep Navy + Turquoise 60/30/10) */}
      <div className="animate-stagger-up maritime-ruler-bg relative overflow-hidden rounded-[10px] border border-[#1E3A5F] bg-navbar px-6 py-5 text-white shadow-[0_1px_3px_rgba(11,31,58,0.12)]">
        <BorderBeam duration={12} />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div
              role={isError ? "alert" : "status"}
              className={cn(
                "inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em]",
                isError ? "text-rose-300" : "text-[#2DD4BF]",
              )}
            >
              <span
                aria-hidden="true"
                className={cn("inline-flex h-1.5 w-1.5 rounded-full", isError ? "bg-rose-400" : "bg-[#2DD4BF]")}
              />
              {isError
                ? lang === "th" ? "โหลดข้อมูลบางส่วนไม่สำเร็จ" : "Some data could not be loaded"
                : lang === "th" ? "ภาพรวมการปฏิบัติงาน" : "Operations overview"}
            </div>
            <h1 className="mt-2 font-display text-[24px] font-bold tracking-tight">
              {lang === "th" ? "ศูนย์ควบคุมงานซ่อมเรือประจำวัน" : "Daily Shipyard Operations Workspace"}
            </h1>
            <p className="mt-1 text-[13px] text-white/75">
              {isLoading
                ? lang === "th" ? "กำลังโหลดข้อมูล…" : "Loading data…"
                : isError
                  ? lang === "th"
                    ? "ตัวเลขอาจไม่ครบ กดรีเฟรชข้อมูลเพื่อลองอีกครั้ง"
                    : "Some figures may be incomplete. Refresh to try again."
                  : isFetching
                    ? lang === "th" ? "กำลังอัปเดตข้อมูล…" : "Updating data…"
                    : lang === "th"
                      ? `เรือ ${vessels.length} ลำ · โครงการที่กำลังดำเนินการ ${activeProjects.length} · ช่างพร้อมงาน ${activeTechs.length} คน · คิวงาน ${activeDispatches.length} รายการ`
                      : `${vessels.length} vessels · ${activeProjects.length} active projects · ${activeTechs.length} technicians · ${activeDispatches.length} dispatches`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={refetchAll}
              disabled={isFetching}
              className="gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white backdrop-blur-xs"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
              <span>{lang === "th" ? "รีเฟรชข้อมูล" : "Refresh"}</span>
            </Button>
            {canViewTechs && (
              <Link to="/technicians">
                <Button
                  variant="secondary"
                  size="sm"
                  className="gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white backdrop-blur-xs"
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>{lang === "th" ? "ตารางช่าง" : "Crew Schedule"}</span>
                </Button>
              </Link>
            )}
            {canViewVessels && (
              <Link to="/vessels">
                <Button size="sm" className="gap-1.5 bg-[#14B8A6] text-[#10243A] font-semibold hover:bg-[#2DD4BF]">
                  <Ship className="h-3.5 w-3.5" />
                  <span>{lang === "th" ? "จัดการเรือ & โครงการ" : "Vessels & Projects"}</span>
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          index={0}
          label={lang === "th" ? "โครงการที่กำลังซ่อม" : "Active Projects"}
          value={metricsUnavailable ? "—" : activeProjects.length}
          sublabel={
            metricsUnavailable
              ? lang === "th" ? "ข้อมูลยังไม่พร้อม" : "Data unavailable"
              : `/ ${projects.length} ${lang === "th" ? "โครงการทั้งหมด" : "total"}`
          }
          icon={FolderKanban}
          tone="teal"
          progress={metricsUnavailable || projects.length === 0 ? undefined : (activeProjects.length / projects.length) * 100}
        />

        <StatCard
          index={1}
          label={lang === "th" ? "ใบสั่งงานที่เปิดอยู่" : "Active Work Orders"}
          value={metricsUnavailable ? "—" : activeWorkOrders.length}
          sublabel={
            metricsUnavailable
              ? lang === "th" ? "ข้อมูลยังไม่พร้อม" : "Data unavailable"
              : `${urgentActiveWorkOrders.length} ${lang === "th" ? "งานเร่งด่วน/สูง" : "urgent/high"}`
          }
          icon={ClipboardList}
          tone="sky"
          sparkline={metricsUnavailable ? undefined : workOrderSparkline}
          active={viewMode === "overview" && woFilter === "all"}
          onClick={() => {
            setViewMode("overview");
            setWoFilter("all");
          }}
        />

        <StatCard
          index={2}
          label={lang === "th" ? "งานที่ยังไม่จ่ายช่าง" : "Unassigned Work Orders"}
          value={metricsUnavailable ? "—" : unassignedActiveWorkOrders.length}
          sublabel={
            metricsUnavailable
              ? lang === "th" ? "ข้อมูลยังไม่พร้อม" : "Data unavailable"
              : lang === "th" ? "คลิกเพื่อกรองงานรอมอบหมาย" : "click to filter unassigned"
          }
          icon={AlertTriangle}
          tone={
            metricsUnavailable
              ? "neutral"
              : unassignedActiveWorkOrders.length > 0
                ? "rose"
                : "emerald"
          }
          pulse={!metricsUnavailable && unassignedActiveWorkOrders.length > 0}
          active={viewMode === "overview" && woFilter === "unassigned"}
          onClick={() => {
            setViewMode("overview");
            setWoFilter("unassigned");
          }}
        />

        <StatCard
          index={3}
          label={lang === "th" ? "รายงานจากแอปช่าง" : "Technician Reports"}
          value={metricsUnavailable ? "—" : reports.length}
          sublabel={
            metricsUnavailable
              ? lang === "th" ? "ข้อมูลยังไม่พร้อม" : "Data unavailable"
              : `${reportsWithIssuesCount} ${lang === "th" ? "พบปัญหา" : "issues"} · ${lateReportsCount} ${lang === "th" ? "ส่งช้า" : "late"}`
          }
          icon={FileText}
          tone={reportsWithIssuesCount > 0 || lateReportsCount > 0 ? "amber" : "teal"}
          sparkline={metricsUnavailable ? undefined : reportSparkline}
        />
      </div>

      {viewMode === "overview" && !metricsUnavailable && (
        <OperationsAnalyticsStrip
          workOrders={workOrders}
          vessels={vessels}
          lang={lang}
          onSelectStatusFilter={(f) => setWoFilter(f)}
        />
      )}

      {/* Workspace Mode Switcher */}
      <div className="animate-stagger-up flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" style={{ "--stagger-idx": 4 } as React.CSSProperties}>
        <SegmentedControl
          ariaLabel={lang === "th" ? "โหมดการแสดงผล" : "Workspace View Mode"}
          value={viewMode}
          onChange={setViewMode}
          options={[
            {
              value: "overview",
              label: lang === "th" ? "ภาพรวมงานประจำวัน" : "Daily Operations",
              icon: LayoutGrid,
            },
            {
              value: "board",
              label: lang === "th" ? "บอร์ดสถานะงาน" : "Status Board",
              icon: Columns3,
              count: activeWorkOrders.length,
            },
            {
              value: "crew",
              label: lang === "th" ? "คิวช่าง & โหลดงาน" : "Crew & Dispatch Load",
              icon: UserCheck,
              count: activeTechs.length,
            },
          ]}
        />

        <div className="text-[12px] text-ink-muted">
          {lang === "th"
            ? `กำลังแสดงใบสั่งงานเปิดอยู่ ${activeWorkOrders.length} รายการ`
            : `Showing ${activeWorkOrders.length} active work orders`}
        </div>
      </div>

      <AnimatePresence mode="wait">
      {/* VIEW 1: DAILY OPERATIONS (Style A Table + Style B Status & Timeline Feed) */}
      {viewMode === "overview" && (
        <motion.div
          key="overview"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          {/* Left 8 cols: Filterable Work Orders Operations Table + Active Projects Berth Schedule */}
          <div className="lg:col-span-8 space-y-6">
            <div className="rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-teal-700" />
                  <h2 className="font-display text-[16px] font-bold text-ink">
                    {lang === "th" ? "คิวใบสั่งงานประจำวัน (Work Orders)" : "Daily Work Orders Queue"}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
                    <input
                      type="text"
                      data-page-search="true"
                      value={woSearch}
                      onChange={(e) => setWoSearch(e.target.value)}
                      placeholder={lang === "th" ? "ค้นหาเลข WO, ชื่อเรือ, งาน..." : "Search WO, vessel, title..."}
                      className="h-8 w-full rounded-(--radius-md) border border-line bg-canvas pl-8 pr-8 text-[12.5px] text-ink placeholder:text-ink-faint focus:border-teal-500 focus:outline-none"
                    />
                    {woSearch ? (
                      <button
                        type="button"
                        onClick={() => setWoSearch("")}
                        aria-label={lang === "th" ? "ล้างคำค้นหา" : "Clear search"}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <kbd className="pointer-events-none hidden sm:inline-flex absolute right-2 top-1/2 -translate-y-1/2 rounded border border-line bg-surface px-1 py-0.2 font-mono text-[10px] text-ink-faint">
                        /
                      </kbd>
                    )}
                  </div>
                  <TableDensityToggle value={woDensity} onChange={setWoDensity} lang={lang} />
                </div>
              </div>

              {/* Filter Chips */}
              <div className="flex flex-wrap items-center gap-1.5 mb-4">
                {(
                  [
                    { id: "all", label: lang === "th" ? "ทั้งหมด" : "All", count: activeWorkOrders.length },
                    {
                      id: "unassigned",
                      label: lang === "th" ? "ยังไม่จ่ายช่าง" : "Unassigned",
                      count: unassignedActiveWorkOrders.length,
                    },
                    {
                      id: "urgent",
                      label: lang === "th" ? "ด่วน / สูง" : "Urgent / High",
                      count: urgentActiveWorkOrders.length,
                    },
                    {
                      id: "in_progress",
                      label: lang === "th" ? "กำลังซ่อม" : "In Progress",
                      count: inProgressWorkOrders.length,
                    },
                    { id: "open", label: lang === "th" ? "เปิดงาน" : "Open", count: openWorkOrders.length },
                    { id: "on_hold", label: lang === "th" ? "พักงาน" : "On Hold", count: onHoldWorkOrders.length },
                    { id: "completed", label: lang === "th" ? "เสร็จสิ้น" : "Completed", count: completedWorkOrders.length },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setWoFilter(chip.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                      woFilter === chip.id
                        ? "border-navbar bg-navbar text-white"
                        : "border-line bg-chrome/50 text-ink-muted hover:bg-chrome hover:text-ink",
                    )}
                  >
                    <span>{chip.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.2 font-mono text-[10px]",
                        woFilter === chip.id ? "bg-white/20 text-white" : "bg-surface text-ink",
                      )}
                    >
                      {chip.count}
                    </span>
                  </button>
                ))}
              </div>

              {filteredWorkOrders.length === 0 ? (
                <p className="py-10 text-center text-[13px] text-ink-muted">
                  {lang === "th" ? "ไม่พบใบสั่งงานตามตัวกรองที่เลือก" : "No matching work orders found"}
                </p>
              ) : (
                <div className="max-h-[540px] overflow-auto -mx-2 px-2">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-surface/95 backdrop-blur-xs">
                      <tr className="border-b border-line">
                        <th className="w-7 py-2 pr-1" aria-label={lang === "th" ? "ขยายแถว" : "Expand"} />
                        <SortableTableHead
                          active={woSort.key === "number"}
                          direction={woSort.dir}
                          onSort={() => toggleWoSort("number")}
                          className="h-9 px-0 pr-3"
                        >
                          {lang === "th" ? "ใบงาน" : "Work Order"}
                        </SortableTableHead>
                        <SortableTableHead
                          active={woSort.key === "vessel"}
                          direction={woSort.dir}
                          onSort={() => toggleWoSort("vessel")}
                          className="h-9 px-2"
                        >
                          {lang === "th" ? "เรือ / โครงการ" : "Vessel / Project"}
                        </SortableTableHead>
                        <SortableTableHead
                          active={woSort.key === "priority"}
                          direction={woSort.dir}
                          onSort={() => toggleWoSort("priority")}
                          className="h-9 px-2"
                        >
                          {lang === "th" ? "ความสำคัญ" : "Priority"}
                        </SortableTableHead>
                        <SortableTableHead
                          active={woSort.key === "status"}
                          direction={woSort.dir}
                          onSort={() => toggleWoSort("status")}
                          className="h-9 px-2"
                        >
                          {lang === "th" ? "สถานะ" : "Status"}
                        </SortableTableHead>
                        <th className="h-9 px-2 font-label text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-faint">
                          {lang === "th" ? "ทีมช่าง" : "Crew"}
                        </th>
                        <SortableTableHead
                          active={woSort.key === "schedule"}
                          direction={woSort.dir}
                          onSort={() => toggleWoSort("schedule")}
                          align="right"
                          className="h-9 px-0 pl-2"
                        >
                          {lang === "th" ? "กำหนดส่ง" : "Schedule"}
                        </SortableTableHead>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line text-[12.5px]">
                      {filteredWorkOrders.slice(0, 8).map((wo) => {
                        const dispatchCnt = dispatchCountByWo.get(wo.id) ?? 0;
                        const hasCrew = wo.technicians.length > 0 || dispatchCnt > 0;
                        const isExpanded = expandedWoId === wo.id;
                        const cellPad = woDensity === "compact" ? "py-1.5" : "py-2.5";
                        return (
                          <Fragment key={wo.id}>
                            <tr
                              className={cn(
                                "hover:bg-canvas/80 transition-colors",
                                isExpanded && "bg-canvas/70",
                              )}
                            >
                              <td className={cn(cellPad, "pr-1 align-top")}>
                                <button
                                  type="button"
                                  onClick={() => setExpandedWoId(isExpanded ? null : wo.id)}
                                  aria-expanded={isExpanded}
                                  aria-label={lang === "th" ? "ดูรายละเอียดเพิ่มเติม" : "Toggle details"}
                                  className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-[5px] text-ink-faint transition-colors hover:bg-chrome hover:text-ink cursor-pointer"
                                >
                                  <ChevronDown
                                    className={cn(
                                      "h-3.5 w-3.5 transition-transform duration-150",
                                      isExpanded && "rotate-180 text-accent",
                                    )}
                                  />
                                </button>
                              </td>
                              <td className={cn(cellPad, "pr-3 align-top")}>
                                <Link
                                  to={`/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`}
                                  className="group block"
                                >
                                  <span className="inline-block font-mono text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded">
                                    #{wo.number}
                                  </span>
                                  <div className="mt-1 font-semibold text-ink group-hover:text-teal-700 line-clamp-1">
                                    {wo.title}
                                  </div>
                                </Link>
                              </td>
                              <td className={cn(cellPad, "px-2 align-top text-ink-muted")}>
                                <div className="flex items-center gap-1.5 font-medium text-ink">
                                  <Ship className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                                  <span className="truncate max-w-[160px]">{wo.vesselName}</span>
                                </div>
                                <div className="text-[11.5px] truncate max-w-[180px]">{wo.projectName}</div>
                              </td>
                              <td className={cn(cellPad, "px-2 align-top")}>
                                <PriorityTag value={getEffectiveWorkOrderPriority(wo).priority} />
                              </td>
                              <td className={cn(cellPad, "px-2 align-top")}>
                                <StatusTag value={wo.status} />
                              </td>
                              <td className={cn(cellPad, "px-2 align-top")}>
                                {!hasCrew ? (
                                  canCreateDispatch ? (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setQuickDispatchWo(wo);
                                      }}
                                      className="inline-flex items-center gap-1 rounded bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-600 hover:text-white hover:border-rose-600 transition cursor-pointer"
                                      title={lang === "th" ? "คลิกเพื่อจ่ายงานช่างทันที" : "Click to dispatch technician"}
                                    >
                                      <UserPlus className="h-3 w-3" />
                                      <span>{lang === "th" ? "จ่ายงาน" : "Dispatch"}</span>
                                    </button>
                                  ) : (
                                    <span className="inline-block rounded bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                                      {lang === "th" ? "รอมอบหมาย" : "Unassigned"}
                                    </span>
                                  )
                                ) : (
                                  <div className="flex items-center -space-x-1.5">
                                    {wo.technicians.slice(0, 3).map((t) => (
                                      <span
                                        key={t.id}
                                        title={t.name}
                                        className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-white bg-navbar text-[10px] font-bold text-[#5EEAD4]"
                                      >
                                        {getInitials(t.name)}
                                      </span>
                                    ))}
                                    {wo.technicians.length === 0 && dispatchCnt > 0 && (
                                      <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 text-[10.5px] font-semibold text-teal-800">
                                        {dispatchCnt} {lang === "th" ? "คิว" : "slots"}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className={cn(cellPad, "pl-2 align-top text-right font-mono text-[11px] text-ink-muted whitespace-nowrap")}>
                                {formatShortDate(wo.scheduleStart)} → {formatShortDate(wo.scheduleEnd)}
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr key={`${wo.id}-detail`} className="bg-canvas/60">
                                <td colSpan={7} className="px-4 py-3 border-t border-line/60">
                                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                    <div className="space-y-1.5 text-[12px] min-w-0">
                                      <p className="text-ink leading-relaxed">
                                        <span className="font-semibold text-ink-muted mr-1.5">
                                          {lang === "th" ? "รายละเอียดงาน:" : "Description:"}
                                        </span>
                                        {wo.description?.trim() ||
                                          (lang === "th" ? "ไม่มีรายละเอียดเพิ่มเติม" : "No additional description")}
                                      </p>
                                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-ink-muted">
                                        <span>
                                          {lang === "th" ? "ช่างที่รับผิดชอบ:" : "Technicians:"}{" "}
                                          <strong className="text-ink">
                                            {wo.technicians.length > 0
                                              ? wo.technicians.map((t) => t.name).join(", ")
                                              : dispatchCnt > 0
                                                ? `${dispatchCnt} ${lang === "th" ? "คิวงาน" : "dispatches"}`
                                                : lang === "th" ? "ยังไม่มอบหมาย" : "Unassigned"}
                                          </strong>
                                        </span>
                                        {wo.clientName && (
                                          <span>
                                            {lang === "th" ? "ลูกค้า:" : "Client:"}{" "}
                                            <strong className="text-ink">{wo.clientName}</strong>
                                          </span>
                                        )}
                                        {wo.berthDepartureDate && (
                                          <span>
                                            {lang === "th" ? "กำหนดเรือออก:" : "Departure:"}{" "}
                                            <strong className="font-mono text-ink">
                                              {formatShortDate(wo.berthDepartureDate)}
                                            </strong>
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-2">
                                      {canCreateDispatch && (
                                        <Button
                                          size="sm"
                                          variant="secondary"
                                          onClick={() => setQuickDispatchWo(wo)}
                                          className="h-7 px-2.5 text-[11.5px]"
                                        >
                                          <UserPlus className="h-3 w-3" />
                                          <span>{lang === "th" ? "จ่ายงานช่าง" : "Dispatch"}</span>
                                        </Button>
                                      )}
                                      <Link
                                        to={`/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`}
                                      >
                                        <Button size="sm" variant="primary" className="h-7 px-2.5 text-[11.5px]">
                                          <span>{lang === "th" ? "เปิดใบสั่งงานเต็ม" : "Open Work Order"}</span>
                                          <ExternalLink className="h-3 w-3" />
                                        </Button>
                                      </Link>
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                  {filteredWorkOrders.length > 8 && (
                    <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-[11.5px] text-ink-muted">
                      <span>
                        {lang === "th"
                          ? `แสดง 8 จาก ${filteredWorkOrders.length} รายการ`
                          : `Showing 8 of ${filteredWorkOrders.length} work orders`}
                      </span>
                      {canViewVessels && (
                        <Link to="/vessels" className="font-semibold text-teal-700 hover:underline">
                          {lang === "th" ? "ดูทั้งหมดในหน้าเรือ & โครงการ →" : "View all in Vessels →"}
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Active Projects & Berth Timeline */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-teal-700" />
                  <h2 className="font-display text-[16px] font-bold text-ink">
                    {lang === "th" ? "โครงการซ่อมเรือ & กำหนดเทียบท่า" : "Active Projects & Berth Schedule"}
                  </h2>
                </div>
                {canViewVessels && (
                  <Link
                    to="/vessels"
                    className="text-[12px] font-semibold text-teal-700 hover:underline flex items-center gap-1"
                  >
                    <span>{lang === "th" ? "ดูทั้งหมด" : "View all"}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              {sortedActiveProjects.length === 0 ? (
                <p className="py-8 text-center text-[13px] text-ink-muted">
                  {lang === "th" ? "ยังไม่มีโครงการที่กำลังดำเนินการ" : "No active projects"}
                </p>
              ) : (
                <div className="divide-y divide-line">
                  {sortedActiveProjects.map((proj) => {
                    const targetDate = proj.dueDate || proj.berthDepartureDate;
                    const daysLeft = getDaysRemaining(targetDate);
                    return (
                      <Link
                        key={proj.id}
                        to={`/vessels/${proj.vesselId}/projects/${proj.id}`}
                        className="flex items-center justify-between gap-3 py-3 hover:bg-chrome/50 px-2 -mx-2 rounded-(--radius-md) transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[13.5px] text-ink truncate">{proj.name}</span>
                            <StatusTag value={proj.status} />
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[12px] text-ink-muted flex-wrap">
                            <span>🚢 {proj.vesselName}</span>
                            {proj.portName && <span>· {proj.portName}</span>}
                            <span className="font-mono">
                              · {formatShortDate(proj.berthArrivalDate || proj.startDate)} →{" "}
                              {formatShortDate(targetDate)}
                            </span>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {daysLeft !== null ? (
                            <span
                              className={cn(
                                "inline-block rounded px-2 py-0.5 font-mono text-[11px] font-semibold border",
                                daysLeft < 0
                                  ? "bg-rose-50 text-rose-800 border-rose-200"
                                  : daysLeft <= 3
                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                    : "bg-emerald-50 text-emerald-800 border-emerald-200",
                              )}
                            >
                              {daysLeft < 0
                                ? lang === "th"
                                  ? `เลยกำหนด ${Math.abs(daysLeft)} วัน`
                                  : `${Math.abs(daysLeft)}d overdue`
                                : daysLeft === 0
                                  ? lang === "th"
                                    ? "ครบกำหนดวันนี้"
                                    : "Due today"
                                  : lang === "th"
                                    ? `อีก ${daysLeft} วัน`
                                    : `${daysLeft}d left`}
                            </span>
                          ) : (
                            <span className="text-[11px] text-ink-faint">—</span>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 cols: Segmented Status Bar + Crew Dispatches + Live Reports Feed */}
          <div className="lg:col-span-4 space-y-6">
            <div className="rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
              <h2 className="font-display text-[16px] font-bold text-ink mb-3">
                {lang === "th" ? "สัดส่วนสถานะใบสั่งงาน" : "Work Order Status Breakdown"}
              </h2>
              {/* Multi-segment progress bar */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-chrome mb-4">
                {statusBreakdown.map((item) =>
                  item.pct > 0 ? (
                    <div
                      key={item.key}
                      className={cn("h-full transition-all", item.bar)}
                      style={{ width: `${item.pct}%` }}
                      title={`${item.label}: ${item.count}`}
                    />
                  ) : null,
                )}
              </div>
              <div className="space-y-2.5">
                {statusBreakdown.map((item) => (
                  <div key={item.key} className="flex items-center justify-between text-[12.5px]">
                    <div className="flex items-center gap-2">
                      <span className={cn("h-2.5 w-2.5 rounded-full", item.bar)} />
                      <span className="font-medium text-ink">{item.label}</span>
                    </div>
                    <span className="font-mono font-semibold text-ink-muted">
                      {item.count} ({item.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Upcoming Crew Dispatches */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-teal-700" />
                  <h2 className="font-display text-[16px] font-bold text-ink">
                    {lang === "th" ? "คิวช่างที่กำลังทำงาน" : "Active Crew Dispatches"}
                  </h2>
                </div>
                {canViewTechs && (
                  <Link to="/technicians" className="text-[12px] font-semibold text-teal-700 hover:underline">
                    {lang === "th" ? "ตารางทั้งหมด" : "All"}
                  </Link>
                )}
              </div>
              {activeDispatches.length === 0 ? (
                <p className="py-6 text-center text-[12.5px] text-ink-muted">
                  {lang === "th" ? "ยังไม่มีคิวงานช่างที่เปิดอยู่" : "No active dispatches"}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activeDispatches.slice(0, 5).map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 rounded-(--radius-md) border border-line bg-chrome/35 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navbar text-[10.5px] font-bold text-[#5EEAD4]">
                          {getInitials(d.technicianName || "TC")}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-semibold text-ink truncate">
                            {d.technicianName || "Technician"}
                          </div>
                          <div className="text-[11px] text-ink-muted truncate">
                            {d.workOrderNumber ? `#${d.workOrderNumber}` : d.jobCode} · {d.role}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono text-[11px] text-ink-muted">
                        <div>{d.date}</div>
                        <div className="text-teal-800 font-semibold">
                          {d.startTime}–{d.endTime}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live Field Reports Feed */}
            <div className="rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-sky-700" />
                  <h2 className="font-display text-[16px] font-bold text-ink">
                    {lang === "th" ? "รายงานช่างล่าสุด" : "Recent Field Reports"}
                  </h2>
                </div>
                {canViewReports && (
                  <Link
                    to="/reports"
                    className="text-[12px] font-semibold text-teal-700 hover:underline flex items-center gap-1"
                  >
                    <span>{lang === "th" ? "ดูทั้งหมด" : "View all"}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>

              {reports.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-ink-muted">
                  {lang === "th" ? "ยังไม่มีรายงานส่งเข้ามาจากแอปช่าง" : "No technician reports submitted yet"}
                </p>
              ) : (
                <div className="relative space-y-3 pl-4 before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-px before:bg-line">
                  {reports.slice(0, 5).map((rep) => (
                    <div
                      key={rep.id}
                      className="relative rounded-(--radius-md) border border-line bg-chrome/35 p-3 before:absolute before:-left-[13px] before:top-4 before:h-2 before:w-2 before:rounded-full before:bg-teal-600"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="font-semibold text-[13px] text-ink">{rep.resolvedTechnicianName}</span>
                        <div className="flex items-center gap-1.5">
                          {(rep.lateMinutes ?? 0) > 0 && (
                            <span className="rounded bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10.5px] font-semibold text-rose-800">
                              {lang === "th" ? `ช้า ${rep.lateMinutes} น.` : `Late ${rep.lateMinutes}m`}
                            </span>
                          )}
                          {rep.parsed.issues && (
                            <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800">
                              {lang === "th" ? "พบปัญหา" : "Issues"}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
                            <Clock className="h-3 w-3" />
                            {formatShortDate(rep.createdAt)}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 text-[12.5px] text-ink-muted line-clamp-2">
                        {rep.parsed.summary || rep.workDescription}
                      </p>
                      {rep.matchedWorkOrder && (
                        <Link
                          to={`/vessels/${rep.matchedWorkOrder.vesselId}/projects/${rep.matchedWorkOrder.projectId}/work-orders/${rep.matchedWorkOrder.id}`}
                          className="mt-1.5 inline-flex items-center gap-1 text-[11.5px] font-semibold text-teal-700 hover:underline"
                        >
                          <span>
                            #{rep.matchedWorkOrder.number} · {rep.matchedWorkOrder.title}
                          </span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* VIEW 2: KANBAN STATUS BOARD (Style C) */}
      {viewMode === "board" && (
        <motion.div
          key="board"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
        >
          {statusBreakdown.map((col) => {
            const colOrders = visibleWorkOrders.filter((w) => w.status === col.key);
            return (
              <div
                key={col.key}
                className="flex flex-col rounded-(--radius-lg) border border-line bg-surface p-3.5 shadow-2xs"
              >
                <div className="flex items-center justify-between border-b border-line pb-2.5 mb-3">
                  <div className="flex items-center gap-2">
                    <span className={cn("h-2.5 w-2.5 rounded-full", col.bar)} />
                    <h3 className="font-display text-[13.5px] font-bold text-ink">{col.shortLabel}</h3>
                  </div>
                  <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold", col.pill)}>
                    {colOrders.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colOrders.length === 0 ? (
                    <p className="py-8 text-center text-[12px] text-ink-faint">
                      {lang === "th" ? "ไม่มีใบสั่งงานในสถานะนี้" : "No work orders"}
                    </p>
                  ) : (
                    colOrders.slice(0, 10).map((wo) => (
                      <Link
                        key={wo.id}
                        to={`/vessels/${wo.vesselId}/projects/${wo.projectId}/work-orders/${wo.id}`}
                        className="block rounded-(--radius-md) border border-line bg-canvas p-3 transition-all hover:border-teal-400 hover:bg-surface"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded">
                            #{wo.number}
                          </span>
                          <PriorityTag value={getEffectiveWorkOrderPriority(wo).priority} />
                        </div>
                        <div className="mt-2 font-semibold text-[13px] text-ink line-clamp-2">{wo.title}</div>
                        <div className="mt-1.5 text-[11.5px] text-ink-muted truncate">
                          🚢 {wo.vesselName} · {wo.projectName}
                        </div>
                        <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-[11px] text-ink-muted">
                          <span className="font-mono">
                            {formatShortDate(wo.scheduleStart)} → {formatShortDate(wo.scheduleEnd)}
                          </span>
                          <span className="font-semibold text-ink">
                            {(() => {
                              const dispatchCnt = dispatchCountByWo.get(wo.id) ?? 0;
                              if (wo.technicians.length > 0) {
                                return `${wo.technicians.length} ${lang === "th" ? "ช่าง" : "tech"}`;
                              }
                              if (dispatchCnt > 0) {
                                return `${dispatchCnt} ${lang === "th" ? "คิว" : "slots"}`;
                              }
                              return lang === "th" ? "รอช่าง" : "Unassigned";
                            })()}
                          </span>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </motion.div>
      )}

      {/* VIEW 3: CREW & DISPATCH LOAD (Style C + A) */}
      {viewMode === "crew" && (
        <motion.div
          key="crew"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2 }}
          className="rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
            <div>
              <h2 className="font-display text-[16px] font-bold text-ink">
                {lang === "th" ? "ภาระงานช่างเทคนิคที่เปิดใช้งาน" : "Active Technician Dispatch Load"}
              </h2>
              <p className="text-[12px] text-ink-muted">
                {lang === "th"
                  ? "สรุปคิวงานและชั่วโมงปฏิบัติงานที่ได้รับมอบหมาย"
                  : "Assigned dispatches and scheduled hours by technician"}
              </p>
            </div>
            {canViewTechs && (
              <Link to="/technicians">
                <Button size="sm" variant="secondary" className="gap-1.5">
                  <Users className="h-3.5 w-3.5" />
                  <span>{lang === "th" ? "ไปหน้าจัดการทีมช่าง" : "Open Technicians Page"}</span>
                </Button>
              </Link>
            )}
          </div>

          {crewLoad.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-ink-muted">
              {lang === "th" ? "ไม่พบรายชื่อช่างที่เปิดใช้งาน" : "No active technicians found"}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {crewLoad.map(({ tech, assigned, totalHours }) => (
                <div
                  key={tech.id}
                  className="rounded-(--radius-md) border border-line bg-canvas p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navbar text-[12px] font-bold text-[#5EEAD4]">
                        {getInitials(tech.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-[13.5px] text-ink truncate">{tech.name}</div>
                        <div className="text-[11.5px] text-ink-muted truncate">
                          {tech.profile?.roleTitle?.[lang] ?? (lang === "th" ? "ช่างเทคนิค" : "Marine Technician")}
                        </div>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                        assigned.length > 0
                          ? "bg-teal-50 border-teal-200 text-teal-800"
                          : "bg-emerald-50 border-emerald-200 text-emerald-800",
                      )}
                    >
                      {assigned.length > 0
                        ? lang === "th"
                          ? `${assigned.length} คิว (${totalHours} ชม.)`
                          : `${assigned.length} jobs (${totalHours}h)`
                        : lang === "th"
                          ? "ว่างพร้อมจ่ายงาน"
                          : "Available"}
                    </span>
                  </div>

                  {assigned.length > 0 && (
                    <div className="space-y-1.5 border-t border-line pt-2.5">
                      {assigned.slice(0, 3).map((d) => (
                        <div key={d.id} className="flex items-center justify-between text-[11.5px]">
                          <span className="font-mono font-semibold text-ink">
                            {d.workOrderNumber ? `#${d.workOrderNumber}` : d.jobCode}
                          </span>
                          <span className="font-mono text-ink-muted">
                            {d.date} · {d.startTime}–{d.endTime}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      {quickDispatchWo && (
        <DispatchTechnicianDrawer
          open={true}
          onOpenChange={(open) => {
            if (!open) setQuickDispatchWo(null);
          }}
          workOrderId={quickDispatchWo.id}
          projectId={quickDispatchWo.projectId}
          vesselId={quickDispatchWo.vesselId}
          vesselName={quickDispatchWo.vesselName}
          workOrderNumber={quickDispatchWo.number}
          workOrderTitle={quickDispatchWo.title}
          workOrderStartDate={quickDispatchWo.scheduleStart}
          workOrderEndDate={quickDispatchWo.scheduleEnd}
        />
      )}
    </div>
  );
}
