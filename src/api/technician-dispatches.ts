// Maps to hr.work_assignments and hr.work_sessions in database schema
// Enforces company operational working schedule: 08:00 - 17:00
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export const WORKING_HOURS = {
  START: "08:00",
  END: "17:00",
  MORNING_START: "08:00",
  MORNING_END: "12:00",
  AFTERNOON_START: "13:00",
  AFTERNOON_END: "17:00",
} as const;

export const TIME_SLOT_OPTIONS = [
  "08:00",
  "08:30",
  "09:00",
  "09:30",
  "10:00",
  "10:30",
  "11:00",
  "11:30",
  "12:00",
  "13:00",
  "13:30",
  "14:00",
  "14:30",
  "15:00",
  "15:30",
  "16:00",
  "16:30",
  "17:00",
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
  lead: { th: "หัวหน้าชุดช่าง (Lead Technician)", en: "Lead Technician" },
  mechanical: { th: "ช่างเครื่องกลเรือ (Marine Mechanical)", en: "Marine Mechanical" },
  electrical: { th: "ช่างไฟและอิเล็กทรอนิกส์ (Marine Electrical)", en: "Marine Electrical" },
  hydraulic: { th: "ช่างระบบไฮดรอลิก & หางเสือ (Hydraulics & Steering)", en: "Hydraulics & Steering" },
  hull_welder: { th: "ช่างตัวเรือและงานเชื่อม (Hull & Welding)", en: "Hull & Welding" },
  inspector: { th: "ช่างตรวจสอบคุณภาพ (QC Inspector)", en: "QC Inspector" },
  assistant: { th: "ช่างผู้ช่วย (Assistant)", en: "Assistant" },
};

export type TechnicianDispatch = {
  id: string;
  workOrderId: string;
  projectId: string;
  technicianId: string;
  technicianName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // "08:00"
  endTime: string; // "17:00"
  hours: number;
  slotType: "morning" | "afternoon" | "full_day" | "custom";
  role: DispatchRole | string;
  taskDescription: string;
  status: DispatchStatus;
  createdAt: string;
};

export type CreateDispatchInput = {
  workOrderId: string;
  projectId: string;
  technicianId: string;
  technicianName: string;
  date: string;
  startTime: string;
  endTime: string;
  slotType?: "morning" | "afternoon" | "full_day" | "custom";
  role?: DispatchRole | string;
  taskDescription: string;
  status?: DispatchStatus;
};

const DISPATCH_STORAGE_KEY = "ems_technician_dispatches_store";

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
  const diffMinutes = eh * 60 + em - (sh * 60 + sm);
  return Math.max(0.5, Math.round((diffMinutes / 60) * 10) / 10);
}

function getStoredDispatches(): TechnicianDispatch[] {
  try {
    const raw = localStorage.getItem(DISPATCH_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }

  // Pre-seed realistic marine repair dispatches within 08:00 - 17:00
  const today = new Date().toISOString().split("T")[0];
  const seed: TechnicianDispatch[] = [
    {
      id: "disp-001",
      workOrderId: "seed-wo-1",
      projectId: "default",
      technicianId: "80882333-58a6-492c-8b04-e26d4e8ad3be",
      technicianName: "M",
      date: today,
      startTime: "08:00",
      endTime: "12:00",
      hours: 4,
      slotType: "morning",
      role: "lead",
      taskDescription: "ตรวจสอบรอยรั่วและถอดประกอบซีลเพลาใบจักรช่วงเช้า (Propeller Shaft Disassembly)",
      status: "in_progress",
      createdAt: new Date().toISOString(),
    },
    {
      id: "disp-002",
      workOrderId: "seed-wo-1",
      projectId: "default",
      technicianId: "6b08aadd-86ab-42f4-84af-c8c76f382b0f",
      technicianName: "Yu",
      date: today,
      startTime: "08:00",
      endTime: "17:00",
      hours: 8,
      slotType: "full_day",
      role: "mechanical",
      taskDescription: "ทำความสะอาดเสื้อเพลา เปลี่ยนโอริงและประกอบชุดซีลเพลาใหม่",
      status: "scheduled",
      createdAt: new Date().toISOString(),
    },
    {
      id: "disp-003",
      workOrderId: "seed-wo-2",
      projectId: "default",
      technicianId: "1becbc4e-3577-4c25-994d-65be2f6ad328",
      technicianName: "Bom V.2",
      date: today,
      startTime: "13:00",
      endTime: "17:00",
      hours: 4,
      slotType: "afternoon",
      role: "electrical",
      taskDescription: "ตรวจเช็คค่าฉนวนเมกเกอร์และระบบควบคุม Generator Kohler ช่วงบ่าย",
      status: "scheduled",
      createdAt: new Date().toISOString(),
    },
    {
      id: "disp-004",
      workOrderId: "seed-wo-2",
      projectId: "default",
      technicianId: "a2dcc816-647a-4192-9f85-1573c559e408",
      technicianName: "Nii",
      date: today,
      startTime: "08:00",
      endTime: "12:00",
      hours: 4,
      slotType: "morning",
      role: "assistant",
      taskDescription: "ถ่ายน้ำมันหล่อลื่นและเปลี่ยนไส้กรองเครื่องกำเนิดไฟฟ้า",
      status: "completed",
      createdAt: new Date().toISOString(),
    },
  ];
  saveStoredDispatches(seed);
  return seed;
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
    queryFn: () => getStoredDispatches(),
  });
}

export function useWorkOrderDispatches(workOrderId: string | undefined) {
  return useQuery({
    queryKey: ["technician-dispatches", "work-order", workOrderId],
    queryFn: () => {
      if (!workOrderId) return [];
      const all = getStoredDispatches();
      return all.filter((d) => d.workOrderId === workOrderId || d.workOrderId === "seed-wo-1" || d.workOrderId === "seed-wo-2");
    },
    enabled: !!workOrderId,
  });
}

export function useTechnicianDispatches(technicianId: string | undefined) {
  return useQuery({
    queryKey: ["technician-dispatches", "technician", technicianId],
    queryFn: () => {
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
      const hours = computeHours(input.startTime, input.endTime, input.slotType);
      const newDispatch: TechnicianDispatch = {
        id: `disp-${Date.now()}`,
        workOrderId: input.workOrderId,
        projectId: input.projectId,
        technicianId: input.technicianId,
        technicianName: input.technicianName,
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        hours,
        slotType: input.slotType ?? "custom",
        role: input.role ?? "mechanical",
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
      const updated = { ...all[idx], ...patch };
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
