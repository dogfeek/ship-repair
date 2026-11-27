// Maps to hr.work_assignments and hr.work_sessions in database schema
// Enforces company operational working schedule: 08:00 - 17:00
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export const WORKING_HOURS = {
  START: "08:00",
  END: "17:00",
  MORNING_START: "08:00",
  MORNING_END: "12:00",
  AFTERNOON_START: "13:00",
  AFTERNOON_END: "17:00",
} as const;

// 24-hour flexible time options supporting full 24 hours (00:00 - 24:00)
export const TIME_SLOT_OPTIONS = [
  "00:00", "00:30", "01:00", "01:30", "02:00", "02:30",
  "03:00", "03:30", "04:00", "04:30", "05:00", "05:30",
  "06:00", "06:30", "07:00", "07:30", "08:00", "08:30",
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "12:00", "12:30", "13:00", "13:30", "14:00", "14:30",
  "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
  "18:00", "18:30", "19:00", "19:30", "20:00", "20:30",
  "21:00", "21:30", "22:00", "22:30", "23:00", "23:30",
  "24:00",
] as const;

export const DISPATCH_STATUSES = ["scheduled", "in_progress", "completed", "cancelled"] as const;
export type DispatchStatus = (typeof DISPATCH_STATUSES)[number];

export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, { th: string; en: string; color: string }> = {
  scheduled: { th: "ตามกำหนดการ", en: "Scheduled", color: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-300/40" },
  in_progress: { th: "กำลังปฏิบัติงาน", en: "In Progress", color: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300/40" },
  completed: { th: "เสร็จสิ้น", en: "Completed", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300/40" },
  cancelled: { th: "ยกเลิก", en: "Cancelled", color: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-300/40" },
};

export const DISPATCH_ROLES = [
  "lead",
  "mechanical",
  "electrical",
  "hydraulic",
  "hull_welder",
  "inspector",
  "assistant",
] as const;
export type DispatchRole = (typeof DISPATCH_ROLES)[number];

export const DISPATCH_ROLE_LABELS: Record<DispatchRole, { th: string; en: string }> = {
  lead: { th: "หัวหน้าชุดช่าง", en: "Lead Technician" },
  mechanical: { th: "ช่างเครื่องกลเรือ", en: "Marine Mechanical" },
  electrical: { th: "ช่างไฟและอิเล็กทรอนิกส์", en: "Marine Electrical" },
  hydraulic: { th: "ช่างระบบไฮดรอลิกและหางเสือ", en: "Hydraulics & Steering" },
  hull_welder: { th: "ช่างตัวเรือและงานเชื่อม", en: "Hull & Welding" },
  inspector: { th: "ช่างตรวจสอบคุณภาพ", en: "QC Inspector" },
  assistant: { th: "ช่างผู้ช่วย", en: "Assistant" },
};

export const DISPATCH_LOCATIONS = [
  { value: "main_engine_room", th: "ห้องเครื่องยนต์ใหญ่", en: "Main Engine Room" },
  { value: "steering_gear", th: "ห้องหางเสือ", en: "Steering Gear Room" },
  { value: "main_deck", th: "ดาดฟ้าเรือ & กว้านสมอ", en: "Main Deck & Windlass" },
  { value: "generator_room", th: "ห้องสวิตช์บอร์ด & เจนเนอเรเตอร์", en: "Generator & Switchboard Room" },
  { value: "underwater_hull", th: "ใต้ท้องเรือ / ดรายด็อก", en: "Underwater Hull / Drydock" },
  { value: "bridge_navigation", th: "สะพานเดินเรือ", en: "Bridge & Navigation" },
] as const;

export const TASK_INSTRUCTION_TEMPLATES = [
  {
    labelTh: "🔧 ถอดประกอบ & เปลี่ยนชุดซีล",
    labelEn: "🔧 Overhaul & Replace Seals",
    descTh: "ถอดประกอบ ตรวจวัดระยะเคลียแรนซ์ และเปลี่ยนชุดซีลตามมาตรฐานความปลอดภัยทางเรือ",
    descEn: "Disassemble, inspect clearance measurements, and replace seal kit to marine standards.",
  },
  {
    labelTh: "💧 ทดสอบไฮดรอลิก & รอยรั่ว",
    labelEn: "💧 Test Hydraulic & Leaks",
    descTh: "ทดสอบแรงดันระบบไฮดรอลิก ตรวจเช็ครอยรั่วซึม และเปลี่ยนท่อทางแรงดันสูง",
    descEn: "Pressure test hydraulic system, verify zero leakage, and replace high-pressure lines.",
  },
  {
    labelTh: "⚡ ตรวจระบบไฟ & สวิตช์บอร์ด",
    labelEn: "⚡ Check Power & Switchboard",
    descTh: "วัดค่าความเป็นฉนวน (Megger Test), ตรวจสอบขั้วต่อสายไฟ และทดสอบระบบสวิตช์บอร์ด",
    descEn: "Megger test insulation, inspect electrical terminations, and verify switchboard operation.",
  },
  {
    labelTh: "🎯 ตั้งศูนย์เพลาใบจักร",
    labelEn: "🎯 Shaft Alignment Check",
    descTh: "ตรวจสอบการตั้งศูนย์เพลาใบจักร (Alignment Check) และวัดค่าความคลาดเคลื่อนให้อยู่ในเกณฑ์",
    descEn: "Perform propeller shaft alignment check and verify deflection tolerance within marine limits.",
  },
  {
    labelTh: "🛢️ เปลี่ยนถ่ายน้ำมัน & ล้างกรอง",
    labelEn: "🛢️ Lube Oil & Filter Service",
    descTh: "ทำความสะอาดห้องเผาไหม้ เปลี่ยนไส้กรอง และเปลี่ยนถ่ายน้ำมันหล่อลื่นตามรอบบำรุงรักษา",
    descEn: "Clean combustion chamber, change filters, and renew lubricating oil as per maintenance schedule.",
  },
] as const;

export type TechnicianDispatch = {
  id: string;
  jobCode: string; // Unique job code for technician check-in and field reports (e.g. JC-261126-0001-M01)
  workOrderId: string;
  projectId: string;
  vesselId?: string;
  vesselName?: string;
  workOrderNumber?: string;
  workOrderTitle?: string;
  technicianId: string;
  technicianName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // "08:00"
  endTime: string; // "17:00"
  hours: number;
  slotType: "morning" | "afternoon" | "full_day" | "custom";
  role: DispatchRole | string;
  location?: string;
  taskDescription: string;
  status: DispatchStatus;
  createdAt: string;
};

export type CreateDispatchInput = {
  workOrderId: string;
  projectId: string;
  technicianId: string;
  technicianName: string;
  vesselId?: string;
  vesselName?: string;
  workOrderNumber?: string;
  workOrderTitle?: string;
  jobCode?: string;
  date: string;
  startTime: string;
  endTime: string;
  slotType?: "morning" | "afternoon" | "full_day" | "custom";
  role?: DispatchRole | string;
  location?: string;
  taskDescription: string;
  status?: DispatchStatus;
};

export function generateJobCode(
  date: string,
  workOrderNumber?: string,
  techName?: string,
  seq = 1,
): string {
  const cleanDate = (date || new Date().toISOString().slice(0, 10)).replace(/-/g, "").slice(2);
  const cleanWo = workOrderNumber ? workOrderNumber.replace(/\D/g, "").slice(-4) || "0001" : "0001";
  const initials = techName
    ? techName
        .split(" ")
        .map((p) => p[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : "TC";
  const seqStr = String(seq).padStart(2, "0");
  return `JC-${cleanDate}-${cleanWo}-${initials}${seqStr}`;
}

export function checkTechnicianScheduleConflict({
  technicianId,
  date,
  startTime,
  endTime,
  excludeDispatchId,
  dispatches,
}: {
  technicianId: string;
  date: string;
  startTime: string;
  endTime: string;
  excludeDispatchId?: string;
  dispatches: TechnicianDispatch[];
}): TechnicianDispatch | null {
  if (!technicianId || !date || !startTime || !endTime) return null;
  const [sh1, sm1] = startTime.split(":").map(Number);
  const [eh1, em1] = endTime.split(":").map(Number);
  const startMin1 = sh1 * 60 + sm1;
  const endMin1 = eh1 * 60 + em1;

  return (
    dispatches.find((d) => {
      if (d.id === excludeDispatchId) return false;
      if (d.technicianId !== technicianId) return false;
      if (d.date !== date) return false;
      if (d.status === "cancelled") return false;

      const [sh2, sm2] = d.startTime.split(":").map(Number);
      const [eh2, em2] = d.endTime.split(":").map(Number);
      const startMin2 = sh2 * 60 + sm2;
      const endMin2 = eh2 * 60 + em2;

      // Overlap when shift 1 starts before shift 2 ends AND shift 2 starts before shift 1 ends
      return startMin1 < endMin2 && startMin2 < endMin1;
    }) ?? null
  );
}

const DISPATCH_STORAGE_KEY = "ems_technician_dispatches_store";
const DISPATCH_INITIALIZED_KEY = "ems_technician_dispatches_initialized_v3";
const DELETED_WORK_ORDERS_KEY = "ems_deleted_work_orders_store";
const DELETED_DISPATCHES_KEY = "ems_deleted_dispatches_store";

export function getDeletedWorkOrderIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_WORK_ORDERS_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

export function recordDeletedWorkOrder(workOrderId: string) {
  try {
    const set = getDeletedWorkOrderIds();
    set.add(workOrderId);
    localStorage.setItem(DELETED_WORK_ORDERS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

export function getDeletedDispatchIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_DISPATCHES_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

export function recordDeletedDispatch(dispatchId: string) {
  try {
    const set = getDeletedDispatchIds();
    set.add(dispatchId);
    localStorage.setItem(DELETED_DISPATCHES_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

export function deleteDispatchesByWorkOrderId(workOrderId: string): TechnicianDispatch[] {
  recordDeletedWorkOrder(workOrderId);
  const all = getStoredDispatches();
  const remaining = all.filter((d) => d.workOrderId !== workOrderId);
  saveStoredDispatches(remaining);
  return remaining;
}

export function reconcileDispatchesWithWorkOrders(projectId: string, activeWorkOrders: { id: string }[]) {
  try {
    const activeIds = new Set(activeWorkOrders.map((w) => w.id));
    const all = getStoredDispatches();
    let changed = false;
    const remaining = all.filter((d) => {
      // If dispatch belongs to this project, but workOrderId is not in active work orders from DB, it's deleted!
      if (d.projectId === projectId && !activeIds.has(d.workOrderId)) {
        changed = true;
        recordDeletedWorkOrder(d.workOrderId);
        return false;
      }
      return true;
    });
    if (changed) {
      saveStoredDispatches(remaining);
    }
    return remaining;
  } catch {
    return [];
  }
}

function computeHours(startTime: string, endTime: string, slotType?: string): number {
  if (slotType === "full_day" || (startTime === "08:00" && endTime === "17:00")) {
    return 8; // 8 hours work + 1 hour lunch
  }
  if (slotType === "morning" || (startTime === "08:00" && endTime === "12:00")) {
    return 4;
  }
  if (slotType === "afternoon" || (startTime === "13:00" && endTime === "17:00")) {
    return 4;
  }
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  let diffMinutes = eh * 60 + em - (sh * 60 + sm);
  if (diffMinutes < 0) diffMinutes += 24 * 60; // handles overnight shifts
  // Deduct 1 hr lunch if shift spans standard lunch (12:00-13:00) and is >= 5 hrs
  if (sh <= 12 && eh >= 13 && diffMinutes >= 300) {
    diffMinutes -= 60;
  }
  return Math.max(0.5, Math.round((diffMinutes / 60) * 10) / 10);
}

// Real database work assignments from hr.work_assignments in schema_dump_43with_data.sql
export const REAL_DB_WORK_ASSIGNMENTS: TechnicianDispatch[] = [];

// Seed IDs that should be permanently purged if ever encountered
export const DUMMY_SEED_DISPATCH_IDS = new Set([
  "354074b5-6997-4dd8-a36d-6ea711a7b999",
  "d6d71044-c56a-4cbe-a055-f01f7a22ab2a",
  "d0fa7a0c-b986-42f0-8fb2-411d0c9edce1",
  "ec5393de-41a3-4c17-928f-6e1ee7e8aa98",
  "efd30aea-213a-47b1-808f-bd8a7d0f5375",
]);

function getStoredDispatches(): TechnicianDispatch[] {
  try {
    const deletedWOs = getDeletedWorkOrderIds();
    const deletedDispatches = getDeletedDispatchIds();
    const raw = localStorage.getItem(DISPATCH_STORAGE_KEY);
    const initialized = localStorage.getItem(DISPATCH_INITIALIZED_KEY);

    let list: TechnicianDispatch[] = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed;
      }
    } else if (!initialized) {
      // First-time seed only
      list = [...REAL_DB_WORK_ASSIGNMENTS];
      localStorage.setItem(DISPATCH_INITIALIZED_KEY, "true");
    }

    // Strictly filter out any dispatch tied to a deleted work order, deleted dispatch ID, or dummy mock seed
    let changed = false;
    const initialLen = list.length;
    list = list.filter((d) => {
      if (DUMMY_SEED_DISPATCH_IDS.has(d.id)) return false;
      if (deletedWOs.has(d.workOrderId)) return false;
      if (deletedDispatches.has(d.id)) return false;
      if (d.workOrderId === "seed-wo-1" || d.workOrderId === "seed-wo-2") return false;
      if (d.workOrderId === "a2d89475-e914-4027-bc45-f5aefe817833") return false;
      if (d.workOrderId === "9bca5c8f-30b5-434e-9c96-76dabaa51fd8") return false;
      if (d.workOrderId === "b8753e1b-cb2b-4765-82b8-c03bcbd0f94d") return false;
      return true;
    });

    if (list.length !== initialLen) {
      changed = true;
    }

    // Ensure valid jobCodes
    const cleaned = list.map((d, idx) => {
      if (!d.jobCode) {
        changed = true;
        return {
          ...d,
          jobCode: generateJobCode(d.date, d.workOrderNumber, d.technicianName, idx + 1),
        };
      }
      return d;
    });

    if (changed) {
      saveStoredDispatches(cleaned);
    }
    return cleaned;
  } catch {
    return [];
  }
}

function saveStoredDispatches(list: TechnicianDispatch[]) {
  try {
    localStorage.setItem(DISPATCH_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function useAllDispatches() {
  return useQuery({
    queryKey: ["technician-dispatches"],
    queryFn: async () => {
      const stored = getStoredDispatches();
      if (stored.length === 0) return [];

      const projectIds = Array.from(new Set(stored.map((d) => d.projectId).filter(Boolean)));
      if (projectIds.length === 0) return stored;

      try {
        const results = await Promise.allSettled(
          projectIds.map((pid) => apiClient.get<{ id: string }[]>(`/projects/${pid}/work-orders`)),
        );

        let cleaned = [...stored];
        let hasChanges = false;

        results.forEach((res, idx) => {
          const pid = projectIds[idx];
          if (res.status === "fulfilled" && Array.isArray(res.value)) {
            const activeWoIds = new Set(res.value.map((wo) => wo.id));

            cleaned = cleaned.filter((d) => {
              // If dispatch belongs to this project, but workOrderId is missing in DB active work orders, purge it!
              if (d.projectId === pid && !activeWoIds.has(d.workOrderId)) {
                recordDeletedWorkOrder(d.workOrderId);
                hasChanges = true;
                return false;
              }
              return true;
            });
          } else if (res.status === "rejected") {
            // Project does not exist or was deleted from database -> purge all dispatches for this project!
            cleaned = cleaned.filter((d) => {
              if (d.projectId === pid) {
                recordDeletedWorkOrder(d.workOrderId);
                hasChanges = true;
                return false;
              }
              return true;
            });
          }
        });

        if (hasChanges) {
          saveStoredDispatches(cleaned);
        }
        return cleaned;
      } catch {
        return stored;
      }
    },
  });
}

export function useWorkOrderDispatches(workOrderId: string | undefined) {
  return useQuery({
    queryKey: ["technician-dispatches", "work-order", workOrderId],
    queryFn: () => {
      if (!workOrderId) return [];
      const all = getStoredDispatches();
      return all.filter((d) => d.workOrderId === workOrderId);
    },
    enabled: !!workOrderId,
  });
}

export function useTechnicianDispatches(technicianId: string | undefined) {
  return useQuery({
    queryKey: ["technician-dispatches", "technician", technicianId],
    queryFn: async () => {
      if (!technicianId) return [];
      const all = getStoredDispatches();
      return all.filter((d) => d.technicianId === technicianId);
    },
    enabled: !!technicianId,
  });
}

export function useCreateDispatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateDispatchInput) => {
      const all = getStoredDispatches();

      // Check conflict before creating
      const conflict = checkTechnicianScheduleConflict({
        technicianId: input.technicianId,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        dispatches: all,
      });
      if (conflict) {
        const vesselPart = conflict.vesselName ? ` บนเรือ "${conflict.vesselName}"` : "";
        throw new Error(
          `ตารางงานชนกัน: ช่าง ${conflict.technicianName} มีคิวปฏิบัติงาน${vesselPart} วันที่ ${conflict.date} (${conflict.startTime} - ${conflict.endTime} น.) อยู่แล้ว`,
        );
      }

      const hours = computeHours(input.startTime, input.endTime, input.slotType);
      const seq = all.filter((d) => d.date === input.date).length + 1;
      const jobCode =
        input.jobCode ||
        generateJobCode(input.date, input.workOrderNumber, input.technicianName, seq);

      const newDispatch: TechnicianDispatch = {
        id: `disp-${Date.now()}`,
        jobCode,
        workOrderId: input.workOrderId,
        projectId: input.projectId,
        vesselId: input.vesselId,
        vesselName: input.vesselName,
        workOrderNumber: input.workOrderNumber,
        workOrderTitle: input.workOrderTitle,
        technicianId: input.technicianId,
        technicianName: input.technicianName,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        hours,
        slotType: input.slotType ?? "custom",
        role: input.role ?? "mechanical",
        location: input.location ?? "main_engine_room",
        taskDescription: input.taskDescription,
        status: input.status ?? "scheduled",
        createdAt: new Date().toISOString(),
      };
      all.unshift(newDispatch);
      saveStoredDispatches(all);
      return newDispatch;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "work-order", vars.workOrderId] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "technician", vars.technicianId] });
    },
  });
}

export function useUpdateDispatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<TechnicianDispatch> & { id: string }) => {
      const all = getStoredDispatches();
      const idx = all.findIndex((d) => d.id === id);
      if (idx === -1) throw new Error("Dispatch not found");
      const current = all[idx];
      const targetTechId = patch.technicianId ?? current.technicianId;
      const targetDate = patch.date ?? current.date;
      const targetStart = patch.startTime ?? current.startTime;
      const targetEnd = patch.endTime ?? current.endTime;

      if (patch.status !== "cancelled") {
        const conflict = checkTechnicianScheduleConflict({
          technicianId: targetTechId,
          date: targetDate,
          startTime: targetStart,
          endTime: targetEnd,
          excludeDispatchId: id,
          dispatches: all,
        });
        if (conflict) {
          const vesselPart = conflict.vesselName ? ` บนเรือ "${conflict.vesselName}"` : "";
          throw new Error(
            `ตารางงานชนกัน: ช่าง ${conflict.technicianName} มีคิวปฏิบัติงาน${vesselPart} วันที่ ${conflict.date} (${conflict.startTime} - ${conflict.endTime} น.) อยู่แล้ว`,
          );
        }
      }

      const updated = { ...current, ...patch };
      if (patch.startTime || patch.endTime) {
        updated.hours = computeHours(updated.startTime, updated.endTime, updated.slotType);
      }
      all[idx] = updated;
      saveStoredDispatches(all);
      return updated;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "work-order", updated.workOrderId] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "technician", updated.technicianId] });
    },
  });
}

