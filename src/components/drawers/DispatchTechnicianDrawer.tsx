import { useEffect, useMemo, useState } from "react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { useTechnicians } from "@/api/team-members.ts";
import {
  useAllDispatches,
  useCreateDispatch,
  useUpdateDispatch,
  checkTechnicianScheduleConflict,
  generateJobCode,
  type TechnicianDispatch,
  DISPATCH_ROLES,
  DISPATCH_ROLE_LABELS,
  DISPATCH_LOCATIONS,
  TASK_INSTRUCTION_TEMPLATES,
  TIME_SLOT_OPTIONS,
  WORKING_HOURS,
  type DispatchRole,
  type DispatchStatus,
} from "@/api/technician-dispatches.ts";
import { useUpdateProjectWorkOrder } from "@/api/project-work-orders.ts";
import {
  Clock,
  Sun,
  Sunrise,
  Sunset,
  UserCheck,
  Wrench,
  Sparkles,
  MapPin,
  AlertTriangle,
  Ticket,
  ShieldAlert,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils.ts";

export function DispatchTechnicianDrawer({
  open,
  onOpenChange,
  workOrderId,
  projectId,
  vesselId,
  vesselName,
  workOrderNumber,
  workOrderTitle,
  currentTechnicianIds = [],
  editTarget,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderId: string;
  projectId: string;
  vesselId?: string;
  vesselName?: string;
  workOrderNumber?: string;
  workOrderTitle?: string;
  currentTechnicianIds?: string[];
  editTarget?: TechnicianDispatch | null;
}) {
  const { lang, t } = useLanguage();
  const { data: technicians = [] } = useTechnicians();
  const { data: allDispatches = [] } = useAllDispatches();
  const createDispatch = useCreateDispatch();
  const updateDispatch = useUpdateDispatch();
  const updateWorkOrder = useUpdateProjectWorkOrder(projectId, workOrderId);

  const activeTechnicians = useMemo(() => technicians.filter((m) => m.isActive), [technicians]);

  const todayStr = new Date().toISOString().split("T")[0];

  const [technicianId, setTechnicianId] = useState("");
  const [date, setDate] = useState(todayStr);
  const [slotType, setSlotType] = useState<"morning" | "afternoon" | "full_day" | "custom">("full_day");
  const [startTime, setStartTime] = useState<string>(WORKING_HOURS.START);
  const [endTime, setEndTime] = useState<string>(WORKING_HOURS.END);
  const [role, setRole] = useState<DispatchRole>("mechanical");
  const [location, setLocation] = useState("main_engine_room");
  const [taskDescription, setTaskDescription] = useState("");
  const [status, setStatus] = useState<DispatchStatus>("scheduled");

  useEffect(() => {
    if (!open) return;
    if (editTarget) {
      setTechnicianId(editTarget.technicianId);
      setDate(editTarget.date);
      setSlotType(editTarget.slotType);
      setStartTime(editTarget.startTime);
      setEndTime(editTarget.endTime);
      setRole((editTarget.role as DispatchRole) || "mechanical");
      setLocation(editTarget.location ?? "main_engine_room");
      setTaskDescription(editTarget.taskDescription);
      setStatus(editTarget.status);
    } else {
      // Intelligently select the first available technician who isn't double-booked
      const firstFree = activeTechnicians.find((t) => {
        const conf = checkTechnicianScheduleConflict({
          technicianId: t.id,
          date: todayStr,
          startTime: WORKING_HOURS.START,
          endTime: WORKING_HOURS.END,
          dispatches: allDispatches,
        });
        return !conf;
      });

      setTechnicianId(firstFree?.id ?? activeTechnicians[0]?.id ?? "");
      setDate(todayStr);
      setSlotType("full_day");
      setStartTime(WORKING_HOURS.START);
      setEndTime(WORKING_HOURS.END);
      setRole("mechanical");
      setLocation("main_engine_room");
      setTaskDescription("");
      setStatus("scheduled");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editTarget, open]);

  const selectPresetSlot = (type: "morning" | "afternoon" | "full_day") => {
    setSlotType(type);
    if (type === "morning") {
      setStartTime(WORKING_HOURS.MORNING_START); // 08:00
      setEndTime(WORKING_HOURS.MORNING_END); // 12:00
    } else if (type === "afternoon") {
      setStartTime(WORKING_HOURS.AFTERNOON_START); // 13:00
      setEndTime(WORKING_HOURS.AFTERNOON_END); // 17:00
    } else {
      setStartTime(WORKING_HOURS.START); // 08:00
      setEndTime(WORKING_HOURS.END); // 17:00
    }
  };

  const calculatedHours = useMemo(() => {
    if (!startTime || !endTime || startTime === endTime) return 0;
    const [sh, sm] = startTime.split(":").map(Number);
    const [eh, em] = endTime.split(":").map(Number);
    let diff = eh * 60 + em - (sh * 60 + sm);
    if (diff < 0) diff += 24 * 60;
    if (sh <= 12 && eh >= 13 && diff >= 300) {
      diff -= 60;
    }
    return Math.max(0.5, Math.round((diff / 60) * 10) / 10);
  }, [startTime, endTime]);

  const handleCustomTime = (start: string, end: string) => {
    setSlotType("custom");
    setStartTime(start);
    setEndTime(end);
  };

  const conflict = useMemo(() => {
    if (!technicianId || !date || !startTime || !endTime) return null;
    return checkTechnicianScheduleConflict({
      technicianId,
      date,
      startTime,
      endTime,
      excludeDispatchId: editTarget?.id,
      dispatches: allDispatches,
    });
  }, [technicianId, date, startTime, endTime, editTarget?.id, allDispatches]);

  const techConflictMap = useMemo(() => {
    const map = new Map<string, TechnicianDispatch>();
    for (const tech of activeTechnicians) {
      const conf = checkTechnicianScheduleConflict({
        technicianId: tech.id,
        date,
        startTime,
        endTime,
        excludeDispatchId: editTarget?.id,
        dispatches: allDispatches,
      });
      if (conf) map.set(tech.id, conf);
    }
    return map;
  }, [activeTechnicians, date, startTime, endTime, editTarget?.id, allDispatches]);

  const { availableTechs, busyTechs } = useMemo(() => {
    const available: typeof activeTechnicians = [];
    const busy: typeof activeTechnicians = [];
    for (const tech of activeTechnicians) {
      if (techConflictMap.has(tech.id)) {
        busy.push(tech);
      } else {
        available.push(tech);
      }
    }
    return { availableTechs: available, busyTechs: busy };
  }, [activeTechnicians, techConflictMap]);

  const previewJobCode = useMemo(() => {
    if (editTarget?.jobCode) return editTarget.jobCode;
    const tech = activeTechnicians.find((t) => t.id === technicianId);
    return generateJobCode(date, workOrderNumber, tech?.name);
  }, [editTarget, date, workOrderNumber, technicianId, activeTechnicians]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!technicianId) {
      toast.error(lang === "th" ? "กรุณาเลือกช่างเทคนิค" : "Please select a technician");
      return;
    }

    if (!date) {
      toast.error(lang === "th" ? "กรุณาระบุวันที่" : "Please select a date");
      return;
    }

    if (!location.trim()) {
      toast.error(lang === "th" ? "กรุณาเลือกจุดหน้างานบนเรือ (Work Location)" : "Please select work location");
      return;
    }

    if (startTime === endTime) {
      toast.error(lang === "th" ? "เวลาเริ่มต้นและเวลาสิ้นสุดต้องไม่ตรงกัน" : "Start time and end time cannot be the same");
      return;
    }

    if (slotType !== "custom" && startTime > endTime) {
      toast.error(
        lang === "th"
          ? `เวลาเริ่มต้น (${startTime}) ต้องมาก่อนเวลาสิ้นสุด (${endTime}) หรือเลือกกะแบบกำหนดเอง`
          : `Start time (${startTime}) must be earlier than end time (${endTime})`,
      );
      return;
    }

    if (conflict) {
      toast.error(
        lang === "th"
          ? `ไม่สามารถมอบหมายงานได้: ช่าง ${conflict.technicianName} ติดงาน${conflict.vesselName ? ` ที่เรือ "${conflict.vesselName}"` : ""} (${conflict.startTime} - ${conflict.endTime} น.)`
          : `Cannot dispatch: ${conflict.technicianName} is already assigned (${conflict.startTime} - ${conflict.endTime})`,
      );
      return;
    }

    const techObj = activeTechnicians.find((t) => t.id === technicianId);
    const techName = techObj?.name ?? editTarget?.technicianName ?? "Technician";

    try {
      if (editTarget) {
        await updateDispatch.mutateAsync({
          id: editTarget.id,
          technicianId,
          technicianName: techName,
          vesselId,
          vesselName,
          workOrderNumber,
          workOrderTitle,
          date,
          startTime,
          endTime,
          slotType,
          role,
          location,
          taskDescription,
          status,
        });
        toast.success(lang === "th" ? "อัปเดตการมอบหมายงานเรียบร้อย" : "Dispatch updated successfully");
      } else {
        await createDispatch.mutateAsync({
          workOrderId,
          projectId,
          vesselId,
          vesselName,
          workOrderNumber,
          workOrderTitle,
          jobCode: previewJobCode,
          technicianId,
          technicianName: techName,
          date,
          startTime,
          endTime,
          slotType,
          role,
          location,
          taskDescription: taskDescription.trim() || (lang === "th" ? "ปฏิบัติงานตามใบสั่งงาน" : "Work according to work order instructions"),
          status,
        });

        // Ensure this technician is registered in the Work Order (both assignedTo and technicianIds)
        try {
          await updateWorkOrder.mutateAsync({
            assignedTo: technicianId,
            technicianIds: currentTechnicianIds.includes(technicianId)
              ? currentTechnicianIds
              : [...currentTechnicianIds, technicianId],
          });
        } catch {
          // non-fatal if backend network error
        }

        toast.success(
          lang === "th"
            ? `กระจายงานให้ช่าง ${techName} (${previewJobCode}) เรียบร้อย`
            : `Assigned ${techName} (${previewJobCode}) successfully`,
        );
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (lang === "th" ? "เกิดข้อผิดพลาดในการบันทึก" : "Failed to save dispatch"));
    }
  };

  const selectedTech = activeTechnicians.find((t) => t.id === technicianId);
  const isPending = createDispatch.isPending || updateDispatch.isPending;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      width="920px"
      title={
        editTarget
          ? (lang === "th" ? "✏️ แก้ไขการจ่ายงานช่าง" : "✏️ Edit Technician Dispatch")
          : (lang === "th" ? "👷 จ่ายงาน & ออก Job Code ให้ช่าง" : "Dispatch & Assign Technician")
      }
      subtitle={
        workOrderNumber
          ? `${lang === "th" ? "ใบสั่งงาน" : "Work Order"} #${workOrderNumber}: ${workOrderTitle ?? ""}`
          : undefined
      }
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-between">
          <div className="hidden sm:flex items-center gap-2 text-[12px] text-ink-muted">
            <Clock className="h-4 w-4 text-accent shrink-0" />
            <span>
              {lang === "th"
                ? "เวลากะงานมาตรฐาน 08:00 - 17:00 น. (ปรับล่วงเวลา/โอทีได้ตามจริง)"
                : "Shift standard: 08:00 - 17:00 (overtime & custom hours supported)"}
            </span>
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            <Button
              type="button"
              variant="ghost"
              onClick={requestClose}
              disabled={isPending}
              className="text-[13px] h-9.5 px-4"
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              form="dispatch-tech-form"
              disabled={isPending || Boolean(conflict)}
              className={cn(
                "gap-2 text-[13px] font-semibold h-9.5 px-5 shadow-sm text-white",
                conflict
                  ? "opacity-50 cursor-not-allowed bg-rose-600 hover:bg-rose-600"
                  : "bg-accent hover:bg-accent/90",
              )}
              title={
                conflict
                  ? (lang === "th" ? "ไม่สามารถบันทึกได้เนื่องจากเวลาชนกัน" : "Cannot save due to schedule conflict")
                  : undefined
              }
            >
              <Wrench className="h-4 w-4" />
              {isPending
                ? t.common.saving
                : editTarget
                  ? t.common.save
                  : (lang === "th" ? "จ่ายงานช่าง" : "Dispatch Technician")}
            </Button>
          </div>
        </div>
      )}
    >
      <form id="dispatch-tech-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Schedule Collision Alert Banner (High Visibility) */}
        {conflict && (
          <div className="rounded-(--radius-md) border border-rose-500/50 bg-rose-500/10 p-3.5 text-rose-700 dark:text-rose-300 space-y-1.5 animate-in fade-in duration-200 shadow-2xs">
            <div className="flex items-center gap-2 font-semibold text-[13px]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
              <span>
                {lang === "th"
                  ? "ตรวจพบตารางงานชนกัน (Schedule Collision Detected)"
                  : "Schedule Collision Detected"}
              </span>
            </div>
            <p className="text-[12px] leading-relaxed">
              {lang === "th"
                ? `ช่าง ${conflict.technicianName} มีคิวมอบหมายงาน${conflict.vesselName ? ` บนเรือ "${conflict.vesselName}"` : ""}${conflict.workOrderNumber ? ` (ใบสั่งงาน #${conflict.workOrderNumber})` : ""} ในวันที่ ${conflict.date} เวลา ${conflict.startTime} - ${conflict.endTime} น. อยู่แล้ว`
                : `Technician ${conflict.technicianName} is already assigned${conflict.vesselName ? ` to vessel "${conflict.vesselName}"` : ""}${conflict.workOrderNumber ? ` (WO #${conflict.workOrderNumber})` : ""} on ${conflict.date} from ${conflict.startTime} to ${conflict.endTime}.`}
            </p>
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {lang === "th"
                ? "⚠️ ระบบป้องกันไม่ให้ช่างคนเดียวกันรับงานซ้อนในเวลาเดียวกัน กรุณาเลือกช่างคนอื่น หรือปรับเปลี่ยนช่วงเวลากะงาน"
                : "Double-booking across vessels is prevented. Please select another technician or adjust shift hours."}
            </p>
          </div>
        )}

        {/* 2-Column Balanced Form Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* ============================================================== */}
          {/* LEFT COLUMN: ช่างเทคนิค & ขอบเขตงาน (Technician & Assignment) */}
          {/* ============================================================== */}
          <div className="space-y-3.5 rounded-(--radius-lg) border border-line/70 bg-surface-subtle/30 p-4">
            <div className="flex items-center gap-2 pb-1 border-b border-line/50">
              <UserCheck className="h-4 w-4 text-accent" />
              <h3 className="text-[13px] font-bold text-ink">
                {lang === "th" ? "ข้อมูลช่าง & ขอบเขตงาน" : "Technician & Scope"}
              </h3>
            </div>

            {/* Select Technician */}
            <Field label={lang === "th" ? "เลือกช่างเทคนิค *" : "Select Technician *"}>
              <select
                value={technicianId}
                onChange={(e) => setTechnicianId(e.target.value)}
                className={cn(
                  "flex h-9.5 w-full rounded-(--radius-md) border bg-surface px-3 text-sm text-ink outline-none focus:border-focus-ring font-medium shadow-2xs truncate",
                  conflict ? "border-rose-500/70 bg-rose-500/5 text-rose-700 dark:text-rose-300" : "border-line",
                )}
              >
                {availableTechs.length > 0 && (
                  <optgroup label={lang === "th" ? `✅ ช่างที่ว่างพร้อมปฏิบัติงาน (${availableTechs.length})` : `✅ Available Technicians (${availableTechs.length})`}>
                    {availableTechs.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} {m.profile?.employeeCode ? `(#${m.profile.employeeCode})` : ""} — {m.profile?.roleTitle[lang] ?? "ช่างเทคนิค"}
                      </option>
                    ))}
                  </optgroup>
                )}

                {busyTechs.length > 0 && (
                  <optgroup label={lang === "th" ? `⚠️ ติดงานอื่นในเวลานี้ (${busyTechs.length})` : `⚠️ Busy / Assigned (${busyTechs.length})`}>
                    {busyTechs.map((m) => {
                      const conf = techConflictMap.get(m.id);
                      return (
                        <option key={m.id} value={m.id}>
                          ⚠️ [ติดงาน] {m.name} · {conf?.vesselName ? `เรือ ${conf.vesselName} ` : ""}({conf?.startTime}-{conf?.endTime})
                        </option>
                      );
                    })}
                  </optgroup>
                )}
              </select>
            </Field>

            {/* Technician Profile Snapshot Card */}
            {selectedTech?.profile && (
              <div
                className={cn(
                  "rounded-(--radius-md) border p-2.5 text-[11px] space-y-1 transition-colors",
                  conflict
                    ? "border-rose-500/40 bg-rose-500/5 text-rose-900 dark:text-rose-200"
                    : "border-line/60 bg-surface text-ink-muted",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink flex items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-block h-2 w-2 rounded-full",
                        conflict ? "bg-rose-500 animate-pulse" : "bg-emerald-500",
                      )}
                    />
                    {selectedTech.name}
                    {conflict ? (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.2 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        {lang === "th" ? "ติดงานเรืออื่น" : "Busy on other vessel"}
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        {lang === "th" ? "พร้อมรับงาน" : "Available"}
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[10px] text-ink-faint">
                    Code: #{selectedTech.profile.employeeCode || "N/A"}
                  </span>
                </div>
                <div className="text-[11px]">
                  <span className="text-ink-faint">{lang === "th" ? "ความเชี่ยวชาญ: " : "Specialty: "}</span>
                  {selectedTech.profile.specialization[lang]}
                </div>
                <div className="flex items-center justify-between text-[11px] pt-0.5 border-t border-line/40">
                  <span>📞 {selectedTech.profile.phone}</span>
                  <span>{lang === "th" ? `ประสบการณ์ ${selectedTech.profile.yearsOfExperience} ปี` : `${selectedTech.profile.yearsOfExperience} yrs exp.`}</span>
                </div>
              </div>
            )}

            {/* Role & Location (2 Sub-Columns) */}
            <div className="grid grid-cols-2 gap-3">
              <Field label={lang === "th" ? "บทบาทในงานนี้ *" : "Role / Function *"}>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as DispatchRole)}
                  className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-focus-ring"
                >
                  {DISPATCH_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {DISPATCH_ROLE_LABELS[r][lang]}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label={lang === "th" ? "ตำแหน่งบนเรือ *" : "Work Location *"}>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-focus-ring"
                >
                  {DISPATCH_LOCATIONS.map((loc) => (
                    <option key={loc.value} value={loc.value}>
                      {loc[lang]}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {/* Status & Job Code (2 Sub-Columns) */}
            <div className="grid grid-cols-2 gap-3 items-end">
              <Field label={lang === "th" ? "สถานะการมอบหมาย" : "Assignment Status"}>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DispatchStatus)}
                  className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-focus-ring"
                >
                  <option value="scheduled">{lang === "th" ? "ตามกำหนดการ" : "Scheduled"}</option>
                  <option value="in_progress">{lang === "th" ? "กำลังปฏิบัติงาน" : "In Progress"}</option>
                  <option value="completed">{lang === "th" ? "เสร็จสิ้น" : "Completed"}</option>
                  <option value="cancelled">{lang === "th" ? "ยกเลิก" : "Cancelled"}</option>
                </select>
              </Field>

              {/* Job Code Badge Box */}
              <div className="flex flex-col justify-end">
                <span className="text-[12px] font-medium text-ink-muted mb-1 block">
                  {lang === "th" ? "รหัส Job Code (เช็คอิน)" : "Job Code"}
                </span>
                <div className="flex h-9 items-center justify-between rounded-(--radius-md) border border-accent/40 bg-accent-tint/30 px-2.5">
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    <Ticket className="h-3.5 w-3.5 text-accent shrink-0" />
                    <span className="font-mono text-[11px] font-bold text-accent truncate">
                      {previewJobCode}
                    </span>
                  </div>
                  <span className="shrink-0 rounded bg-accent/20 px-1 py-0.5 text-[9px] font-semibold text-accent uppercase">
                    AUTO
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* ============================================================== */}
          {/* RIGHT COLUMN: วันที่และกำหนดเวลากะงาน (Schedule & Shift Time) */}
          {/* ============================================================== */}
          <div className="space-y-3.5 rounded-(--radius-lg) border border-line/70 bg-surface-subtle/30 p-4">
            <div className="flex items-center gap-2 pb-1 border-b border-line/50">
              <Clock className="h-4 w-4 text-accent" />
              <h3 className="text-[13px] font-bold text-ink">
                {lang === "th" ? "กำหนดวัน & เวลากะงาน" : "Date & Shift Schedule"}
              </h3>
            </div>

            {/* Date Picker */}
            <Field label={lang === "th" ? "วันที่มอบหมายงาน *" : "Dispatch Date *"}>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="h-9.5 text-sm"
              />
            </Field>

            {/* Working Shift Presets (Standard 3 shifts) */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-medium text-ink flex items-center justify-between">
                <span>{lang === "th" ? "ช่วงเวลากะงานมาตรฐาน *" : "Standard Shift Presets *"}</span>
                <span className="text-[10px] text-ink-faint">
                  {lang === "th" ? "คลิกเพื่อเลือกเวลาด่วน" : "Quick 1-click select"}
                </span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => selectPresetSlot("morning")}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-(--radius-md) border p-2 text-center transition cursor-pointer",
                    slotType === "morning"
                      ? "border-accent bg-accent-tint text-accent font-semibold shadow-xs"
                      : "border-line bg-surface text-ink-muted hover:border-accent/40 hover:text-ink",
                  )}
                >
                  <Sunrise className="h-3.5 w-3.5 text-blue-500" />
                  <span className="text-[11px]">{lang === "th" ? "ช่วงเช้า" : "Morning"}</span>
                  <span className="font-mono text-[10px] text-ink-faint">08:00-12:00</span>
                  <span className="text-[9px] text-ink-faint">(4 {t.common.hours})</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectPresetSlot("afternoon")}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-(--radius-md) border p-2 text-center transition cursor-pointer",
                    slotType === "afternoon"
                      ? "border-accent bg-accent-tint text-accent font-semibold shadow-xs"
                      : "border-line bg-surface text-ink-muted hover:border-accent/40 hover:text-ink",
                  )}
                >
                  <Sunset className="h-3.5 w-3.5 text-emerald-500" />
                  <span className="text-[11px]">{lang === "th" ? "ช่วงบ่าย" : "Afternoon"}</span>
                  <span className="font-mono text-[10px] text-ink-faint">13:00-17:00</span>
                  <span className="text-[9px] text-ink-faint">(4 {t.common.hours})</span>
                </button>

                <button
                  type="button"
                  onClick={() => selectPresetSlot("full_day")}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-(--radius-md) border p-2 text-center transition cursor-pointer",
                    slotType === "full_day"
                      ? "border-accent bg-accent-tint text-accent font-semibold shadow-xs"
                      : "border-line bg-surface text-ink-muted hover:border-accent/40 hover:text-ink",
                  )}
                >
                  <Sun className="h-3.5 w-3.5 text-amber-500" />
                  <span className="text-[11px]">{lang === "th" ? "เต็มวันปกติ" : "Full Day"}</span>
                  <span className="font-mono text-[10px] text-ink-faint">08:00-17:00</span>
                  <span className="text-[9px] text-ink-faint">(8 {t.common.hours})</span>
                </button>
              </div>
            </div>

            {/* Time Picker Inputs: 24-Hour Selection */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-medium text-ink">
                  {lang === "th" ? "กำหนดเวลาเริ่ม - สิ้นสุด (24 ชม.)" : "Work Hours (24-Hour)"}
                </label>
                {calculatedHours > 0 && (
                  <span className="text-[11px] font-mono text-accent font-semibold bg-accent-tint/60 px-2 py-0.5 rounded">
                    {lang === "th" ? `รวม: ${calculatedHours} ชม.` : `Total: ${calculatedHours} hrs`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-ink-muted block mb-1">
                    {lang === "th" ? "เวลาเริ่มงาน" : "Start Time"}
                  </label>
                  <select
                    value={startTime}
                    onChange={(e) => handleCustomTime(e.target.value, endTime)}
                    className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-focus-ring font-mono"
                  >
                    {TIME_SLOT_OPTIONS.slice(0, -1).map((tVal) => (
                      <option key={tVal} value={tVal}>
                        {tVal}{lang === "th" ? " น." : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-ink-muted block mb-1">
                    {lang === "th" ? "เวลาเสร็จงาน" : "End Time"}
                  </label>
                  <select
                    value={endTime}
                    onChange={(e) => handleCustomTime(startTime, e.target.value)}
                    className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-2.5 text-sm text-ink outline-none focus:border-focus-ring font-mono"
                  >
                    {TIME_SLOT_OPTIONS.slice(1).map((tVal) => (
                      <option key={tVal} value={tVal}>
                        {tVal}{lang === "th" ? " น." : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Standard Shift Notice */}
            <div className="flex items-center gap-2 rounded-(--radius-md) border border-line/60 bg-chrome/40 p-2 text-[11px] text-ink-muted">
              <Info className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>
                {lang === "th"
                  ? "กะปกติ 08:00 - 17:00 น. พักเที่ยง 12:00 - 13:00 น. ปรับเวลานอกกะหรือโอทีได้อิสระ"
                  : "Standard: 08:00 - 17:00 (Lunch 12:00-13:00). Custom OT hours supported."}
              </span>
            </div>
          </div>
        </div>

        {/* ============================================================== */}
        {/* FULL WIDTH: รายละเอียดงาน & คำสั่งช่าง (Task Instructions)      */}
        {/* ============================================================== */}
        <div className="space-y-2 rounded-(--radius-lg) border border-line/70 bg-surface-subtle/30 p-4">
          <div className="flex items-center justify-between">
            <label className="text-[12px] font-bold text-ink flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-accent" />
              <span>{lang === "th" ? "รายละเอียดงานที่มอบหมาย / คำสั่งช่าง *" : "Assigned Task Instructions *"}</span>
            </label>
            <span className="text-[11px] text-ink-faint flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-accent" />
              {lang === "th" ? "เลือกเทมเพลตคำสั่งงานด่วน:" : "Quick templates:"}
            </span>
          </div>

          {/* Quick Task Template Chips */}
          <div className="flex flex-wrap gap-1.5">
            {TASK_INSTRUCTION_TEMPLATES.map((tpl) => (
              <button
                key={tpl.labelEn}
                type="button"
                onClick={() => setTaskDescription(lang === "th" ? tpl.descTh : tpl.descEn)}
                className="rounded border border-line bg-surface px-2.5 py-1 text-[11px] text-ink-muted transition hover:border-accent hover:text-ink hover:bg-accent-tint/40 cursor-pointer shadow-2xs"
              >
                + {lang === "th" ? tpl.labelTh : tpl.labelEn}
              </button>
            ))}
          </div>

          <textarea
            value={taskDescription}
            onChange={(e) => setTaskDescription(e.target.value)}
            placeholder={
              lang === "th"
                ? "เช่น ตรวจสอบซีลเพลาใบจักรช่วงเช้า หรือคลิกเลือกเทมเพลตคำสั่งงานด้านบน..."
                : "e.g. Disassemble and inspect propeller shaft seal kit, or click a template above..."
            }
            rows={2}
            className="w-full rounded-(--radius-md) border border-line bg-surface px-3 py-2 text-[13px] text-ink focus:border-focus-ring focus:outline-hidden"
          />
        </div>
      </form>
    </Drawer>
  );
}
