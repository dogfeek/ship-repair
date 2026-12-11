import { useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "@/components/ui/Drawer.tsx";
import { Button } from "@/components/ui/Button.tsx";
import { Field } from "@/components/ui/Field.tsx";
import { Input } from "@/components/ui/Input.tsx";
import { Select, SelectOption } from "@/components/ui/Select.tsx";
import { SegmentedControl } from "@/components/ui/SegmentedControl.tsx";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/language.tsx";
import { useTechnicians } from "@/api/team-members.ts";
import {
  useApprovedLeaveRequests,
  formatLeaveSummary,
  getConflictingLeave,
  getLeaveOnDate,
  isFullDayLeaveOnDate,
} from "@/api/leave-requests.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import {
  useAllDispatches,
  useCreateDispatch,
  useUpdateDispatch,
  checkTechnicianScheduleConflict,
  getTechnicianDayDispatches,
  getAvailableTimeRanges,
  type TechnicianDispatch,
  DISPATCH_LOCATIONS,
  TASK_INSTRUCTION_TEMPLATES,
  TIME_SLOT_OPTIONS,
  WORKING_HOURS,
  type DispatchRole,
  type DispatchStatus,
} from "@/api/technician-dispatches.ts";
import {
  Wrench,
  AlertTriangle,
  Check,
  ChevronDown,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils.ts";

function inferRoleFromTechnician(tech?: {
  profile?: {
    roleTitle?: { th?: string; en?: string };
    specialization?: { th?: string; en?: string };
    skills?: string[];
  };
}): DispatchRole {
  const haystack = [
    tech?.profile?.roleTitle?.th,
    tech?.profile?.roleTitle?.en,
    tech?.profile?.specialization?.th,
    tech?.profile?.specialization?.en,
    ...(tech?.profile?.skills ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (!haystack) return "mechanical";
  if (/(lead|หัวหน้า|supervisor|foreman)/.test(haystack)) return "lead";
  if (/(electr|ไฟ|อิเล็กทรอนิก|switchboard|generator|navigation|เรดาร์)/.test(haystack)) return "electrical";
  if (/(hydraul|steering|ไฮดรอลิก|หางเสือ)/.test(haystack)) return "hydraulic";
  if (/(hull|weld|เชื่อม|ตัวเรือ|drydock|ดรายด็อก|paint|ทาสี)/.test(haystack)) return "hull_welder";
  if (/(inspect|qc|quality|ตรวจสอบคุณภาพ)/.test(haystack)) return "inspector";
  if (/(assist|ผู้ช่วย|helper|junior)/.test(haystack)) return "assistant";
  return "mechanical";
}

export function DispatchTechnicianDrawer({
  open,
  onOpenChange,
  workOrderId,
  projectId,
  vesselId,
  vesselName,
  workOrderNumber,
  workOrderTitle,
  workOrderStartDate,
  workOrderEndDate,
  workOrderPriority,
  clientId,
  clientName,
  prefillTechnicianId,
  prefillDate,
  prefillStartTime,
  prefillEndTime,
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
  workOrderStartDate?: string | null;
  workOrderEndDate?: string | null;
  workOrderPriority?: "low" | "medium" | "high" | "urgent";
  clientId?: string | null;
  clientName?: string | null;
  currentTechnicianIds?: string[];
  prefillTechnicianId?: string | null;
  prefillDate?: string | null;
  prefillStartTime?: string | null;
  prefillEndTime?: string | null;
  editTarget?: TechnicianDispatch | null;
}) {
  const { lang, t } = useLanguage();
  const { data: technicians = [] } = useTechnicians({ enabled: open });
  const { hasPermission } = useCurrentUser();
  const { data: approvedLeaves = [], isLoading: leavesLoading } = useApprovedLeaveRequests({
    enabled: open && hasPermission(PERMISSIONS.LEAVE_READ),
  });
  const { data: allDispatches = [], isLoading: dispatchesLoading } = useAllDispatches({ enabled: open });
  const createDispatch = useCreateDispatch();
  const updateDispatch = useUpdateDispatch();

  const woMinDate = workOrderStartDate ? workOrderStartDate.slice(0, 10) : "";
  const woMaxDate = workOrderEndDate ? workOrderEndDate.slice(0, 10) : "";

  const activeTechnicians = useMemo(() => technicians.filter((m) => m.isActive), [technicians]);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  let clampedDefaultDate = todayStr;
  if (woMinDate && clampedDefaultDate < woMinDate) clampedDefaultDate = woMinDate;
  if (woMaxDate && clampedDefaultDate > woMaxDate) clampedDefaultDate = woMaxDate;

  const [selectedTechIds, setSelectedTechIds] = useState<string[]>([]);
  const primaryTechId = selectedTechIds[0] ?? "";
  const [date, setDate] = useState(todayStr);
  const [slotType, setSlotType] = useState<"morning" | "afternoon" | "full_day" | "custom">("full_day");
  const [startTime, setStartTime] = useState<string>(WORKING_HOURS.START);
  const [endTime, setEndTime] = useState<string>(WORKING_HOURS.END);
  const [location, setLocation] = useState("main_engine_room");
  const [customLocation, setCustomLocation] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskError, setTaskError] = useState(false);
  const [status, setStatus] = useState<DispatchStatus>("scheduled");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">(workOrderPriority ?? "medium");
  const [customJobNumber, setCustomJobNumber] = useState("");
  const [requiredSkillsRaw, setRequiredSkillsRaw] = useState("");
  const [requiredEquipmentRaw, setRequiredEquipmentRaw] = useState("");
  const [completionNotes, setCompletionNotes] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const userTouchedTechsRef = useRef(false);

  const toggleTechId = (id: string) => {
    userTouchedTechsRef.current = true;
    if (editTarget) {
      setSelectedTechIds([id]);
      return;
    }
    setSelectedTechIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  useEffect(() => {
    if (!open) return;
    userTouchedTechsRef.current = false;
    setTaskError(false);
    if (editTarget) {
      setSelectedTechIds([editTarget.technicianId]);
      setDate(editTarget.date);
      setSlotType(editTarget.slotType);
      setStartTime(editTarget.startTime);
      setEndTime(editTarget.endTime);
      const rawLoc = editTarget.location ?? "main_engine_room";
      const isPreset = DISPATCH_LOCATIONS.some((l) => l.value === rawLoc);
      if (rawLoc && !isPreset) {
        setLocation("__custom__");
        setCustomLocation(rawLoc);
      } else {
        setLocation(rawLoc || "main_engine_room");
        setCustomLocation("");
      }
      setTaskDescription(editTarget.taskDescription);
      setStatus(editTarget.status);
      setPriority(editTarget.priority ?? workOrderPriority ?? "medium");
      setCustomJobNumber(editTarget.scheduledJobNumber ?? "");
      setRequiredSkillsRaw((editTarget.requiredSkills || []).join(", "));
      setRequiredEquipmentRaw((editTarget.requiredEquipment || []).join(", "));
      setCompletionNotes(editTarget.completionNotes ?? "");
      setShowAdvanced(
        Boolean(
          editTarget.scheduledJobNumber ||
            (editTarget.requiredSkills && editTarget.requiredSkills.length > 0) ||
            (editTarget.requiredEquipment && editTarget.requiredEquipment.length > 0) ||
            editTarget.completionNotes,
        ),
      );
    } else {
      const targetDate = prefillDate || clampedDefaultDate;
      // Intelligently select the first available technician who isn't on approved leave or double-booked (unless prefilled)
      const firstFree = activeTechnicians.find((t) => {
        if (getConflictingLeave(approvedLeaves, t.id, targetDate, WORKING_HOURS.START, WORKING_HOURS.END)) return false;
        const conf = checkTechnicianScheduleConflict({
          technicianId: t.id,
          date: targetDate,
          startTime: WORKING_HOURS.START,
          endTime: WORKING_HOURS.END,
          dispatches: allDispatches,
        });
        return !conf;
      });
      const firstNotOnLeave = activeTechnicians.find((t) => !isFullDayLeaveOnDate(approvedLeaves, t.id, targetDate));

      const validPrefillId =
        prefillTechnicianId && activeTechnicians.some((t) => t.id === prefillTechnicianId)
          ? prefillTechnicianId
          : "";
      const chosenTechId = validPrefillId || firstFree?.id || firstNotOnLeave?.id || "";
      setSelectedTechIds(chosenTechId ? [chosenTechId] : []);
      setDate(targetDate);

      if (prefillStartTime && prefillEndTime) {
        setStartTime(prefillStartTime);
        setEndTime(prefillEndTime);
        if (prefillStartTime === WORKING_HOURS.START && prefillEndTime === WORKING_HOURS.END) {
          setSlotType("full_day");
        } else if (prefillStartTime === WORKING_HOURS.MORNING_START && prefillEndTime === WORKING_HOURS.MORNING_END) {
          setSlotType("morning");
        } else if (prefillStartTime === WORKING_HOURS.AFTERNOON_START && prefillEndTime === WORKING_HOURS.AFTERNOON_END) {
          setSlotType("afternoon");
        } else {
          setSlotType("custom");
        }
      } else {
        const fullDayConf = chosenTechId
          ? checkTechnicianScheduleConflict({
              technicianId: chosenTechId,
              date: targetDate,
              startTime: WORKING_HOURS.START,
              endTime: WORKING_HOURS.END,
              dispatches: allDispatches,
            })
          : null;
        const fullDayLeaveConf = chosenTechId
          ? getConflictingLeave(approvedLeaves, chosenTechId, targetDate, WORKING_HOURS.START, WORKING_HOURS.END)
          : undefined;

        if (fullDayLeaveConf && fullDayLeaveConf.dayOption !== "full") {
          const openHalf =
            fullDayLeaveConf.dayOption === "half_morning"
              ? { slot: "afternoon" as const, s: WORKING_HOURS.AFTERNOON_START, e: WORKING_HOURS.AFTERNOON_END }
              : { slot: "morning" as const, s: WORKING_HOURS.MORNING_START, e: WORKING_HOURS.MORNING_END };
          setSlotType(openHalf.slot);
          setStartTime(openHalf.s);
          setEndTime(openHalf.e);
        } else if (fullDayConf) {
          const freeSlots = getAvailableTimeRanges({
            technicianId: chosenTechId,
            date: targetDate,
            dispatches: allDispatches,
          });
          if (freeSlots.length > 0) {
            setSlotType("custom");
            setStartTime(freeSlots[0].startTime);
            setEndTime(freeSlots[0].endTime);
          } else {
            setSlotType("full_day");
            setStartTime(WORKING_HOURS.START);
            setEndTime(WORKING_HOURS.END);
          }
        } else {
          setSlotType("full_day");
          setStartTime(WORKING_HOURS.START);
          setEndTime(WORKING_HOURS.END);
        }
      }
      setLocation("main_engine_room");
      setCustomLocation("");
      setTaskDescription("");
      setStatus("scheduled");
      setPriority(workOrderPriority ?? "medium");
      setCustomJobNumber("");
      setRequiredSkillsRaw("");
      setRequiredEquipmentRaw("");
      setCompletionNotes("");
      setShowAdvanced(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editTarget, open, prefillTechnicianId, prefillDate, prefillStartTime, prefillEndTime]);

  // Cold-cache fix: wait until dispatches & leaves finish loading before auto-selecting once
  useEffect(() => {
    if (!open || editTarget || userTouchedTechsRef.current || selectedTechIds.length > 0) return;
    if (activeTechnicians.length === 0 || dispatchesLoading || leavesLoading) return;
    const targetDate = date || prefillDate || clampedDefaultDate;
    const validPrefillId =
      prefillTechnicianId && activeTechnicians.some((t) => t.id === prefillTechnicianId)
        ? prefillTechnicianId
        : "";
    const firstFree = activeTechnicians.find((t) => {
      if (getConflictingLeave(approvedLeaves, t.id, targetDate, WORKING_HOURS.START, WORKING_HOURS.END)) return false;
      return !checkTechnicianScheduleConflict({
        technicianId: t.id,
        date: targetDate,
        startTime: WORKING_HOURS.START,
        endTime: WORKING_HOURS.END,
        dispatches: allDispatches,
      });
    });
    const firstNotOnLeave = activeTechnicians.find((t) => !isFullDayLeaveOnDate(approvedLeaves, t.id, targetDate));
    const chosen = validPrefillId || firstFree?.id || firstNotOnLeave?.id || "";
    if (chosen) {
      setSelectedTechIds([chosen]);
    }
    },
    [
      open,
      editTarget,
      selectedTechIds.length,
      activeTechnicians,
      dispatchesLoading,
      leavesLoading,
      approvedLeaves,
      allDispatches,
      date,
      prefillDate,
      clampedDefaultDate,
      prefillTechnicianId,
    ],
  );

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

  const isInvalidTimeRange = Boolean(startTime && endTime && startTime >= endTime);
  const isDateOutOfRange = Boolean(date && ((woMinDate && date < woMinDate) || (woMaxDate && date > woMaxDate)));

  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  const conflicts = useMemo(() => {
    if (status === "cancelled" || selectedTechIds.length === 0 || !date || !startTime || !endTime || isInvalidTimeRange) {
      return [];
    }
    const list: { techName: string; conflict: TechnicianDispatch }[] = [];
    for (const id of selectedTechIds) {
      const conf = checkTechnicianScheduleConflict({
        technicianId: id,
        date,
        startTime,
        endTime,
        excludeDispatchId: editTarget?.id,
        dispatches: allDispatches,
      });
      if (conf) {
        const techName = activeTechnicians.find((t) => t.id === id)?.name || conf.technicianName;
        list.push({ techName, conflict: conf });
      }
    }
    return list;
  }, [status, selectedTechIds, activeTechnicians, date, startTime, endTime, isInvalidTimeRange, editTarget?.id, allDispatches]);

  const conflict = conflicts[0]?.conflict ?? null;

  const techDayDispatches = useMemo(() => {
    if (selectedTechIds.length === 0 || !date) return [];
    const merged: TechnicianDispatch[] = [];
    for (const id of selectedTechIds) {
      merged.push(
        ...getTechnicianDayDispatches({
          technicianId: id,
          date,
          excludeDispatchId: editTarget?.id,
          dispatches: allDispatches,
        }),
      );
    }
    return merged.sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [selectedTechIds, date, editTarget?.id, allDispatches]);

  const availableSlots = useMemo(() => {
    if (selectedTechIds.length === 0 || !date) return [];
    const toMins = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return h * 60 + m;
    };
    const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

    const computeFreeInWindow = (startStr: string, endStr: string) => {
      const winStart = toMins(startStr);
      const winEnd = toMins(endStr);
      const booked = techDayDispatches
        .map((d) => ({
          start: Math.max(winStart, toMins(d.startTime)),
          end: Math.min(winEnd, toMins(d.endTime)),
        }))
        .filter((b) => b.start < b.end)
        .sort((a, b) => a.start - b.start);

      const free: { startTime: string; endTime: string }[] = [];
      let cursor = winStart;
      for (const b of booked) {
        if (b.start - cursor >= 30) {
          free.push({ startTime: toTime(cursor), endTime: toTime(b.start) });
        }
        cursor = Math.max(cursor, b.end);
      }
      if (winEnd - cursor >= 30) {
        free.push({ startTime: toTime(cursor), endTime: toTime(winEnd) });
      }
      return free;
    };

    const daytime = computeFreeInWindow(WORKING_HOURS.START, WORKING_HOURS.END);
    if (daytime.length > 0) return daytime;
    return computeFreeInWindow("00:00", "24:00");
  }, [selectedTechIds.length, date, techDayDispatches]);

  const presetConflicts = useMemo(() => {
    if (selectedTechIds.length === 0 || !date) {
      return { morning: false, afternoon: false, full_day: false };
    }
    const anyConflict = (s: string, e: string) =>
      selectedTechIds.some((id) =>
        Boolean(
          checkTechnicianScheduleConflict({
            technicianId: id,
            date,
            startTime: s,
            endTime: e,
            excludeDispatchId: editTarget?.id,
            dispatches: allDispatches,
          }),
        ) || Boolean(getConflictingLeave(approvedLeaves, id, date, s, e)),
      );
    return {
      morning: anyConflict(WORKING_HOURS.MORNING_START, WORKING_HOURS.MORNING_END),
      afternoon: anyConflict(WORKING_HOURS.AFTERNOON_START, WORKING_HOURS.AFTERNOON_END),
      full_day: anyConflict(WORKING_HOURS.START, WORKING_HOURS.END),
    };
  }, [selectedTechIds, date, editTarget?.id, allDispatches, approvedLeaves]);

  const techDayCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tech of activeTechnicians) {
      const count = getTechnicianDayDispatches({
        technicianId: tech.id,
        date,
        excludeDispatchId: editTarget?.id,
        dispatches: allDispatches,
      }).length;
      if (count > 0) map.set(tech.id, count);
    }
    return map;
  }, [activeTechnicians, date, editTarget?.id, allDispatches]);

  const isStartTimeBusy = (tVal: string) =>
    techDayDispatches.some((d) => d.startTime <= tVal && tVal < d.endTime);

  const isEndTimeConflict = (tVal: string, targetStart = startTime) => {
    if (tVal <= targetStart) return true;
    if (selectedTechIds.length === 0 || !date) return false;
    return selectedTechIds.some((id) =>
      Boolean(
        checkTechnicianScheduleConflict({
          technicianId: id,
          date,
          startTime: targetStart,
          endTime: tVal,
          excludeDispatchId: editTarget?.id,
          dispatches: allDispatches,
        }),
      ),
    );
  };

  const handleStartTimeChange = (newStart: string) => {
    setSlotType("custom");
    setStartTime(newStart);
    if (isEndTimeConflict(endTime, newStart)) {
      const firstValidEnd = TIME_SLOT_OPTIONS.slice(1).find((tVal) => !isEndTimeConflict(tVal, newStart));
      if (firstValidEnd) {
        setEndTime(firstValidEnd);
      }
    }
  };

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

  const selectedOnLeave = useMemo(() => {
    if (!date || status === "cancelled") return [];
    return selectedTechIds
      .map((id) => {
        const leave = getConflictingLeave(approvedLeaves, id, date, startTime, endTime);
        if (!leave) return null;
        const tech = activeTechnicians.find((t) => t.id === id);
        return { techId: id, techName: tech?.name ?? id, leave };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [selectedTechIds, approvedLeaves, date, startTime, endTime, activeTechnicians, status]);

  const selectedInactive = useMemo(() => {
    if (status === "cancelled") return [];
    return selectedTechIds.filter((id) => !activeTechnicians.some((t) => t.id === id));
  }, [selectedTechIds, activeTechnicians, status]);

  const previewJobCode = useMemo(() => {
    return workOrderNumber || editTarget?.workOrderNumber || editTarget?.jobCode || "—";
  }, [editTarget, workOrderNumber]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmittingRef.current) return;

    if (selectedTechIds.length === 0) {
      toast.error(lang === "th" ? "กรุณาเลือกช่างเทคนิคอย่างน้อย 1 คน" : "Please select at least 1 technician");
      return;
    }

    if (!date) {
      toast.error(lang === "th" ? "กรุณาระบุวันที่" : "Please select a date");
      return;
    }

    if ((woMinDate && date < woMinDate) || (woMaxDate && date > woMaxDate)) {
      toast.error(
        lang === "th"
          ? `วันที่มอบหมายต้องอยู่ภายในช่วงใบสั่งงาน (${woMinDate || "—"} ถึง ${woMaxDate || "—"})`
          : `Dispatch date must be within work order schedule (${woMinDate || "—"} to ${woMaxDate || "—"})`,
      );
      return;
    }

    const effectiveLocation = location === "__custom__" ? customLocation.trim() : location.trim();
    if (!effectiveLocation) {
      toast.error(lang === "th" ? "กรุณาระบุตำแหน่งหน้างานบนเรือ" : "Please specify work location");
      return;
    }

    if (!taskDescription.trim()) {
      setTaskError(true);
      toast.error(
        lang === "th"
          ? "กรุณาระบุรายละเอียดงาน / คำสั่งช่าง เพื่อให้ช่างทราบว่าต้องทำอะไร"
          : "Please enter assigned task instructions for the technician",
      );
      return;
    }

    if (startTime >= endTime) {
      toast.error(
        lang === "th"
          ? `เวลาเริ่มต้น (${startTime}) ต้องมาก่อนเวลาสิ้นสุด (${endTime})`
          : `Start time (${startTime}) must be earlier than end time (${endTime})`,
      );
      return;
    }

    if (conflicts.length > 0) {
      const first = conflicts[0].conflict;
      toast.error(
        lang === "th"
          ? `ไม่สามารถมอบหมายงานได้: ช่าง ${first.technicianName} ติดงาน${first.vesselName ? ` ที่เรือ "${first.vesselName}"` : ""} (${first.startTime} - ${first.endTime} น.)`
          : `Cannot dispatch: ${first.technicianName} is already assigned (${first.startTime} - ${first.endTime})`,
      );
      return;
    }

    if (selectedInactive.length > 0) {
      toast.error(
        lang === "th"
          ? "ไม่สามารถมอบหมายงานได้: มีช่างที่ถูกปิดใช้งานอยู่ในรายการ"
          : "Cannot dispatch: selected technician is inactive",
      );
      return;
    }

    if (selectedOnLeave.length > 0) {
      const firstLeave = selectedOnLeave[0];
      toast.error(
        lang === "th"
          ? `ไม่สามารถมอบหมายงานได้: ช่าง ${firstLeave.techName} อยู่ระหว่างลางาน (${formatLeaveSummary(firstLeave.leave, lang)})`
          : `Cannot dispatch: ${firstLeave.techName} is on approved leave (${formatLeaveSummary(firstLeave.leave, lang)})`,
      );
      return;
    }

    const requiredSkills = requiredSkillsRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const requiredEquipment = requiredEquipmentRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const trimmedJobNo = customJobNumber.trim() || undefined;
    const trimmedCompletionNotes = completionNotes.trim() || undefined;

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (editTarget) {
        const targetId = selectedTechIds[0];
        const techObj = activeTechnicians.find((t) => t.id === targetId);
        const techName = techObj?.name ?? editTarget.technicianName ?? "Technician";
        const resolvedRole: DispatchRole =
          targetId === editTarget.technicianId && editTarget.role
            ? (editTarget.role as DispatchRole)
            : inferRoleFromTechnician(techObj);
        await updateDispatch.mutateAsync({
          id: editTarget.id,
          technicianId: targetId,
          technicianName: techName,
          vesselId: vesselId ?? editTarget.vesselId,
          vesselName: vesselName ?? editTarget.vesselName,
          workOrderNumber: workOrderNumber ?? editTarget.workOrderNumber,
          workOrderTitle: workOrderTitle ?? editTarget.workOrderTitle,
          date,
          startTime,
          endTime,
          slotType,
          role: resolvedRole,
          location: effectiveLocation,
          taskDescription: taskDescription.trim(),
          status,
          priority,
          scheduledJobNumber: trimmedJobNo,
          requiredSkills,
          requiredEquipment,
          completionNotes: trimmedCompletionNotes,
          clientId: clientId ?? undefined,
          clientName: clientName ?? undefined,
        });
        toast.success(lang === "th" ? "อัปเดตการมอบหมายงานเรียบร้อย" : "Dispatch updated successfully");
      } else {
        const assignedNames: string[] = [];
        const succeededIds: string[] = [];
        try {
          for (let idx = 0; idx < selectedTechIds.length; idx++) {
            const targetId = selectedTechIds[idx];
            const techObj = activeTechnicians.find((t) => t.id === targetId);
            const techName = techObj?.name ?? "Technician";
            const code = workOrderNumber || previewJobCode;

            await createDispatch.mutateAsync({
              workOrderId,
              projectId,
              vesselId,
              vesselName,
              workOrderNumber,
              workOrderTitle,
              jobCode: code,
              technicianId: targetId,
              technicianName: techName,
              date,
              startTime,
              endTime,
              slotType,
              role: inferRoleFromTechnician(techObj),
              location: effectiveLocation,
              taskDescription: taskDescription.trim(),
              status,
              priority,
              scheduledJobNumber:
                trimmedJobNo && selectedTechIds.length > 1
                  ? `${trimmedJobNo}-${idx + 1}`
                  : trimmedJobNo,
              requiredSkills,
              requiredEquipment,
              completionNotes: trimmedCompletionNotes,
              clientId: clientId ?? undefined,
              clientName: clientName ?? undefined,
            });
            succeededIds.push(targetId);
            assignedNames.push(techName);
          }
        } catch (batchErr) {
          if (succeededIds.length > 0) {
            setSelectedTechIds((prev) => prev.filter((id) => !succeededIds.includes(id)));
            toast.warning(
              lang === "th"
                ? `จ่ายงานสำเร็จ ${succeededIds.length} คน (${assignedNames.join(", ")}) แต่มีบางคนไม่สำเร็จ กรุณาลองกดบันทึกอีกครั้ง`
                : `Dispatched ${succeededIds.length} technician(s), but remaining failed. Please retry for the rest.`,
            );
          }
          throw batchErr;
        }

        toast.success(
          selectedTechIds.length === 1
            ? (lang === "th"
                ? `กระจายงานให้ช่าง ${assignedNames[0]} (${previewJobCode}) เรียบร้อย`
                : `Assigned ${assignedNames[0]} (${previewJobCode}) successfully`)
            : (lang === "th"
                ? `กระจายงานให้ช่าง ${selectedTechIds.length} คน (${assignedNames.join(", ")}) เรียบร้อย`
                : `Dispatched ${selectedTechIds.length} technicians (${assignedNames.join(", ")})`),
        );
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (lang === "th" ? "เกิดข้อผิดพลาดในการบันทึก" : "Failed to save dispatch"));
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const selectedTech = activeTechnicians.find((t) => t.id === primaryTechId);
  const isPending = isSubmitting || createDispatch.isPending || updateDispatch.isPending;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      width="820px"
      title={
        editTarget
          ? (lang === "th" ? "แก้ไขการจ่ายงานช่าง" : "Edit Technician Dispatch")
          : (lang === "th" ? "จ่ายงานช่างเทคนิค" : "Dispatch & Assign Technician")
      }
      subtitle={
        workOrderNumber
          ? `${lang === "th" ? "ใบสั่งงาน" : "Work Order"} #${workOrderNumber}: ${workOrderTitle ?? ""}`
          : undefined
      }
      footer={({ requestClose }) => (
        <div className="flex w-full items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="ghost"
            onClick={requestClose}
            disabled={isPending}
            className="text-[13px] h-9 px-4"
          >
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            form="dispatch-tech-form"
            disabled={
              isPending ||
              isInvalidTimeRange ||
              isDateOutOfRange ||
              Boolean(conflict) ||
              selectedOnLeave.length > 0 ||
              selectedInactive.length > 0 ||
              selectedTechIds.length === 0
            }
            className={cn(
              "gap-2 text-[13px] font-semibold h-9 px-5 shadow-xs",
              conflict || selectedOnLeave.length > 0 || selectedInactive.length > 0 || isInvalidTimeRange || isDateOutOfRange
                ? "opacity-50 cursor-not-allowed bg-rose-600 text-white hover:bg-rose-600"
                : "bg-accent text-accent-ink hover:bg-accent-hover",
            )}
            title={
              selectedInactive.length > 0
                ? (lang === "th" ? "ไม่สามารถบันทึกได้เนื่องจากช่างถูกปิดใช้งาน" : "Cannot save: selected technician is inactive")
                : selectedOnLeave.length > 0
                ? (lang === "th" ? "ไม่สามารถบันทึกได้เนื่องจากช่างลางาน" : "Cannot save: selected technician is on approved leave")
                : conflict
                ? (lang === "th" ? "ไม่สามารถบันทึกได้เนื่องจากเวลาชนกัน" : "Cannot save due to schedule conflict")
                : isDateOutOfRange
                ? (lang === "th" ? "วันที่อยู่นอกช่วงใบสั่งงาน" : "Date is outside work order schedule")
                : isInvalidTimeRange
                ? (lang === "th" ? "เวลาเริ่มต้นต้องมาก่อนเวลาสิ้นสุด" : "Start time must be earlier than end time")
                : undefined
            }
          >
            <Wrench className="h-4 w-4" />
            {isPending
              ? t.common.saving
              : editTarget
                ? t.common.save
                : selectedTechIds.length > 1
                ? (lang === "th" ? `จ่ายงานช่าง (${selectedTechIds.length} คน)` : `Dispatch (${selectedTechIds.length})`)
                : (lang === "th" ? "จ่ายงานช่าง" : "Dispatch Technician")}
          </Button>
        </div>
      )}
    >
      <form id="dispatch-tech-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Schedule Collision Alert Banner (High Visibility) */}
        {conflicts.length > 0 && (
          <div className="rounded-(--radius-md) border border-rose-500/50 bg-rose-500/10 p-3.5 text-rose-800 space-y-1.5 animate-in fade-in duration-200 shadow-2xs">
            <div className="flex items-center gap-2 font-semibold text-[13px]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>
                {lang === "th"
                  ? "ตรวจพบตารางงานชนกัน (Schedule Collision Detected)"
                  : "Schedule Collision Detected"}
              </span>
            </div>
            <div className="space-y-1 text-[12px] leading-relaxed">
              {conflicts.map(({ techName, conflict: c }) => (
                <p key={`${c.id}-${techName}`}>
                  {lang === "th"
                    ? `• ช่าง ${techName} มีคิวงาน${c.vesselName ? ` บนเรือ "${c.vesselName}"` : ""}${c.workOrderNumber ? ` (#${c.workOrderNumber})` : ""} วันที่ ${c.date} เวลา ${c.startTime} - ${c.endTime} น. อยู่แล้ว`
                    : `• ${techName} is already assigned${c.vesselName ? ` on "${c.vesselName}"` : ""}${c.workOrderNumber ? ` (#${c.workOrderNumber})` : ""} on ${c.date} (${c.startTime} - ${c.endTime}).`}
                </p>
              ))}
            </div>
            <p className="text-[11px] font-medium text-rose-700">
              {lang === "th"
                ? "⚠️ ช่าง 1 คนสามารถรับหลายงานในวันเดียวกันได้ แต่เวลาต้องไม่ทับซ้อนกัน กรุณาคลิกเลือกช่วงเวลาว่างด้านขวา หรือปรับเวลาเริ่ม-สิ้นสุดใหม่"
                : "A technician can take multiple jobs in one day as long as times do not overlap. Pick an available slot or adjust the start/end time."}
            </p>
          </div>
        )}

        {/* Top: Task Instructions (Flat, clean) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[12.5px] font-semibold text-ink">
              {lang === "th" ? "คำสั่งงานช่าง *" : "Task Instructions *"}
            </label>
            <span className="text-[11px] text-ink-muted">
              {lang === "th" ? "คลิกเลือกเทมเพลตด่วนได้:" : "Quick templates:"}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {TASK_INSTRUCTION_TEMPLATES.map((tpl) => {
              const rawLabel = lang === "th" ? tpl.labelTh : tpl.labelEn;
              const cleanLabel = rawLabel.replace(/^[^\p{L}\p{N}]+/u, "").trim();
              return (
                <button
                  key={tpl.labelEn}
                  type="button"
                  onClick={() => {
                    setTaskDescription(lang === "th" ? tpl.descTh : tpl.descEn);
                    setTaskError(false);
                  }}
                  className="rounded-full border border-line bg-chrome/50 px-2.5 py-0.5 text-[11.5px] font-medium text-ink-muted transition hover:border-accent hover:bg-accent-tint hover:text-accent cursor-pointer"
                >
                  + {cleanLabel}
                </button>
              );
            })}
          </div>

          <textarea
            value={taskDescription}
            onChange={(e) => {
              setTaskDescription(e.target.value);
              if (e.target.value.trim()) setTaskError(false);
            }}
            placeholder={
              lang === "th"
                ? "ระบุงานที่ช่างต้องทำหน้างาน หรือกดเลือกเทมเพลตด้านบน..."
                : "Describe task instructions or pick a template above..."
            }
            rows={2}
            className={cn(
              "w-full rounded-lg border bg-surface px-3 py-2 text-[13px] text-ink focus:outline-hidden focus:ring-2 focus:ring-focus-ring/30",
              taskError ? "border-danger focus:border-danger" : "border-line-strong focus:border-accent",
            )}
          />
          {taskError && (
            <p className="text-[11.5px] font-semibold text-danger">
              {lang === "th"
                ? "กรุณาระบุคำสั่งงานเพื่อให้ช่างทราบว่าต้องปฏิบัติงานอะไร"
                : "Task instructions are required."}
            </p>
          )}
        </div>

        {/* 2-Column Balanced Grid: Left = Technicians, Right = Date & Shift Time */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 border-t border-line/70 pt-4">
          {/* LEFT: Technician Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[12.5px] font-semibold text-ink">
                {editTarget
                  ? (lang === "th" ? "เลือกช่างเทคนิค *" : "Technician *")
                  : (lang === "th" ? "เลือกช่างเทคนิค (เลือกได้หลายคน) *" : "Select Technician(s) *")}
              </label>
              {!editTarget && (
                <span className="rounded-full bg-teal-50 border border-teal-200 px-2 py-0.5 text-[10.5px] font-semibold text-teal-800">
                  {lang === "th" ? `เลือก ${selectedTechIds.length} คน` : `${selectedTechIds.length} selected`}
                </span>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
              {activeTechnicians.map((m) => {
                const isSelected = selectedTechIds.includes(m.id);
                const conf = techConflictMap.get(m.id);
                const dayCount = techDayCountMap.get(m.id) ?? 0;
                const leave = getConflictingLeave(approvedLeaves, m.id, date, startTime, endTime);
                const anyDayLeave = leave ?? getLeaveOnDate(approvedLeaves, m.id, date);

                const isBlockedByLeave = Boolean(leave) && !isSelected;

                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={isBlockedByLeave}
                    onClick={() => toggleTechId(m.id)}
                    className={cn(
                      "w-full text-left rounded-lg border p-2 transition flex items-center justify-between gap-2",
                      isBlockedByLeave
                        ? "border-purple-200 bg-purple-50/40 opacity-65 cursor-not-allowed"
                        : "cursor-pointer",
                      isSelected && (conf || leave)
                        ? "border-rose-500 bg-rose-50"
                        : isSelected
                        ? "border-accent bg-accent-tint shadow-2xs"
                        : conf && !isBlockedByLeave
                        ? "border-rose-200 bg-rose-50/50 hover:border-rose-300"
                        : !isBlockedByLeave
                        ? "border-line bg-surface hover:border-line-strong"
                        : "",
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                          isSelected
                            ? conf || leave
                              ? "border-rose-600 bg-rose-600 text-white"
                              : "border-accent bg-accent text-white"
                            : "border-line-strong bg-surface",
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold text-ink truncate">{m.name}</div>
                        <div className="text-[11px] text-ink-muted truncate">
                          {m.profile?.roleTitle?.[lang] ?? (lang === "th" ? "ช่างเทคนิค" : "Technician")}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      {anyDayLeave && (
                        <span
                          className="inline-flex items-center rounded bg-purple-100 border border-purple-300 px-1.5 py-0.5 text-[10px] font-bold text-purple-800"
                          title={anyDayLeave.cleanReason || `${anyDayLeave.startDate} → ${anyDayLeave.endDate}`}
                        >
                          {lang === "th" ? "ลางาน" : "On Leave"} · {formatLeaveSummary(anyDayLeave, lang)}
                        </span>
                      )}
                      {conf ? (
                        <span className="inline-flex items-center rounded bg-rose-100 border border-rose-300 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-800">
                          {`${conf.startTime}-${conf.endTime}`}
                        </span>
                      ) : !leave && dayCount > 0 ? (
                        <span className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          {lang === "th" ? `${dayCount} งาน · ว่าง` : `${dayCount} job · Free`}
                        </span>
                      ) : !leave ? (
                        <span className="inline-flex items-center rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          {lang === "th" ? "ว่าง" : "Available"}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Date & Shift Time */}
          <div className="space-y-3.5">
            <Field
              label={lang === "th" ? "วันที่ปฏิบัติงาน" : "Dispatch Date"}
              required
              error={
                isDateOutOfRange
                  ? lang === "th"
                    ? `วันที่ต้องอยู่ในช่วงใบสั่งงาน (${woMinDate || "—"} → ${woMaxDate || "—"})`
                    : `Date must be within work order schedule (${woMinDate || "—"} → ${woMaxDate || "—"})`
                  : undefined
              }
              hint={
                woMinDate || woMaxDate
                  ? `${lang === "th" ? "ช่วงใบสั่งงาน:" : "Work Order:"} ${woMinDate || "—"} → ${woMaxDate || "—"}`
                  : undefined
              }
            >
              <Input
                type="date"
                value={date}
                min={woMinDate || undefined}
                max={woMaxDate || undefined}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </Field>

            {techDayDispatches.length > 0 && (
              <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-2.5 space-y-1.5 text-[11px]">
                <div className="font-semibold text-sky-900">
                  {selectedTechIds.length > 1
                    ? (lang === "th"
                        ? `คิวงานที่มีอยู่ (${techDayDispatches.length} งาน)`
                        : `Booked shifts (${techDayDispatches.length})`)
                    : (lang === "th"
                        ? `คิวงานของ ${selectedTech?.name || "ช่าง"} (${techDayDispatches.length} งาน)`
                        : `${selectedTech?.name || "Tech"}'s booked shifts (${techDayDispatches.length})`)}
                </div>
                <div className="flex flex-wrap gap-1">
                  {techDayDispatches.map((d) => (
                    <span
                      key={d.id}
                      className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-amber-900"
                    >
                      {selectedTechIds.length > 1 ? `${d.technicianName}: ` : ""}
                      {d.startTime}-{d.endTime}
                    </span>
                  ))}
                </div>
                {availableSlots.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    <span className="text-sky-800 font-medium">{lang === "th" ? "ช่วงว่าง:" : "Free:"}</span>
                    {availableSlots.map((slot) => (
                      <button
                        key={`${slot.startTime}-${slot.endTime}`}
                        type="button"
                        onClick={() => handleCustomTime(slot.startTime, slot.endTime)}
                        className={cn(
                          "rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-semibold transition cursor-pointer",
                          startTime === slot.startTime && endTime === slot.endTime
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
                        )}
                      >
                        + {slot.startTime}-{slot.endTime}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Compact Shift Preset Pills */}
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-ink block">
                {lang === "th" ? "กะงานด่วน" : "Quick Shift Presets"}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { key: "morning", label: lang === "th" ? "เช้า 08-12" : "Morning 08-12", busy: presetConflicts.morning },
                    { key: "afternoon", label: lang === "th" ? "บ่าย 13-17" : "Afternoon 13-17", busy: presetConflicts.afternoon },
                    { key: "full_day", label: lang === "th" ? "เต็มวัน 08-17" : "Full Day 08-17", busy: presetConflicts.full_day },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => selectPresetSlot(preset.key)}
                    className={cn(
                      "rounded-lg border px-2 py-2 text-center text-[11.5px] font-semibold transition cursor-pointer",
                      slotType === preset.key
                        ? "border-accent bg-accent-tint text-accent shadow-2xs"
                        : preset.busy
                        ? "border-rose-300 bg-rose-50/60 text-rose-700"
                        : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Start / End Time */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-semibold text-ink">
                  {lang === "th" ? "เวลาเริ่ม - สิ้นสุด *" : "Work Hours *"}
                </label>
                {calculatedHours > 0 && (
                  <span className="rounded bg-teal-50 border border-teal-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-800">
                    {lang === "th" ? `รวม ${calculatedHours} ชม.` : `Total: ${calculatedHours} hrs`}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Select value={startTime} onValueChange={handleStartTimeChange} className="font-mono">
                  {TIME_SLOT_OPTIONS.slice(0, -1).map((tVal) => {
                    const busy = isStartTimeBusy(tVal);
                    return (
                      <SelectOption key={tVal} value={tVal} disabled={busy}>
                        <span className="flex items-center gap-2 font-mono text-[12.5px]">
                          <span className={cn("h-2 w-2 rounded-full shrink-0", busy ? "bg-rose-500" : "bg-emerald-500")} />
                          <span className={busy ? "text-rose-600/80 line-through" : "text-ink"}>{tVal}</span>
                        </span>
                      </SelectOption>
                    );
                  })}
                </Select>

                <Select value={endTime} onValueChange={(val) => handleCustomTime(startTime, val)} className="font-mono">
                  {TIME_SLOT_OPTIONS.slice(1)
                    .filter((tVal) => tVal > startTime || tVal === endTime)
                    .map((tVal) => {
                      const overlaps = isEndTimeConflict(tVal);
                      return (
                        <SelectOption key={tVal} value={tVal} disabled={overlaps}>
                          <span className="flex items-center gap-2 font-mono text-[12.5px]">
                            <span className={cn("h-2 w-2 rounded-full shrink-0", overlaps ? "bg-rose-500" : "bg-emerald-500")} />
                            <span className={overlaps ? "text-rose-600/80 line-through" : "text-ink"}>{tVal}</span>
                          </span>
                        </SelectOption>
                      );
                    })}
                </Select>
              </div>
              {isInvalidTimeRange && (
                <p className="text-xs font-medium text-danger">
                  {lang === "th"
                    ? `เวลาเริ่มต้น (${startTime}) ต้องมาก่อนเวลาสิ้นสุด (${endTime})`
                    : `Start time (${startTime}) must be earlier than end time (${endTime})`}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Assignment & Scheduled Job Details (Ordered by Operational Importance) */}
        <div className="border-t border-line/70 pt-4 space-y-3.5">
          {/* Tier 1: Essential Dispatch Details */}
          <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-4">
            {/* 1. Location */}
            <Field label={lang === "th" ? "ตำแหน่งบนเรือ" : "Location"} required>
              <select
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink outline-none focus:border-accent focus:ring-2 focus:ring-focus-ring/30"
              >
                {DISPATCH_LOCATIONS.map((loc) => (
                  <option key={loc.value} value={loc.value}>
                    {loc[lang]}
                  </option>
                ))}
                <option value="__custom__">
                  {lang === "th" ? "อื่นๆ (ระบุเอง…)" : "Other (Custom…)"}
                </option>
              </select>
              {location === "__custom__" && (
                <Input
                  autoFocus
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder={
                    lang === "th"
                      ? "เช่น ห้องพักลูกเรือ, ดาดฟ้าท้ายเรือ, ท่าเรือ B..."
                      : "e.g. Crew Cabin, Aft Deck, Berth B..."
                  }
                  className="mt-2 h-9 text-[13px] bg-surface"
                />
              )}
            </Field>

            {/* 2. Priority Pills */}
            <Field label={lang === "th" ? "ความสำคัญ (Priority)" : "Priority"}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    {
                      id: "low",
                      th: "ต่ำ (Low)",
                      en: "Low",
                      activeCls: "border-slate-400 bg-slate-100 text-slate-800 shadow-2xs",
                      dotCls: "bg-slate-400",
                    },
                    {
                      id: "medium",
                      th: "ปานกลาง (Medium)",
                      en: "Medium",
                      activeCls: "border-sky-400 bg-sky-50 text-sky-800 shadow-2xs",
                      dotCls: "bg-sky-500",
                    },
                    {
                      id: "high",
                      th: "สูง (High)",
                      en: "High",
                      activeCls: "border-amber-400 bg-amber-50 text-amber-800 shadow-2xs",
                      dotCls: "bg-amber-500",
                    },
                    {
                      id: "urgent",
                      th: "เร่งด่วน (Urgent)",
                      en: "Urgent",
                      activeCls: "border-rose-400 bg-rose-50 text-rose-700 shadow-2xs",
                      dotCls: "bg-rose-500",
                    },
                  ] as const
                ).map((opt) => {
                  const selected = priority === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPriority(opt.id)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[12px] font-semibold transition cursor-pointer",
                        selected
                          ? opt.activeCls
                          : "border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      <span className={cn("h-2 w-2 rounded-full shrink-0", opt.dotCls)} />
                      <span className="truncate">{lang === "th" ? opt.th : opt.en}</span>
                    </button>
                  );
                })}
              </div>
            </Field>

            {/* 3. Assignment Status SegmentedControl */}
            <Field label={lang === "th" ? "สถานะการมอบหมาย" : "Assignment Status"}>
              <SegmentedControl
                size="sm"
                ariaLabel={lang === "th" ? "สถานะการมอบหมาย" : "Assignment Status"}
                value={status}
                onChange={setStatus}
                className="w-full justify-between"
                options={[
                  { value: "scheduled", label: lang === "th" ? "ตามกำหนดการ" : "Scheduled" },
                  { value: "in_progress", label: lang === "th" ? "กำลังปฏิบัติงาน" : "In Progress" },
                  { value: "completed", label: lang === "th" ? "เสร็จสิ้น" : "Completed" },
                  { value: "cancelled", label: lang === "th" ? "ยกเลิก" : "Cancelled" },
                ]}
              />
            </Field>
          </div>

          {/* Tier 2: Collapsible Additional Details */}
          {(() => {
            const filledExtrasCount = [
              requiredEquipmentRaw.trim(),
              requiredSkillsRaw.trim(),
              completionNotes.trim(),
              customJobNumber.trim(),
            ].filter(Boolean).length;

            return (
              <div className="rounded-xl border border-line bg-surface overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-chrome/40 transition cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
                    <span>
                      {lang === "th"
                        ? "รายละเอียดเพิ่มเติม (อุปกรณ์, ทักษะ, หมายเหตุ)"
                        : "Additional Details (Equipment, Skills, Notes)"}
                    </span>
                    {filledExtrasCount > 0 && (
                      <span className="rounded-full bg-accent/15 px-1.5 py-0.2 font-mono text-[10.5px] font-semibold text-accent">
                        {filledExtrasCount}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-ink-faint transition-transform duration-150",
                      showAdvanced && "rotate-180",
                    )}
                  />
                </button>

                {showAdvanced && (
                  <div className="border-t border-line/70 p-4 space-y-3.5 bg-canvas/30">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <Field label={lang === "th" ? "อุปกรณ์ที่ต้องใช้ (คั่นด้วยจุลภาค)" : "Required Equipment"}>
                        <Input
                          value={requiredEquipmentRaw}
                          onChange={(e) => setRequiredEquipmentRaw(e.target.value)}
                          placeholder={lang === "th" ? "เช่น Torque Wrench, Megger" : "e.g. Torque Wrench, Megger"}
                          className="bg-surface"
                        />
                      </Field>

                      <Field label={lang === "th" ? "ทักษะที่ต้องการ (คั่นด้วยจุลภาค)" : "Required Skills"}>
                        <Input
                          value={requiredSkillsRaw}
                          onChange={(e) => setRequiredSkillsRaw(e.target.value)}
                          placeholder={lang === "th" ? "เช่น Shaft Alignment, Welding" : "e.g. Shaft Alignment, Welding"}
                          className="bg-surface"
                        />
                      </Field>
                    </div>

                    <Field label={lang === "th" ? "หมายเหตุสรุปงาน (ถ้ามี)" : "Completion Notes (Optional)"}>
                      <Input
                        value={completionNotes}
                        onChange={(e) => setCompletionNotes(e.target.value)}
                        placeholder={lang === "th" ? "บันทึกเพิ่มเติมหลังปฏิบัติงาน" : "Post-work notes or remarks"}
                        className="bg-surface"
                      />
                    </Field>

                    <Field label={lang === "th" ? "เลขที่ Scheduled Job (ถ้ากำหนดเอง · ค่าเริ่มต้นอัตโนมัติ)" : "Scheduled Job Number (Optional · Auto-generated)"}>
                      <Input
                        value={customJobNumber}
                        onChange={(e) => setCustomJobNumber(e.target.value)}
                        placeholder={
                          lang === "th"
                            ? `อัตโนมัติ: ${workOrderNumber || "WO"}-...`
                            : `Auto: ${workOrderNumber || "WO"}-...`
                        }
                        className="bg-surface font-mono text-[12.5px]"
                      />
                    </Field>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </form>
    </Drawer>
  );
}
