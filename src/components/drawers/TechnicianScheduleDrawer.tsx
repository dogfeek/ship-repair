import { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { ConfirmPopover } from "@/components/ui/ConfirmPopover.tsx";
import {
  Calendar,
  Clock,
  Wrench,
  User,
  Ship,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  ExternalLink,
  Search,
  X,
  Phone,
  Briefcase,
  Layers,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  type TechnicianDispatch,
  DISPATCH_STATUS_LABELS,
  DISPATCH_ROLE_LABELS,
  type DispatchRole,
  type DispatchStatus,
  useDeleteDispatch,
  useClearTechnicianDispatches,
} from "@/api/technician-dispatches.ts";
import { type TeamMember } from "@/api/team-members.ts";
import { useLanguage } from "@/contexts/language.tsx";
import { cn } from "@/lib/utils.ts";

export function parseAndFormatWorkDate(dateStr: string, lang: "th" | "en") {
  try {
    const d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) {
      return { fullDate: dateStr, relative: "", dayOfWeek: "", monthDay: dateStr, isToday: false, isUpcoming: false };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);

    const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    let relative = "";
    if (diffDays === 0) relative = lang === "th" ? "วันนี้" : "Today";
    else if (diffDays === 1) relative = lang === "th" ? "พรุ่งนี้" : "Tomorrow";
    else if (diffDays === -1) relative = lang === "th" ? "เมื่อวาน" : "Yesterday";
    else if (diffDays > 1) relative = lang === "th" ? `อีก ${diffDays} วัน` : `In ${diffDays} days`;
    else relative = lang === "th" ? `${Math.abs(diffDays)} วันก่อน` : `${Math.abs(diffDays)} days ago`;

    const dayOfWeek = d.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", { weekday: "long" });
    const fullDate = d.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    const monthDay = d.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", {
      month: "short",
      day: "numeric",
    });

    return {
      fullDate,
      relative,
      dayOfWeek,
      monthDay,
      isToday: diffDays === 0,
      isUpcoming: diffDays >= 0,
    };
  } catch {
    return { fullDate: dateStr, relative: "", dayOfWeek: "", monthDay: dateStr, isToday: false, isUpcoming: false };
  }
}

