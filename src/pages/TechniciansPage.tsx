import { useState, useMemo, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Users,
  Phone,
  Mail,
  Award,
  Clock,
  Wrench,
  CheckCircle2,
  Calendar,
  Briefcase,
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
import { StatCard } from "@/components/ui/StatCard.tsx";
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
import { useApprovedLeaveRequests } from "@/api/leave-requests.ts";
import { useOperationsOverview, type OverviewWorkOrder } from "@/api/operations-overview.ts";
import { cn } from "@/lib/utils.ts";

export default function TechniciansPage() {
  const [searchParams] = useSearchParams();
  const { lang, t } = useLanguage();
  const { permissions, hasPermission } = useCurrentUser();
  const canCreateTech = hasPermission(PERMISSIONS.TEAM_MEMBERS_CREATE);
  const canCreateDispatch = hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_CREATE);
  const canSyncSchedule =
    hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_UPDATE) ||
    hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_DELETE);
  const { data: teamMembers = [], isLoading, isError, refetch } = useTeamMembers();
  const { data: allDispatches = [] } = useAllDispatches();
  const { data: approvedLeaves = [] } = useApprovedLeaveRequests({
    enabled: hasPermission(PERMISSIONS.LEAVE_READ),
  });
  const { workOrders, reports } = useOperationsOverview();
  const { data: workSessions = [] } = useAllWorkSessions();

  const [viewMode, setViewMode] = useState<"roster" | "timeline">("roster");
  const [query, setQuery] = useState(() => searchParams.get("search") ?? "");
  const [filterRole, setFilterRole] = useState("all");
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [allDispatchesDrawerOpen, setAllDispatchesDrawerOpen] = useState(false);
  const [selectedTechForSchedule, setSelectedTechForSchedule] = useState<TeamMember | null>(null);
  const [inspectedWo, setInspectedWo] = useState<OverviewWorkOrder | null>(null);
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return technicians.filter((m) => {
      const matchQuery =
        !q ||
        (m.name || "").toLowerCase().includes(q) ||
        (m.profile?.employeeCode || "").toLowerCase().includes(q) ||
        (m.profile?.specialization?.[lang] || "").toLowerCase().includes(q) ||
        (m.profile?.skills || []).some((s) => (s || "").toLowerCase().includes(q));

      const isBusy = (dispatchesByTech.get(m.id) ?? []).some(
        (d) => d.status === "in_progress" || d.status === "scheduled",
      );

      const matchRole =
        filterRole === "all" ||
        (filterRole === "active" && m.isActive) ||
        (filterRole === "on_task" && isBusy) ||
        (filterRole === "inactive" && !m.isActive);

      return matchQuery && matchRole;
    });
  }, [technicians, query, filterRole, lang, dispatchesByTech]);

  const activeCount = technicians.filter((m) => m.isActive).length;
  const busyCount = technicians.filter((m) => {
    const list = dispatchesByTech.get(m.id) ?? [];
    return list.some((d) => d.status === "in_progress" || d.status === "scheduled");
  }).length;
  const activeDispatchesCount = allDispatches.filter(
    (d) => d.status === "scheduled" || d.status === "in_progress",
  ).length;
  const hasActiveFilters = Boolean(query.trim()) || filterRole !== "all";
  const resetFilters = () => {
    setQuery("");
    setFilterRole("all");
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

      {/* KPI Cards (Hidden on Timeline Board per Hybrid Blueprint Rule #3 for full-screen scheduling) */}
      {viewMode === "roster" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            index={0}
            label={lang === "th" ? "ช่างเทคนิคทั้งหมด" : "Total Technicians"}
            value={technicians.length}
            sublabel={
              lang === "th"
                ? `พร้อมปฏิบัติงาน ${activeCount} ท่าน (คลิกเพื่อดูทั้งหมด)`
                : `${activeCount} available (click to view all)`
            }
            icon={Users}
            tone="teal"
            active={filterRole === "all"}
            onClick={() => setFilterRole("all")}
          />

          <StatCard
            index={1}
            label={lang === "th" ? "กำลังปฏิบัติงานในใบสั่งงาน" : "Currently On Task"}
            value={busyCount}
            sublabel={
              filterRole === "on_task"
                ? lang === "th"
                  ? "กำลังกรองช่างที่มีงาน (คลิกเพื่อยกเลิก)"
                  : "Filtering busy crew (click to clear)"
                : lang === "th"
                  ? "คลิกเพื่อกรองดูช่างที่มีงาน"
                  : "Click to filter busy crew"
            }
            icon={Briefcase}
            tone="amber"
            active={filterRole === "on_task"}
            onClick={() => setFilterRole((prev) => (prev === "on_task" ? "all" : "on_task"))}
          />

          <StatCard
            index={2}
            label={lang === "th" ? "เวลาทำการมาตรฐาน" : "Standard Work Shift"}
            value="08:00 - 17:00"
            sublabel={lang === "th" ? "8 ชม./วัน (พัก 12:00-13:00)" : "8 hrs/day (Lunch 12:00-13:00)"}
            icon={Clock}
            tone="sky"
          />

          <StatCard
            index={3}
            label={lang === "th" ? "การกระจายงานทั้งหมด" : "Active Dispatches"}
            value={activeDispatchesCount}
            sublabel={lang === "th" ? "คลิกเพื่อดูตารางกะงานทั้งหมด" : "Click to view all shifts schedule"}
            icon={Wrench}
            tone="emerald"
            onClick={() => setAllDispatchesDrawerOpen(true)}
          />
        </div>
      )}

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
          <>
            {(
              [
                { id: "all", label: lang === "th" ? "ทั้งหมด" : "All", count: technicians.length },
                { id: "on_task", label: lang === "th" ? "กำลังปฏิบัติงาน" : "On Task", count: busyCount },
                { id: "active", label: lang === "th" ? "พร้อมรับงาน" : "Active", count: activeCount },
              ] as const
            ).map((pill) => {
              const active = filterRole === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterRole(pill.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer",
                    active
                      ? "border-navbar bg-navbar text-white"
                      : "border-line bg-canvas text-ink-muted hover:border-line-strong hover:text-ink",
                  )}
                >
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
      ) : viewMode === "timeline" ? (
        <TechnicianTimelineBoard
          technicians={filtered}
          dispatches={allDispatches}
          workOrders={workOrders}
          reports={reports}
          workSessions={workSessions}
          leaveRequests={approvedLeaves}
          onSelectTechnician={(tech) => setSelectedTechForSchedule(tech)}
          onInspectWorkOrder={(wo, tech) => {
            setInspectedWo(wo);
            setInspectedTech(tech ?? null);
          }}
          onDropDispatch={({ wo, tech, date, startTime, endTime }) =>
            setDispatchTarget({ wo, techId: tech.id, date, startTime, endTime })
          }
          canDispatch={canCreateDispatch}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tech) => {
            const profile = tech.profile;
            const techDispatches = dispatchesByTech.get(tech.id) ?? [];
            const activeJobs = techDispatches.filter((d) => d.status !== "cancelled");

            return (
              <div
                key={tech.id}
                className="flex flex-col justify-between rounded-(--radius-lg) border border-line bg-surface p-5 shadow-2xs transition hover:border-accent/40 hover:shadow-xs"
              >
                <div>
                  {/* Top Bar: Official ID Badge, Name, Status (No photo avatar) */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 px-3 shrink-0 items-center justify-center rounded-lg border border-line bg-chrome text-ink font-mono text-[12px] font-bold shadow-2xs">
                        <Wrench className="h-3.5 w-3.5 mr-1.5 text-accent" />
                        <span>{profile?.employeeCode ? `#${profile.employeeCode}` : `TECH-${tech.id.slice(0, 4).toUpperCase()}`}</span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-[16px] font-bold text-ink">{tech.name}</h3>
                        </div>
                        <p className="text-[12px] font-medium text-accent">
                          {profile?.roleTitle?.[lang] ?? (lang === "th" ? "ช่างเทคนิคซ่อมเรือ" : "Marine Technician")}
                        </p>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold border",
                        tech.isActive
                          ? "bg-emerald-500/10 text-emerald-700 border-emerald-300/40"
                          : "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-300/40",
                      )}
                    >
                      {tech.isActive
                        ? (lang === "th" ? "พร้อมรับงาน" : "Active")
                        : (lang === "th" ? "พักงาน / ลา" : "Inactive")}
                    </span>
                  </div>

                  {/* Specialization */}
                  <div className="mt-4 rounded-(--radius-md) border border-line bg-chrome/50 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      {lang === "th" ? "ความเชี่ยวชาญเฉพาะทาง" : "Specialization"}
                    </p>
                    <p className="mt-1 text-[13px] font-medium text-ink leading-snug">
                      {profile?.specialization?.[lang] ?? (lang === "th" ? "ไม่ระบุความเชี่ยวชาญ" : "Specialization not provided")}
                    </p>
                    {(profile?.workingHours || profile?.yearsOfExperience !== undefined) && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-faint">
                        <Clock className="h-3 w-3 text-accent" />
                        {profile.workingHours && (
                          <span>{lang === "th" ? "รอบเวลาทำงาน:" : "Working Shift:"} {profile.workingHours}</span>
                        )}
                        {profile.yearsOfExperience !== undefined && (
                          <span className="text-ink-muted">
                            {profile.workingHours ? "· " : ""}{profile.yearsOfExperience} {lang === "th" ? "ปีประสบการณ์" : "yrs exp"}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Skills tags */}
                  {profile?.skills && profile.skills.length > 0 && (
                    <div className="mt-3.5 space-y-1.5">
                      <p className="text-[11px] font-medium text-ink-muted">
                        {lang === "th" ? "ทักษะและความเชี่ยวชาญ:" : "Skills:"}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {profile.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded bg-accent-tint/60 px-2 py-0.5 text-[10px] font-medium text-accent"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Certifications */}
                  {profile?.certifications && profile.certifications.length > 0 && (
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-muted">
                      <Award className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                      <span className="truncate">{profile.certifications.join(", ")}</span>
                    </div>
                  )}

                  {/* Active Dispatches & Work Dates Preview */}
                  {activeJobs.length > 0 ? (
                    <div
                      onClick={() => setSelectedTechForSchedule(tech)}
                      className="mt-4 rounded-(--radius-md) border border-accent/25 bg-accent-tint/25 p-3 cursor-pointer hover:border-accent hover:shadow-xs hover:bg-accent-tint/40 transition group"
                      title={lang === "th" ? "คลิกเพื่อดูรายละเอียดตารางงานตามวันที่" : "Click to view full work schedule by dates"}
                    >
                      <div className="flex items-center justify-between text-[11px] font-bold text-accent">
                        <span className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          <span>{lang === "th" ? "ตารางวันปฏิบัติงาน" : "Assigned Work Dates"}</span>
                        </span>
                        <span className="rounded bg-accent/15 px-1.5 py-0.2 text-[10px] font-mono">
                          {Array.from(new Set(activeJobs.map((j) => j.date))).length} {lang === "th" ? "วัน" : "days"} · {activeJobs.length} {lang === "th" ? "กะ" : "shifts"}
                        </span>
                      </div>

                      {/* Unique Dates Chips Strip */}
                      <div className="mt-2 flex items-center gap-1 flex-wrap">
                        {Array.from(new Set(activeJobs.map((j) => j.date)))
                          .sort()
                          .slice(0, 4)
                          .map((dateStr) => {
                            const dateMeta = parseAndFormatWorkDate(dateStr, lang);
                            return (
                              <span
                                key={dateStr}
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[10px] font-mono font-medium border",
                                  dateMeta.isToday
                                    ? "bg-accent text-white border-accent font-bold"
                                    : "bg-surface text-ink border-line",
                                )}
                              >
                                {dateMeta.monthDay} {dateMeta.isToday ? `(${lang === "th" ? "วันนี้" : "Today"})` : ""}
                              </span>
                            );
                          })}
                        {Array.from(new Set(activeJobs.map((j) => j.date))).length > 4 && (
                          <span className="text-[10px] text-ink-muted font-mono">
                            +{Array.from(new Set(activeJobs.map((j) => j.date))).length - 4} {lang === "th" ? "วัน" : "more"}
                          </span>
                        )}
                      </div>

                      {/* Shifts Preview with Specific Date */}
                      <div className="mt-2.5 space-y-1.5 border-t border-accent/20 pt-2">
                        {activeJobs.slice(0, 2).map((j) => {
                          const dateMeta = parseAndFormatWorkDate(j.date, lang);
                          return (
                            <div key={j.id} className="text-[11.5px] text-ink flex items-baseline justify-between gap-1.5">
                              <span className="truncate max-w-[175px] text-ink">
                                <span className="font-mono text-accent font-semibold mr-1">{dateMeta.monthDay}:</span>
                                {j.taskDescription}
                              </span>
                              <span className="font-mono text-ink-muted text-[10.5px] shrink-0 font-medium">
                                {j.startTime}-{j.endTime}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Action Prompt */}
                      <div className="mt-2 text-right">
                        <span className="text-[11px] font-semibold text-accent group-hover:underline inline-flex items-center gap-0.5">
                          <span>{lang === "th" ? `ดูรายละเอียดทุกวัน (${activeJobs.length} รายการ)` : `View all dates (${activeJobs.length})`}</span>
                          <span>→</span>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-(--radius-md) border border-dashed border-line bg-surface/50 p-2.5 text-[11px] text-ink-muted flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{lang === "th" ? "ว่างพร้อมรับงาน" : "Available for assignment"}</span>
                      </span>
                      <span className="font-mono text-ink-faint">08:00 - 17:00</span>
                    </div>
                  )}
                </div>

                {/* Bottom Contact Bar */}
                <div className="mt-5 border-t border-line pt-3 flex items-center justify-between text-[11px] text-ink-muted">
                  <div className="flex items-center gap-3">
                    {profile?.phone && (
                      <a
                        href={`tel:${profile.phone}`}
                        className="flex items-center gap-1 hover:text-accent transition"
                        title={profile.phone}
                      >
                        <Phone className="h-3 w-3 text-ink-faint" />
                        <span>{profile.phone}</span>
                      </a>
                    )}
                  </div>

                  {profile?.email && (
                    <a
                      href={`mailto:${profile.email}`}
                      className="hover:text-accent transition"
                      title={profile.email}
                    >
                      <Mail className="h-3.5 w-3.5 text-ink-faint" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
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
            setInspectedWo(null);
            setInspectedTech(null);
          }
        }}
        onDispatch={(wo, techId) => {
          setInspectedWo(null);
          setInspectedTech(null);
          setDispatchTarget({ wo, techId });
        }}
        onEditDispatch={(wo, dispatch) => {
          setInspectedWo(null);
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
