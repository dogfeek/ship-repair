import { useEffect, useMemo, useState } from "react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { useTechnicians } from "@/api/team-members.ts";
import {
  useCreateDispatch,
  useUpdateDispatch,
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
import { Clock, Sun, Sunrise, Sunset, UserCheck, Wrench, Sparkles, MapPin } from "lucide-react";
import { cn } from "@/lib/utils.ts";

export function DispatchTechnicianDrawer({
  open,
  onOpenChange,
  workOrderId,
  projectId,
  workOrderNumber,
  workOrderTitle,
  currentTechnicianIds = [],
  editTarget,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workOrderId: string;
  projectId: string;
  workOrderNumber?: string;
  workOrderTitle?: string;
  currentTechnicianIds?: string[];
  editTarget?: TechnicianDispatch | null;
}) {
  const { lang, t } = useLanguage();
  const { data: technicians = [] } = useTechnicians();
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
      setTechnicianId(activeTechnicians[0]?.id ?? "");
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!technicianId) {
      toast.error(lang === "th" ? "กรุณาเลือกช่างเทคนิค" : "Please select a technician");
      return;
    }

    if (!date) {
      toast.error(lang === "th" ? "กรุณาระบุวันที่" : "Please select a date");
      return;
    }

    if (startTime === endTime) {
      toast.error(lang === "th" ? "เวลาเริ่มต้นและเวลาสิ้นสุดต้องไม่ตรงกัน" : "Start time and end time cannot be the same");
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

        // Ensure this technician is registered in the Work Order technicians list
        if (!currentTechnicianIds.includes(technicianId)) {
          try {
            await updateWorkOrder.mutateAsync({
              technicianIds: [...currentTechnicianIds, technicianId],
            });
          } catch {
            // non-fatal if backend network error
          }
        }

        toast.success(
          lang === "th"
            ? `กระจายงานให้ช่าง ${techName} (${startTime} - ${endTime}) เรียบร้อย`
            : `Assigned ${techName} (${startTime} - ${endTime}) successfully`,
        );
      }
      onOpenChange(false);
    } catch {
      toast.error(lang === "th" ? "เกิดข้อผิดพลาดในการบันทึก" : "Failed to save dispatch");
    }
  };

  const selectedTech = activeTechnicians.find((t) => t.id === technicianId);

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={
        editTarget
          ? (lang === "th" ? "แก้ไขการกระจายงานให้ช่าง" : "Edit Technician Dispatch")
          : (lang === "th" ? "กระจายงาน & มอบหมายงานช่าง" : "Dispatch & Assign Technician")
      }
      subtitle={
        workOrderNumber
          ? `${lang === "th" ? "ใบสั่งงาน" : "Work Order"} #${workOrderNumber}: ${workOrderTitle ?? ""}`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-1 flex-col justify-between space-y-6">
        <div className="space-y-5">
          {/* Working hours banner: 08:00 - 17:00 + Flexible custom & overtime hours */}
          <div className="flex items-center gap-2.5 rounded-(--radius-md) border border-accent/30 bg-accent-tint/60 p-3 text-accent">
            <Clock className="h-4 w-4 shrink-0" />
            <div className="text-[12px] leading-tight">
              <span className="font-semibold">
                {lang === "th"
                  ? "เวลาทำงานปกติ: 08:00 - 17:00 น. (หรือปรับเลือกเวลานอกกะ / โอทีได้ตามจริง)"
                  : "Standard Shift: 08:00 - 17:00 (Custom & Overtime hours supported)"}
              </span>
              <span className="block text-[11px] text-ink-muted mt-0.5">
                {lang === "th"
                  ? "เลือกช่วงเวลากะงานด้านล่าง หรือพิมพ์ระบุเวลาเริ่ม-สิ้นสุดได้อย่างอิสระ"
                  : "Select a standard preset below or enter any custom working hours"}
              </span>
            </div>
          </div>

          {/* Technician Picker */}
          <Field label={lang === "th" ? "เลือกช่างเทคนิค *" : "Select Technician *"}>
            <select
              value={technicianId}
              onChange={(e) => setTechnicianId(e.target.value)}
              className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-focus-ring font-medium"
            >
              {activeTechnicians.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.profile?.employeeCode ? `(#${m.profile.employeeCode})` : ""} — {m.profile?.roleTitle[lang] ?? "ช่างเทคนิค"}
                </option>
              ))}
            </select>
            {selectedTech?.profile && (
              <p className="mt-1 text-[11px] text-ink-muted flex items-center gap-1.5">
                <UserCheck className="h-3 w-3 text-accent" />
                <span>
                  {lang === "th" ? "ความเชี่ยวชาญ:" : "Specialty:"} {selectedTech.profile.specialization[lang]} · 📞 {selectedTech.profile.phone}
                </span>
              </p>
            )}
          </Field>

          {/* Date Picker */}
          <Field label={lang === "th" ? "วันที่มอบหมายงาน *" : "Dispatch Date *"}>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </Field>

          {/* Working Shift Presets (Standard 3 shifts) */}
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-ink">
              {lang === "th" ? "ช่วงเวลากะงานมาตรฐาน *" : "Standard Working Shift Presets *"}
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
                <span className="font-mono text-[10px] text-ink-faint">08:00 - 12:00</span>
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
                <span className="font-mono text-[10px] text-ink-faint">13:00 - 17:00</span>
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
                <span className="font-mono text-[10px] text-ink-faint">08:00 - 17:00</span>
                <span className="text-[9px] text-ink-faint">(8 {t.common.hours})</span>
              </button>
            </div>
          </div>

          {/* Time Picker Inputs: 24-Hour Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-semibold text-ink">
                {lang === "th" ? "กำหนดเวลาเริ่ม - สิ้นสุด (เลือกได้ตลอด 24 ชม.)" : "Work Hours (24-Hour Selection)"}
              </label>
              {calculatedHours > 0 && (
                <span className="text-[11px] font-mono text-accent font-semibold">
                  {lang === "th" ? `รวม: ${calculatedHours} ชั่วโมง` : `Total: ${calculatedHours} hrs`}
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
                  className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-focus-ring font-mono"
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
                  className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-focus-ring font-mono"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Role */}
            <Field label={lang === "th" ? "บทบาท / หน้าที่ในงานนี้ *" : "Role / Function *"}>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as DispatchRole)}
                className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-focus-ring"
              >
                {DISPATCH_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {DISPATCH_ROLE_LABELS[r][lang]}
                  </option>
                ))}
              </select>
            </Field>

            {/* Location on Vessel */}
            <Field label={lang === "th" ? "ตำแหน่งหน้างานบนเรือ *" : "Work Location on Vessel *"}>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-focus-ring"
              >
                {DISPATCH_LOCATIONS.map((loc) => (
                  <option key={loc.value} value={loc.value}>
                    {loc[lang]}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {/* Task Description with Quick Templates */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[12px] font-semibold text-ink">
                {lang === "th" ? "รายละเอียดงานที่มอบหมาย / คำสั่งช่าง *" : "Assigned Task Instructions *"}
              </label>
              <span className="text-[10px] text-ink-faint flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-accent" />
                {lang === "th" ? "เลือกเทมเพลตคำสั่งงาน:" : "Quick templates:"}
              </span>
            </div>

            {/* Quick Task Template Chips */}
            <div className="flex flex-wrap gap-1 rounded-(--radius-md) border border-line/60 bg-chrome/40 p-2">
              {TASK_INSTRUCTION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.labelEn}
                  type="button"
                  onClick={() => setTaskDescription(lang === "th" ? tpl.descTh : tpl.descEn)}
                  className="rounded border border-line bg-surface px-2 py-0.5 text-[10px] text-ink-muted transition hover:border-accent hover:text-ink cursor-pointer"
                >
                  {lang === "th" ? tpl.labelTh : tpl.labelEn}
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
              rows={3}
              className="w-full rounded-(--radius-md) border border-line bg-surface px-3 py-2 text-[13px] text-ink focus:border-focus-ring focus:outline-hidden"
            />
          </div>

          {/* Status */}
          <Field label={lang === "th" ? "สถานะการมอบหมาย" : "Assignment Status"}>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as DispatchStatus)}
              className="flex h-9 w-full rounded-(--radius-md) border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-focus-ring"
            >
              <option value="scheduled">{lang === "th" ? "ตามกำหนดการ" : "Scheduled"}</option>
              <option value="in_progress">{lang === "th" ? "กำลังปฏิบัติงาน" : "In Progress"}</option>
              <option value="completed">{lang === "th" ? "เสร็จสิ้น" : "Completed"}</option>
              <option value="cancelled">{lang === "th" ? "ยกเลิก" : "Cancelled"}</option>
            </select>
          </Field>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 border-t border-line pt-4">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
          >
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            disabled={createDispatch.isPending || updateDispatch.isPending}
            className="gap-2"
          >
            <Wrench className="h-4 w-4" />
            {editTarget ? t.common.save : (lang === "th" ? "มอบหมายงานช่าง" : "Dispatch Technician")}
          </Button>
        </div>
      </form>
    </Drawer>
  );
}
