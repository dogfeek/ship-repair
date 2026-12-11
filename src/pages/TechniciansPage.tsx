import { useState, useMemo, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  Users,
  Phone,
  Mail,
  Award,
  Wrench,
  CheckCircle2,
  Calendar,
  AlertCircle,
  ExternalLink,
  UserPlus,
  RotateCw,
  LayoutGrid,
  CalendarClock,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/PageHeader.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import { FilterToolbar } from "@/components/ui/FilterToolbar.tsx";
import { EmptyState } from "@/components/ui/EmptyState.tsx";
import { Panel } from "@/components/ui/Panel.tsx";
import { AddTechnicianDrawer } from "@/components/drawers/AddTechnicianDrawer.tsx";
import { AllDispatchesDrawer } from "@/components/drawers/AllDispatchesDrawer.tsx";
import { TechnicianScheduleDrawer } from "@/components/drawers/TechnicianScheduleDrawer.tsx";
import { WorkOrderSideDrawer } from "@/components/drawers/WorkOrderSideDrawer.tsx";
import { DispatchTechnicianDrawer } from "@/components/drawers/DispatchTechnicianDrawer.tsx";
import { TechnicianTimelineBoard } from "@/components/TechnicianTimelineBoard.tsx";
import { parseAndFormatWorkDate } from "@/lib/date-utils.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { useTeamMembers, type TeamMember } from "@/api/team-members.ts";
import { useAllWorkSessions } from "@/api/work-sessions.ts";
import { useAllDispatches, useSyncDispatches, type TechnicianDispatch } from "@/api/technician-dispatches.ts";
import {
  formatLeaveSummary,
  getLeavesOnDate,
  isFullDayLeaveOnDate,
  useApprovedLeaveRequests,
} from "@/api/leave-requests.ts";
import { useOperationsOverview, type OverviewWorkOrder } from "@/api/operations-overview.ts";
import { cn } from "@/lib/utils.ts";

function getTechInitials(name: string): string {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function TechniciansPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { lang, t } = useLanguage();
  const { permissions, hasPermission } = useCurrentUser();
  const canCreateTech = hasPermission(PERMISSIONS.TEAM_MEMBERS_CREATE);
  const canCreateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_CREATE);
  const canSyncSchedule =
    hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_UPDATE) ||
    hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_DELETE);
  const { data: teamMembers = [], isLoading, isError, refetch } = useTeamMembers();
  const { data: allDispatches = [] } = useAllDispatches({
    enabled: hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_READ),
  });
  const { data: approvedLeaves = [] } = useApprovedLeaveRequests({
    enabled: hasPermission(PERMISSIONS.LEAVE_READ),
  });
  const { workOrders, reports } = useOperationsOverview();
  const { data: workSessions = [] } = useAllWorkSessions({
    enabled: hasPermission(PERMISSIONS.WORK_ORDERS_READ),
  });

  const [viewMode, setViewMode] = useState<"roster" | "timeline">("roster");
  const [query, setQuery] = useState(() => searchParams.get("search") ?? "");
  const [filterRole, setFilterRole] = useState("all");
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [allDispatchesDrawerOpen, setAllDispatchesDrawerOpen] = useState(false);
  const [selectedTechForSchedule, setSelectedTechForSchedule] = useState<TeamMember | null>(null);
  const [inspectedWoId, setInspectedWoId] = useState<string | null>(null);
  const inspectedWo = useMemo(
    () => (inspectedWoId ? workOrders.find((w) => w.id === inspectedWoId) ?? null : null),
    [workOrders, inspectedWoId],
  );
  const [inspectedTech, setInspectedTech] = useState<TeamMember | null>(null);
  const [dispatchTarget, setDispatchTarget] = useState<{
    wo: OverviewWorkOrder;
    techId?: string;
    date?: string;
    startTime?: string;
    endTime?: string;
    editTarget?: TechnicianDispatch | null;
  } | null>(null);

  useEffect(() => {
    setQuery(searchParams.get("search") ?? "");
  }, [searchParams]);

  const syncMutation = useSyncDispatches();

  const handleSync = async () => {
    try {
      const res = await syncMutation.mutateAsync();
      if (res.removedCount > 0) {
        toast.success(
          lang === "th"
            ? `ซิงค์ตารางงานเรียบร้อย: ล้างงานที่ไม่มีในใบสั่งงานแล้ว ${res.removedCount} รายการ`
            : `Synced schedule: Purged ${res.removedCount} orphan shifts`,
        );
      } else {
        toast.info(
          lang === "th"
            ? "ตารางงานตรงกับใบสั่งงานในระบบทั้งหมดแล้ว"
            : "Schedule is up to date with active work orders",
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      toast.error(msg || (lang === "th" ? "เกิดข้อผิดพลาดในการซิงค์ตารางงาน" : "Failed to sync schedule"));
    }
  };

  const technicians = useMemo(() => {
    return teamMembers.filter((m) => m.isTechnician);
  }, [teamMembers]);

  // Map dispatches by technicianId
  const dispatchesByTech = useMemo(() => {
    const map = new Map<string, TechnicianDispatch[]>();
    for (const d of allDispatches) {
      if (!map.has(d.technicianId)) map.set(d.technicianId, []);
      map.get(d.technicianId)!.push(d);
    }
    return map;
  }, [allDispatches]);

  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  const isTechAvailableToday = useMemo(() => {
    return (m: TeamMember) => {
      if (!m.isActive) return false;
      if (isFullDayLeaveOnDate(approvedLeaves, m.id, todayStr)) return false;
      const list = dispatchesByTech.get(m.id) ?? [];
      return !list.some(
        (d) =>
          (d.status === "scheduled" || d.status === "in_progress" || d.status === "on_hold") &&
          d.date?.slice(0, 10) === todayStr,
      );
    };
  }, [approvedLeaves, dispatchesByTech, todayStr]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return technicians.filter((m) => {
      const matchQuery =
        !q ||
        (m.name || "").toLowerCase().includes(q) ||
        (m.fullName || "").toLowerCase().includes(q) ||
        (m.nickname || "").toLowerCase().includes(q) ||
        (m.profile?.employeeCode || "").toLowerCase().includes(q) ||
        (m.profile?.specialization?.[lang] || "").toLowerCase().includes(q) ||
        (m.profile?.skills || []).some((s) => (s || "").toLowerCase().includes(q));

      const isBusy = (dispatchesByTech.get(m.id) ?? []).some(
        (d) => d.status === "in_progress" || d.status === "scheduled" || d.status === "on_hold",
      );

      const matchRole =
        filterRole === "all" ||
        (filterRole === "available" && isTechAvailableToday(m)) ||
        (filterRole === "active" && m.isActive) ||
        (filterRole === "on_task" && isBusy) ||
        (filterRole === "inactive" && !m.isActive);

      return matchQuery && matchRole;
    });
  }, [technicians, query, filterRole, lang, dispatchesByTech, isTechAvailableToday]);

  const activeCount = technicians.filter((m) => m.isActive).length;
  const availableTodayCount = technicians.filter((m) => isTechAvailableToday(m)).length;
  const inactiveCount = technicians.filter((m) => !m.isActive).length;
  const busyCount = technicians.filter((m) => {
    const list = dispatchesByTech.get(m.id) ?? [];
    return list.some((d) => d.status === "in_progress" || d.status === "scheduled" || d.status === "on_hold");
  }).length;
  const activeDispatchesCount = allDispatches.filter(
    (d) => d.status === "scheduled" || d.status === "in_progress" || d.status === "on_hold",
  ).length;
  const hasActiveFilters = Boolean(query.trim()) || filterRole !== "all";
  const resetFilters = () => {
    setQuery("");
    setFilterRole("all");
    if (searchParams.has("search")) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("search");
          return next;
        },
        { replace: true },
      );
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <PageHeader
        title={lang === "th" ? "ทีมช่างเทคนิคและบุคลากรงานซ่อม" : "Technicians & Repair Crew"}
        description={
          lang === "th"
            ? "ข้อมูลช่างผู้เชี่ยวชาญด้านงานซ่อมบำรุงเรือ, ความชำนาญเฉพาะทาง และตารางเวลาปฏิบัติงาน (08:00 - 17:00 น.)"
            : "Marine repair technician roster, specializations, contact details, and operating schedules (08:00 - 17:00)"
        }
        leading={<Wrench className="h-5 w-5 text-accent" />}
        className="mb-0"
        actions={
          canCreateTech ? (
            <Button variant="primary" size="sm" onClick={() => setAddDrawerOpen(true)}>
              <UserPlus className="h-4 w-4" />
              {lang === "th" ? "เพิ่มช่างใหม่" : "Add Technician"}
            </Button>
          ) : undefined
        }
      />

      {/* Search & Filter Toolbar */}
      <FilterToolbar
        searchValue={query}
        onSearchChange={setQuery}
        searchPlaceholder={
          lang === "th"
            ? "ค้นหาชื่อช่าง, รหัสพนักงาน, หรือทักษะ…"
            : "Search technician name, code, or skill…"
        }
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl
              ariaLabel={lang === "th" ? "มุมมองทีมช่าง" : "Technician View"}
              value={viewMode}
              onChange={setViewMode}
              options={[
                { value: "roster", label: lang === "th" ? "รายชื่อช่าง" : "Roster", icon: LayoutGrid },
                { value: "timeline", label: lang === "th" ? "กระดานคิวงาน" : "Timeline Board", icon: CalendarClock },
              ]}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAllDispatchesDrawerOpen(true)}
              title={lang === "th" ? "ดูตารางกะงานทั้งหมด" : "View all dispatches schedule"}
            >
              <Wrench className="h-3.5 w-3.5 text-accent" />
              <span>{lang === "th" ? "คิวงานที่จ่ายแล้ว" : "Dispatches"}</span>
              <span className="rounded-full bg-accent/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
                {activeDispatchesCount}
              </span>
            </Button>
            {canSyncSchedule && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSync}
                disabled={syncMutation.isPending}
                title={lang === "th" ? "ตรวจสอบและล้างงานที่ใบสั่งงานถูกลบไปแล้ว" : "Sync and purge orphaned shifts"}
              >
                <RotateCw className={cn("h-3.5 w-3.5", syncMutation.isPending && "animate-spin text-accent")} />
                <span>{lang === "th" ? "ซิงค์กับใบสั่งงาน" : "Sync Schedule"}</span>
              </Button>
            )}
          </div>
        }
        filters={
          <SegmentedControl
            size="sm"
            ariaLabel={lang === "th" ? "กรองสถานะช่าง" : "Filter technicians by status"}
            value={filterRole}
            onChange={setFilterRole}
            options={[
              { id: "all" as const, label: lang === "th" ? "ทั้งหมด" : "All", count: technicians.length },
              { id: "available" as const, label: lang === "th" ? "ว่างวันนี้" : "Available Today", count: availableTodayCount },
              { id: "on_task" as const, label: lang === "th" ? "กำลังปฏิบัติงาน" : "On Task", count: busyCount },
              { id: "active" as const, label: lang === "th" ? "พร้อมรับงาน" : "Active", count: activeCount },
              ...(inactiveCount > 0
                ? [{ id: "inactive" as const, label: lang === "th" ? "พักงาน / ลา" : "Inactive", count: inactiveCount }]
                : []),
            ].map((pill) => ({
              value: pill.id,
              label: pill.label,
              count: pill.count,
            }))}
          />
        }
      />

      {/* Technician Cards Grid */}
      {isLoading ? (
        <div className="p-12 text-center text-ink-muted">
          {lang === "th" ? "กำลังโหลดข้อมูลช่างเทคนิค…" : "Loading technicians…"}
        </div>
      ) : isError && teamMembers.length === 0 ? (
        <Panel>
          <EmptyState
            icon={AlertCircle}
            title={lang === "th" ? "ไม่สามารถโหลดข้อมูลช่างได้" : "Couldn't load technicians."}
            action={
              <Button size="sm" variant="secondary" onClick={() => refetch()}>
                {t.common.tryAgain}
              </Button>
            }
          />
        </Panel>
      ) : filtered.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Users}
            title={lang === "th" ? "ไม่พบช่างเทคนิคที่ตรงกับเงื่อนไข" : "No matching technicians found"}
            description={
              hasActiveFilters
                ? lang === "th"
                  ? "ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองสถานะ"
                  : "Try a different keyword or reset the status filter."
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
        <AnimatePresence mode="wait">
          {viewMode === "timeline" ? (
            <motion.div
              key="timeline"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <TechnicianTimelineBoard
                technicians={filtered}
                dispatches={allDispatches}
                workOrders={workOrders}
                reports={reports}
                workSessions={workSessions}
                leaveRequests={approvedLeaves}
                onSelectTechnician={(tech) => setSelectedTechForSchedule(tech)}
                onInspectWorkOrder={(wo, tech) => {
                  setInspectedWoId(wo.id);
                  setInspectedTech(tech ?? null);
                }}
                onDropDispatch={({ wo, tech, date, startTime, endTime }) =>
                  setDispatchTarget({ wo, techId: tech.id, date, startTime, endTime })
                }
                canDispatch={canCreateDispatch}
              />
            </motion.div>
          ) : (
            <motion.div
              key="roster"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
            >
              {filtered.map((tech, idx) => {
                const profile = tech.profile;
                const techDispatches = dispatchesByTech.get(tech.id) ?? [];
                const activeJobs = techDispatches.filter(
                  (d) => d.status !== "cancelled" && d.status !== "completed",
                );
                const uniqueDates = Array.from(new Set(activeJobs.map((j) => j.date))).sort();
                const isBusy = activeJobs.length > 0;
                const todayLeaves = getLeavesOnDate(approvedLeaves, tech.id, todayStr);
                const todayLeave = todayLeaves[0];
                const isFullDayTodayLeave = isFullDayLeaveOnDate(approvedLeaves, tech.id, todayStr);
                const empCode = profile?.employeeCode ? `#${profile.employeeCode}` : `TECH-${tech.id.slice(0, 4).toUpperCase()}`;
                const roleTitle =
                  profile?.roleTitle?.[lang] ?? (lang === "th" ? "ช่างเทคนิคซ่อมเรือ" : "Marine Technician");
                const hasSpecialization = Boolean(profile?.specialization?.[lang]);
                const hasSkills = Boolean(profile?.skills && profile.skills.length > 0);
                const hasCerts = Boolean(profile?.certifications && profile.certifications.length > 0);

                return (
                  <motion.div
                    key={tech.id}
                    initial={{ opacity: 0, y: 14, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      type: "spring",
                      stiffness: 380,
                      damping: 30,
                      delay: Math.min(idx * 0.045, 0.3),
                    }}
                    whileHover={{ y: -3 }}
                    className="flex h-full flex-col rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs transition-colors duration-150 hover:border-line-strong hover:shadow-[0_8px_20px_-8px_rgba(11,31,58,0.14)]"
                  >
                {/* Compact Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg font-mono text-[13px] font-bold tracking-tight",
                        tech.isActive ? "bg-navbar text-white" : "border border-line bg-chrome text-ink-muted",
                      )}
                    >
                      {getTechInitials(tech.name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-[15px] font-bold leading-snug text-ink">{tech.name}</h3>
                      <p className="mt-0.5 truncate text-[12px] text-ink-muted">
                        <span>{roleTitle}</span>
                        <span className="mx-1.5 text-line-strong">·</span>
                        <span className="font-mono text-[11px] font-medium text-ink-faint">{empCode}</span>
                      </p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      !tech.isActive
                        ? "border-slate-200 bg-slate-100 text-slate-600"
                        : todayLeave
                          ? "border-purple-200 bg-purple-50 text-purple-800"
                          : isBusy
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-emerald-300 bg-emerald-50 text-emerald-800",
                    )}
                    title={todayLeave ? todayLeave.reason || `${todayLeave.startDate} → ${todayLeave.endDate}` : undefined}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        !tech.isActive
                          ? "bg-slate-400"
                          : todayLeave
                            ? "bg-purple-500"
                            : isBusy
                              ? "bg-amber-500"
                              : "bg-emerald-500",
                      )}
                    />
                    {!tech.isActive
                      ? lang === "th" ? "พักงาน / ลา" : "Inactive"
                      : todayLeave
                        ? `${lang === "th" ? "ลางาน" : "On Leave"} · ${
                            isFullDayTodayLeave && todayLeaves.length > 1
                              ? lang === "th"
                                ? "เต็มวัน"
                                : "Full Day"
                              : formatLeaveSummary(todayLeave, lang)
                          }`
                        : isBusy
                          ? lang === "th" ? "มีคิวงาน" : "On Task"
                          : lang === "th" ? "พร้อมรับงาน" : "Available"}
                  </span>
                </div>

                {/* Conditional Specialization / Skills / Certs (only when data exists) */}
                {(hasSpecialization || hasSkills || hasCerts) && (
                  <div className="mt-3 space-y-2 border-t border-line/70 pt-3">
                    {hasSpecialization && (
                      <p className="text-[12.5px] font-medium leading-snug text-ink">
                        {profile!.specialization![lang]}
                      </p>
                    )}
                    {hasSkills && (
                      <div className="flex flex-wrap gap-1">
                        {profile!.skills!.slice(0, 4).map((skill) => (
                          <span
                            key={skill}
                            className="rounded border border-accent/20 bg-accent-tint/70 px-2 py-0.5 text-[10.5px] font-medium text-accent"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                    {hasCerts && (
                      <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <Award className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span className="truncate">{profile!.certifications!.join(", ")}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Compact Schedule Block */}
                <div className="mt-3 flex-1 border-t border-line/70 pt-3">
                  {activeJobs.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1">
                          {uniqueDates.slice(0, 3).map((dateStr) => {
                            const dateMeta = parseAndFormatWorkDate(dateStr, lang);
                            return (
                              <span
                                key={dateStr}
                                className={cn(
                                  "rounded border px-1.5 py-0.5 font-mono text-[10.5px] font-medium",
                                  dateMeta.isToday
                                    ? "border-accent bg-accent text-white font-semibold"
                                    : "border-line bg-canvas text-ink-muted",
                                )}
                              >
                                {dateMeta.monthDay}
                                {dateMeta.isToday ? (lang === "th" ? " (วันนี้)" : " (Today)") : ""}
                              </span>
                            );
                          })}
                          {uniqueDates.length > 3 && (
                            <span className="font-mono text-[10.5px] text-ink-faint">
                              +{uniqueDates.length - 3}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-[10.5px] font-medium text-ink-muted">
                          {uniqueDates.length} {lang === "th" ? "วัน" : "d"} · {activeJobs.length}{" "}
                          {lang === "th" ? "กะ" : "shifts"}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {activeJobs.slice(0, 2).map((j) => {
                          const dateMeta = parseAndFormatWorkDate(j.date, lang);
                          return (
                            <div
                              key={j.id}
                              className="flex items-baseline justify-between gap-2 text-[12px]"
                            >
                              <span className="min-w-0 truncate text-ink">
                                <span className="mr-1.5 font-mono text-[11px] font-semibold text-accent">
                                  {dateMeta.monthDay}
                                </span>
                                {j.taskDescription}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] text-ink-faint">
                                {j.startTime}–{j.endTime}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : todayLeave ? (
                    <div className="flex items-center justify-between gap-3 rounded-(--radius-md) border border-purple-200 bg-purple-50/80 px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-purple-900">
                          <Calendar className="h-4 w-4 shrink-0 text-purple-700" />
                          <span className="truncate">
                            {isFullDayTodayLeave && todayLeaves.length > 1
                              ? lang === "th"
                                ? "ลางาน (เต็มวัน)"
                                : "On Leave (Full Day)"
                              : lang === "th"
                                ? `ลางาน (${formatLeaveSummary(todayLeave, lang)})`
                                : `On Leave (${formatLeaveSummary(todayLeave, lang)})`}
                          </span>
                        </div>
                        <p className="mt-0.5 pl-5.5 text-[11px] text-purple-800/80">
                          {isFullDayTodayLeave
                            ? lang === "th"
                              ? "งดจ่ายงานวันนี้ · ลาที่อนุมัติแล้ว"
                              : "Approved leave · Unavailable today"
                            : todayLeave.dayOption === "half_morning"
                              ? lang === "th"
                                ? "ลาครึ่งวันเช้า · ว่างช่วงบ่าย 13:00–17:00"
                                : "Morning leave · Available PM 13:00–17:00"
                              : lang === "th"
                                ? "ลาครึ่งวันบ่าย · ว่างช่วงเช้า 08:00–12:00"
                                : "Afternoon leave · Available AM 08:00–12:00"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded border border-purple-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-purple-800">
                        {todayLeave.startDate === todayLeave.endDate
                          ? todayLeave.startDate.slice(5, 10)
                          : `${todayLeave.startDate.slice(5, 10)}–${todayLeave.endDate.slice(5, 10)}`}
                      </span>
                    </div>
                  ) : tech.isActive ? (
                    <div className="flex items-center justify-between gap-3 rounded-(--radius-md) border border-emerald-200 bg-emerald-50/80 px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-emerald-900">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                          <span>{lang === "th" ? "พร้อมรับงานทันที" : "Ready for assignment"}</span>
                        </div>
                        <p className="mt-0.5 pl-5.5 text-[11px] text-emerald-800/80">
                          {lang === "th" ? "ยังไม่มีคิวงาน · มอบหมายได้ทันที" : "Open schedule · Ready to dispatch"}
                        </p>
                      </div>
                      <span className="shrink-0 rounded border border-emerald-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800">
                        08:00–17:00
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 rounded-(--radius-md) border border-slate-200 bg-slate-50 px-3 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-700">
                          <AlertCircle className="h-4 w-4 shrink-0 text-slate-500" />
                          <span>{lang === "th" ? "พักงาน / ไม่พร้อมรับงาน" : "Inactive · Unavailable"}</span>
                        </div>
                        <p className="mt-0.5 pl-5.5 text-[11px] text-slate-500">
                          {lang === "th" ? "งดจ่ายงานชั่วคราว" : "Not available for dispatch"}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Unified Action Footer */}
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/70 pt-2.5 text-[11.5px] text-ink-muted">
                  <div className="flex min-w-0 items-center gap-3">
                    {profile?.phone && (
                      <a
                        href={`tel:${profile.phone}`}
                        className="inline-flex items-center gap-1 font-mono hover:text-accent transition-colors"
                        title={profile.phone}
                      >
                        <Phone className="h-3 w-3 text-ink-faint" />
                        <span className="truncate">{profile.phone}</span>
                      </a>
                    )}
                    {profile?.email && (
                      <a
                        href={`mailto:${profile.email}`}
                        className="inline-flex items-center text-ink-faint hover:text-accent transition-colors"
                        title={profile.email}
                        aria-label={profile.email}
                      >
                        <Mail className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedTechForSchedule(tech)}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent hover:underline cursor-pointer"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {activeJobs.length > 0
                        ? lang === "th"
                          ? `ตารางงาน (${activeJobs.length})`
                          : `Schedule (${activeJobs.length})`
                        : lang === "th"
                          ? "ดูตารางงาน"
                          : "View schedule"}
                    </span>
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
          )}
        </AnimatePresence>
      )}

      <AddTechnicianDrawer open={addDrawerOpen} onOpenChange={setAddDrawerOpen} />
      <AllDispatchesDrawer
        open={allDispatchesDrawerOpen}
        onOpenChange={setAllDispatchesDrawerOpen}
        dispatches={allDispatches}
      />
      <TechnicianScheduleDrawer
        open={!!selectedTechForSchedule}
        onOpenChange={(open) => !open && setSelectedTechForSchedule(null)}
        technician={selectedTechForSchedule}
        dispatches={
          selectedTechForSchedule
            ? dispatchesByTech.get(selectedTechForSchedule.id) ?? []
            : []
        }
      />
      <WorkOrderSideDrawer
        workOrder={inspectedWo}
        focusedTechnician={inspectedTech ? { id: inspectedTech.id, name: inspectedTech.name } : null}
        open={!!inspectedWo}
        onOpenChange={(open) => {
          if (!open) {
            setInspectedWoId(null);
            setInspectedTech(null);
          }
        }}
        onDispatch={(wo, techId) => {
          setInspectedWoId(null);
          setInspectedTech(null);
          setDispatchTarget({ wo, techId });
        }}
        onEditDispatch={(wo, dispatch) => {
          setInspectedWoId(null);
          setInspectedTech(null);
          setDispatchTarget({ wo, editTarget: dispatch });
        }}
      />
      {dispatchTarget && (
        <DispatchTechnicianDrawer
          open={true}
          onOpenChange={(open) => !open && setDispatchTarget(null)}
          workOrderId={dispatchTarget.wo.id}
          projectId={dispatchTarget.wo.projectId}
          vesselId={dispatchTarget.wo.vesselId}
          vesselName={dispatchTarget.wo.vesselName}
          workOrderNumber={dispatchTarget.wo.number}
          workOrderTitle={dispatchTarget.wo.title}
          workOrderStartDate={dispatchTarget.wo.scheduleStart}
          workOrderEndDate={dispatchTarget.wo.scheduleEnd}
          workOrderPriority={dispatchTarget.wo.priority}
          clientId={dispatchTarget.wo.clientId}
          clientName={dispatchTarget.wo.clientName}
          currentTechnicianIds={dispatchTarget.wo.technicians.map((t) => t.id)}
          prefillTechnicianId={dispatchTarget.techId ?? null}
          prefillDate={dispatchTarget.date ?? null}
          prefillStartTime={dispatchTarget.startTime ?? null}
          prefillEndTime={dispatchTarget.endTime ?? null}
          editTarget={dispatchTarget.editTarget ?? null}
        />
      )}
    </div>
  );
}