export function TechnicianScheduleDrawer({
  open,
  onOpenChange,
  technician,
  dispatches = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  technician: TeamMember | null;
  dispatches: TechnicianDispatch[];
}) {
  const { lang, t } = useLanguage();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const deleteDispatch = useDeleteDispatch();
  const clearDispatches = useClearTechnicianDispatches();

  const profile = technician?.profile;

  const handleDeleteShift = async (shiftId: string) => {
    try {
      await deleteDispatch.mutateAsync(shiftId);
      toast.success(lang === "th" ? "ลบกะงานของช่างเรียบร้อยแล้ว" : "Shift deleted successfully");
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาดในการลบกะงาน" : "Failed to delete shift");
    }
  };

  const handleClearAllShifts = async () => {
    if (!technician) return;
    try {
      const res = await clearDispatches.mutateAsync(technician.id);
      toast.success(
        lang === "th"
          ? `ล้างกะงานของ ${technician.name} ทั้งหมดเรียบร้อยแล้ว (${res.removedCount} รายการ)`
          : `Cleared all shifts for ${technician.name} (${res.removedCount} items)`,
      );
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาดในการล้างกะงาน" : "Failed to clear shifts");
    }
  };

  // Filter and sort dispatches
  const filteredDispatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dispatches
      .filter((d) => {
        const matchQuery =
          !q ||
          d.taskDescription.toLowerCase().includes(q) ||
          d.date.includes(q) ||
          d.workOrderNumber?.toLowerCase().includes(q) ||
          d.workOrderTitle?.toLowerCase().includes(q) ||
          d.vesselName?.toLowerCase().includes(q) ||
          d.jobCode.toLowerCase().includes(q);

        const matchStatus = statusFilter === "all" || d.status === statusFilter;
        return matchQuery && matchStatus;
      })
      .sort((a, b) => {
        // Sort chronologically by date then startTime
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.startTime.localeCompare(b.startTime);
      });
  }, [dispatches, search, statusFilter]);

  // Group dispatches by date
  const groupedByDate = useMemo(() => {
    const map = new Map<string, TechnicianDispatch[]>();
    for (const d of filteredDispatches) {
      if (!map.has(d.date)) map.set(d.date, []);
      map.get(d.date)!.push(d);
    }
    // Return array of entries sorted by date
    return Array.from(map.entries()).sort(([dateA], [dateB]) => dateA.localeCompare(dateB));
  }, [filteredDispatches]);

  // Overall statistics for this technician
  const stats = useMemo(() => {
    const activeList = dispatches.filter((d) => d.status !== "cancelled");
    const uniqueDates = Array.from(new Set(activeList.map((d) => d.date)));
    const totalHours = activeList.reduce((sum, d) => sum + (d.hours || 0), 0);
    const uniqueVessels = Array.from(new Set(activeList.map((d) => d.vesselName).filter(Boolean)));
    const uniqueWorkOrders = Array.from(new Set(activeList.map((d) => d.workOrderId)));

    return {
      workDaysCount: uniqueDates.length,
      shiftsCount: activeList.length,
      totalHours,
      vesselsCount: uniqueVessels.length,
      workOrdersCount: uniqueWorkOrders.length,
    };
  }, [dispatches]);

  if (!technician) return null;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={
        lang === "th"
          ? `📅 ตารางวันปฏิบัติงานของช่าง: ${technician.name}`
          : `📅 Work Schedule & Dates: ${technician.name}`
      }
      subtitle={
        lang === "th"
          ? `รายละเอียดวันที่ได้รับมอบหมายงาน, กะเวลา, และใบสั่งงานที่รับผิดชอบ (มาตรฐาน 08:00 - 17:00 น.)`
          : `Assigned operating dates, working shifts, and assigned work orders (Standard 08:00 - 17:00)`
      }
      width="720px"
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-between">
          <div className="text-[11px] text-ink-muted flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-accent" />
            <span>{lang === "th" ? "เวลาทำงานปกติ 08:00 - 17:00 น. (พัก 12:00 - 13:00 น.)" : "Standard Shift 08:00 - 17:00 (Lunch 12:00 - 13:00)"}</span>
          </div>
          <Button variant="ghost" onClick={requestClose}>
            {lang === "th" ? "ปิดหน้าต่าง" : "Close"}
          </Button>
        </div>
      )}
    >
      <div className="space-y-4.5">
        {/* ============================================================== */}
        {/* TECHNICIAN PROFILE HERO (60-30-10 Marine Command Deck)         */}
        {/* ============================================================== */}
        <div className="rounded-(--radius-lg) border border-[#0b1b33]/20 bg-[#0b1b33] p-4 text-white shadow-sm relative overflow-hidden">
          <div className="absolute -right-6 -bottom-6 w-32 h-32 rounded-full bg-[#40E0D0]/10 blur-2xl pointer-events-none" />

          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="flex h-11 px-3 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white font-mono text-[13px] font-bold shadow-2xs">
                <Wrench className="h-4 w-4 mr-1.5 text-[#40E0D0]" />
                <span>{profile?.employeeCode ? `#${profile.employeeCode}` : `#TECH-${technician.id.slice(0, 4)}`}</span>
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-[18px] font-bold text-white tracking-tight">{technician.name}</h3>
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-400/30">
                    {technician.isActive ? (lang === "th" ? "พร้อมปฏิบัติงาน" : "Active Crew") : (lang === "th" ? "พักงาน" : "Inactive")}
                  </span>
                </div>
                <p className="text-[12px] font-medium text-[#40E0D0]">
                  {profile?.roleTitle[lang] ?? "Marine Technician"} · {profile?.specialization[lang] ?? "ช่างซ่อมเรือ"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {profile?.phone && (
                <a
                  href={`tel:${profile.phone}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] text-white hover:bg-white/20 hover:text-[#40E0D0] transition"
                >
                  <Phone className="h-3 w-3 text-[#40E0D0]" />
                  <span className="font-mono">{profile.phone}</span>
                </a>
              )}

              {dispatches.length > 0 && (
                <ConfirmPopover
                  trigger={
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/30 transition cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3 text-rose-300" />
                      <span>{lang === "th" ? "ล้างกะงานทั้งหมด" : "Clear All Shifts"}</span>
                    </button>
                  }
                  title={lang === "th" ? `ล้างกะงานทั้งหมดของ ${technician.name}?` : `Clear all shifts for ${technician.name}?`}
                  description={
                    lang === "th"
                      ? `ต้องการลบกะงานทั้งหมด (${dispatches.length} รายการ) ออกจากตารางเวลาของ ${technician.name} ใช่หรือไม่?`
                      : `Remove all ${dispatches.length} shifts from this technician's schedule?`
                  }
                  confirmLabel={lang === "th" ? "ล้างกะงานทั้งหมด" : "Clear All"}
                  loading={clearDispatches.isPending}
                  onConfirm={handleClearAllShifts}
                />
              )}
            </div>
          </div>

          {/* 4 Quick Metric Pills */}
          <div className="mt-4 pt-3.5 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="rounded border border-white/10 bg-white/5 p-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-white/60">
                {lang === "th" ? "วันที่มีงาน" : "Work Days"}
              </div>
              <div className="text-[18px] font-mono font-bold text-[#40E0D0] mt-0.5">
                {stats.workDaysCount} <span className="text-[11px] font-normal text-white/70">{lang === "th" ? "วัน" : "days"}</span>
              </div>
            </div>

            <div className="rounded border border-white/10 bg-white/5 p-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-white/60">
                {lang === "th" ? "กะงานทั้งหมด" : "Total Shifts"}
              </div>
              <div className="text-[18px] font-mono font-bold text-white mt-0.5">
                {stats.shiftsCount} <span className="text-[11px] font-normal text-white/70">{lang === "th" ? "กะ" : "shifts"}</span>
              </div>
            </div>

            <div className="rounded border border-white/10 bg-white/5 p-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-white/60">
                {lang === "th" ? "ชั่วโมงรวม" : "Total Hours"}
              </div>
              <div className="text-[18px] font-mono font-bold text-amber-400 mt-0.5">
                {stats.totalHours} <span className="text-[11px] font-normal text-white/70">{lang === "th" ? "ชม." : "hrs"}</span>
              </div>
            </div>

            <div className="rounded border border-white/10 bg-white/5 p-2">
              <div className="text-[10px] font-medium uppercase tracking-wider text-white/60">
                {lang === "th" ? "ใบสั่งงาน" : "Work Orders"}
              </div>
              <div className="text-[18px] font-mono font-bold text-white mt-0.5">
                {stats.workOrdersCount} <span className="text-[11px] font-normal text-white/70">{lang === "th" ? "ใบงาน" : "WOs"}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* FILTER BAR                                                     */}
        {/* ============================================================== */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line pb-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === "th" ? "ค้นหาวันที่, ชื่องาน, เรือ, ใบสั่งงาน…" : "Search date, task, vessel, WO…"}
              className="h-8.5 pl-8 pr-7 text-xs bg-surface"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: "all", labelTh: "ทั้งหมด", labelEn: "All", count: dispatches.length },
              { id: "in_progress", labelTh: "กำลังทำ", labelEn: "Active", count: dispatches.filter((d) => d.status === "in_progress").length },
              { id: "scheduled", labelTh: "ตามแผน", labelEn: "Scheduled", count: dispatches.filter((d) => d.status === "scheduled").length },
              { id: "completed", labelTh: "เสร็จสิ้น", labelEn: "Done", count: dispatches.filter((d) => d.status === "completed").length },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer flex items-center gap-1 shrink-0",
                  statusFilter === tab.id
                    ? "bg-[#0b1b33] text-white"
                    : "bg-surface text-ink-muted hover:bg-chrome border border-line",
                )}
              >
                <span>{lang === "th" ? tab.labelTh : tab.labelEn}</span>
                <span className="font-mono text-[10px] opacity-80">({tab.count})</span>
              </button>
            ))}
          </div>
        </div>

        {/* ============================================================== */}
        {/* GROUPED BY WORK DATES TIMELINE                                 */}
        {/* ============================================================== */}
        {groupedByDate.length === 0 ? (
          <div className="rounded-(--radius-lg) border border-dashed border-line bg-surface/60 p-10 text-center text-ink-muted">
            <Calendar className="mx-auto h-10 w-10 text-ink-faint" />
            <h4 className="mt-3 text-[14px] font-semibold text-ink">
              {lang === "th" ? "ไม่พบวันปฏิบัติงานที่ตรงกับเงื่อนไข" : "No scheduled work dates found"}
            </h4>
            <p className="mt-1 text-[12px] text-ink-faint max-w-sm mx-auto">
              {lang === "th"
                ? "ช่างท่านนี้ยังไม่มีคิวงานที่ตรงกับตัวกรอง คุณสามารถจ่ายงานได้ผ่านหน้าใบสั่งงานของเรือแต่ละลำ"
                : "No shifts match your filter. You can assign shifts through the work order detail page."}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedByDate.map(([dateKey, dayShifts]) => {
              const dateMeta = parseAndFormatWorkDate(dateKey, lang);
              const dayTotalHours = dayShifts.reduce((sum, s) => sum + (s.hours || 0), 0);

              return (
                <div key={dateKey} className="space-y-2.5">
                  {/* Date Group Header */}
                  <div
                    className={cn(
                      "flex items-center justify-between rounded-(--radius-md) px-3.5 py-2 border transition",
                      dateMeta.isToday
                        ? "border-[#40E0D0]/50 bg-[#40E0D0]/10 text-ink"
                        : "border-line bg-chrome/60 text-ink",
                    )}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <Calendar className={cn("h-4 w-4", dateMeta.isToday ? "text-accent" : "text-ink-muted")} />
                      <span className="font-bold text-[13.5px] text-ink">{dateMeta.fullDate}</span>
                      <span className="text-[12px] text-ink-muted">({dateMeta.dayOfWeek})</span>

                      {dateMeta.relative && (
                        <span
                          className={cn(
                            "rounded px-2 py-0.5 text-[10.5px] font-bold uppercase",
                            dateMeta.isToday
                              ? "bg-accent text-white"
                              : dateMeta.isUpcoming
                                ? "bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-400/30"
                                : "bg-slate-500/10 text-slate-600 border border-slate-300/40",
                          )}
                        >
                          {dateMeta.relative}
                        </span>
                      )}
                    </div>

                    <div className="font-mono text-[11.5px] text-ink-muted font-semibold flex items-center gap-2">
                      <span>{dayShifts.length} {lang === "th" ? "กะงาน" : "shifts"}</span>
                      <span className="text-ink-faint">·</span>
                      <span className="text-accent font-bold">{dayTotalHours} {lang === "th" ? "ชม." : "hrs"}</span>
                    </div>
                  </div>

                  {/* Shifts on this specific day */}
                  <div className="space-y-2 pl-1.5 sm:pl-2">
                    {dayShifts.map((shift) => {
                      const roleKey = shift.role as DispatchRole;
                      const roleLabel = DISPATCH_ROLE_LABELS[roleKey]
                        ? DISPATCH_ROLE_LABELS[roleKey][lang]
                        : shift.role;
                      const statusInfo =
                        DISPATCH_STATUS_LABELS[shift.status] ?? DISPATCH_STATUS_LABELS.scheduled;

                      return (
                        <div
                          key={shift.id}
                          className="rounded-(--radius-md) border border-line bg-surface p-3.5 shadow-2xs hover:border-accent/40 transition group"
                        >
                          {/* Top Row: Time, Role, Status */}
                          <div className="flex items-start justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              {/* Time Pill */}
                              <div className="inline-flex items-center gap-1 rounded bg-[#0b1b33] px-2.5 py-1 text-white font-mono text-[11.5px] font-bold shadow-2xs">
                                {shift.slotType === "morning" && <Sunrise className="h-3 w-3 text-[#40E0D0]" />}
                                {shift.slotType === "afternoon" && <Sunset className="h-3 w-3 text-amber-400" />}
                                {shift.slotType === "full_day" && <Sun className="h-3 w-3 text-[#40E0D0]" />}
                                {shift.slotType === "custom" && <Moon className="h-3 w-3 text-purple-300" />}
                                <span>
                                  {shift.startTime} - {shift.endTime} {lang === "th" ? "น." : ""}
                                </span>
                                <span className="text-white/60 font-normal">({shift.hours}h)</span>
                              </div>

                              <span className="text-[11.5px] font-semibold text-ink bg-chrome px-2 py-0.5 rounded border border-line">
                                {roleLabel}
                              </span>

                              {shift.jobCode && (
                                <span className="font-mono text-[10.5px] text-ink-muted">
                                  #{shift.jobCode}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <span className={cn("rounded px-2 py-0.5 text-[10.5px] font-bold border", statusInfo.color)}>
                                {statusInfo[lang]}
                              </span>

                              <ConfirmPopover
                                trigger={
                                  <button
                                    type="button"
                                    className="flex h-6 w-6 items-center justify-center rounded text-ink-faint hover:bg-rose-500/10 hover:text-rose-500 transition cursor-pointer"
                                    title={lang === "th" ? "ลบกะงานนี้ออกจากตารางช่าง" : "Remove shift"}
                                    aria-label={t.common.delete}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                }
                                title={lang === "th" ? "ยืนยันการลบกะงานนี้?" : "Delete this shift?"}
                                description={
                                  lang === "th"
                                    ? `ต้องการลบกะงานวันที่ ${shift.date} (${shift.startTime} - ${shift.endTime} น.) ออกจากตารางของ ${technician.name} ใช่หรือไม่?`
                                    : `Are you sure you want to remove this shift on ${shift.date}?`
                                }
                                loading={deleteDispatch.isPending}
                                onConfirm={() => handleDeleteShift(shift.id)}
                              />
                            </div>
                          </div>

                          {/* Task Description */}
                          <p className="mt-2 text-[12.5px] font-medium text-ink leading-relaxed">
                            {shift.taskDescription}
                          </p>

                          {/* Work Order, Vessel & Location Footer */}
                          <div className="mt-2.5 pt-2 border-t border-line/60 flex items-center justify-between text-[11px] text-ink-muted flex-wrap gap-2">
                            <div className="flex items-center gap-3 flex-wrap">
                              {shift.vesselName && (
                                <span className="flex items-center gap-1 font-semibold text-ink">
                                  <Ship className="h-3 w-3 text-accent" />
                                  <span>{shift.vesselName}</span>
                                </span>
                              )}

                              {shift.workOrderNumber && (
                                <span className="font-mono text-ink-muted">
                                  {shift.workOrderNumber} {shift.workOrderTitle ? `· ${shift.workOrderTitle}` : ""}
                                </span>
                              )}

                              {shift.location && (
                                <span className="flex items-center gap-1 text-ink-faint">
                                  <MapPin className="h-3 w-3" />
                                  <span>{shift.location.replace(/_/g, " ")}</span>
                                </span>
                              )}
                            </div>

                            {shift.workOrderId && shift.projectId && (
                              <Link
                                to={
                                  shift.vesselId
                                    ? `/vessels/${shift.vesselId}/projects/${shift.projectId}/work-orders/${shift.workOrderId}`
                                    : `/vessels`
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent hover:underline ml-auto"
                              >
                                <span>{lang === "th" ? "ไปที่ใบสั่งงาน" : "View Work Order"}</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
}