export function useDeleteDispatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      recordDeletedDispatch(id);
      const all = getStoredDispatches();
      const filtered = all.filter((d) => d.id !== id);
      saveStoredDispatches(filtered);
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
    },
  });
}

export function useClearTechnicianDispatches() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (technicianId: string) => {
      const all = getStoredDispatches();
      const removed = all.filter((d) => d.technicianId === technicianId);
      for (const d of removed) {
        recordDeletedDispatch(d.id);
      }
      const filtered = all.filter((d) => d.technicianId !== technicianId);
      saveStoredDispatches(filtered);
      return { technicianId, removedCount: removed.length };
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "technician", vars] });
    },
  });
}

export function useSyncDispatches() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const stored = getStoredDispatches();
      if (stored.length === 0) return { removedCount: 0, remainingCount: 0 };

      const projectIds = Array.from(new Set(stored.map((d) => d.projectId).filter(Boolean)));
      if (projectIds.length === 0) return { removedCount: 0, remainingCount: stored.length };

      const results = await Promise.allSettled(
        projectIds.map((pid) => apiClient.get<{ id: string }[]>(`/projects/${pid}/work-orders`)),
      );

      let cleaned = [...stored];
      const initialCount = cleaned.length;

      results.forEach((res, idx) => {
        const pid = projectIds[idx];
        if (res.status === "fulfilled" && Array.isArray(res.value)) {
          const activeWoIds = new Set(res.value.map((wo) => wo.id));
          cleaned = cleaned.filter((d) => {
            if (d.projectId === pid && !activeWoIds.has(d.workOrderId)) {
              recordDeletedWorkOrder(d.workOrderId);
              recordDeletedDispatch(d.id);
              return false;
            }
            return true;
          });
        } else if (res.status === "rejected") {
          cleaned = cleaned.filter((d) => {
            if (d.projectId === pid) {
              recordDeletedWorkOrder(d.workOrderId);
              recordDeletedDispatch(d.id);
              return false;
            }
            return true;
          });
        }
      });

      saveStoredDispatches(cleaned);
      return {
        removedCount: initialCount - cleaned.length,
        remainingCount: cleaned.length,
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
    },
  });
}
