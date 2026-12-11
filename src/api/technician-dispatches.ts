// Maps to hr.work_assignments and operations.scheduled_jobs in database schema
// 100% Database-backed (no browser storage).
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { apiClient, ApiError } from "./client.ts";
import { useCurrentUser } from "@/contexts/current-user.tsx";
import { PERMISSIONS } from "@/lib/permissions.ts";
import { toLocalDateKey } from "@/lib/date-utils.ts";

const UUID_LIKE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SJ_MARKER_RE = /\s*\[SJ:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/i;
const WO_MARKER_RE = /\s*\[WO:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]/i;

function isUuidLike(v?: string | null): v is string {
  return Boolean(v && UUID_LIKE_RE.test(v.trim()));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractDispatchArray(res: any): any[] {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.items)) return res.items;
  return [];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawScheduledJob = Record<string, any>;

function parseAssignmentNotes(notes?: string | null): {
  taskDescription: string;
  scheduledJobId?: string;
  workOrderId?: string;
} {
  const raw = String(notes || "");
  const sjMatch = raw.match(SJ_MARKER_RE);
  const woMatch = raw.match(WO_MARKER_RE);
  const scheduledJobId = sjMatch ? sjMatch[1] : undefined;
  const workOrderId = woMatch ? woMatch[1] : undefined;
  const taskDescription = raw.replace(SJ_MARKER_RE, "").replace(WO_MARKER_RE, "").trim();
  return { taskDescription, scheduledJobId, workOrderId };
}

function formatAssignmentNotes(
  taskDescription?: string,
  scheduledJobId?: string,
  workOrderId?: string,
): string | undefined {
  let out = (taskDescription || "").replace(SJ_MARKER_RE, "").replace(WO_MARKER_RE, "").trim();
  if (scheduledJobId && isUuidLike(scheduledJobId)) {
    out = out ? `${out} [SJ:${scheduledJobId.trim()}]` : `[SJ:${scheduledJobId.trim()}]`;
  }
  if (workOrderId && isUuidLike(workOrderId)) {
    out = out ? `${out} [WO:${workOrderId.trim()}]` : `[WO:${workOrderId.trim()}]`;
  }
  return out || undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractScheduledJobId(raw: any): string | undefined {
  const direct = raw?.scheduledJobId || raw?.scheduled_job_id;
  if (direct) return String(direct);
  return parseAssignmentNotes(raw?.notes).scheduledJobId;
}

function isoToBangkokHHmm(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(bkk.getUTCHours()).padStart(2, "0");
  const mm = String(bkk.getUTCMinutes()).padStart(2, "0");
  if (hh === "23" && mm === "59") return "24:00";
  return `${hh}:${mm}`;
}

function normalizeTimeValue(value?: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const trimmed = value.trim();
  const timeMatch = trimmed.match(/^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/);
  if (timeMatch) return `${timeMatch[1]}:${timeMatch[2]}`;
  return isoToBangkokHHmm(trimmed);
}

function inferSlotType(startTime: string, endTime: string): TechnicianDispatch["slotType"] {
  if (startTime === "08:00" && endTime === "17:00") return "full_day";
  if (startTime === "08:00" && endTime === "12:00") return "morning";
  if (startTime === "13:00" && endTime === "17:00") return "afternoon";
  return "custom";
}

function parseLocationValue(rawLoc?: string | null): string {
  if (!rawLoc) return "main_engine_room";
  const trimmed = rawLoc.trim();
  const byValue = DISPATCH_LOCATIONS.find((l) => l.value === trimmed);
  if (byValue) return byValue.value;
  const byLabel = DISPATCH_LOCATIONS.find(
    (l) => `${l.en} (${l.th})` === trimmed || l.en === trimmed || l.th === trimmed,
  );
  return byLabel ? byLabel.value : trimmed;
}

type ScheduledJobsResult = {
  map: Map<string, RawScheduledJob>;
  loaded: boolean;
};

async function fetchScheduledJobsMap(): Promise<ScheduledJobsResult> {
  const map = new Map<string, RawScheduledJob>();
  try {
    const res = await apiClient.get<unknown>("/work-orders/scheduling");
    for (const row of extractDispatchArray(res)) {
      if (row && row.id) {
        map.set(String(row.id), row as RawScheduledJob);
      }
    }
    return { map, loaded: true };
  } catch (err) {
    if (err instanceof ApiError && (err.statusCode === 403 || err.statusCode === 404 || err.statusCode === 405)) {
      return { map, loaded: false };
    }
    throw err;
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function filterAndPruneOrphanedAssignments(rows: any[], sjResult: ScheduledJobsResult): any[] {
  if (!sjResult.loaded) return rows;
  return rows.filter((row) => {
    const sjId = extractScheduledJobId(row);
    if (sjId && !sjResult.map.has(sjId)) {
      return false;
    }
    return true;
  });
}

function toBangkokYmd(raw?: string | null): string {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  if (!raw) return fmt.format(new Date());
  const trimmed = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (trimmed.includes("T")) {
    const d = new Date(trimmed);
    if (!Number.isNaN(d.getTime())) return fmt.format(d);
  }
  return trimmed.slice(0, 10);
}

function enrichWithTeamNames(dispatches: TechnicianDispatch[], queryClient: QueryClient): TechnicianDispatch[] {
  const members = queryClient.getQueryData<{ id: string; name: string }[]>(["team-members"]);
  if (!members || members.length === 0) return dispatches;
  const nameMap = new Map(members.map((m) => [m.id, m.name]));
  return dispatches.map((d) => {
    const resolved = nameMap.get(d.technicianId);
    return resolved && resolved.trim() !== "" ? { ...d, technicianName: resolved } : d;
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeDispatch(raw: any, scheduledJobsMap?: Map<string, RawScheduledJob>): TechnicianDispatch {
  const id = String(raw?.id || "");
  const parsedNotes = parseAssignmentNotes(raw?.notes);
  const directSjId = extractScheduledJobId(raw);
  const sj = directSjId && scheduledJobsMap ? scheduledJobsMap.get(String(directSjId)) : undefined;

  const workOrderNumber =
    raw?.workOrderNumber || raw?.work_order_number || raw?.workOrder?.number;
  const technicianId = String(
    raw?.teamMemberId ||
      raw?.team_member_id ||
      raw?.teamMember?.id ||
      raw?.technicianId ||
      raw?.technician_id ||
      raw?.userId ||
      raw?.user_id ||
      raw?.user?.id ||
      "",
  );
  const technicianName = String(
    raw?.technicianNickname ||
      raw?.technician_nickname ||
      raw?.teamMember?.nickname ||
      raw?.teamMember?.nickName ||
      raw?.teamMember?.nick_name ||
      raw?.user?.nickname ||
      raw?.user?.nickName ||
      raw?.user?.nick_name ||
      raw?.technician?.nickname ||
      raw?.technician?.nickName ||
      raw?.technician?.nick_name ||
      raw?.technicianName ||
      raw?.technician_name ||
      raw?.teamMember?.name ||
      raw?.userName ||
      raw?.user_name ||
      raw?.user?.name ||
      raw?.technician?.name ||
      "",
  );

  const rawDate = String(
    sj?.scheduledDate ||
      sj?.scheduled_date ||
      raw?.date ||
      raw?.shiftDate ||
      raw?.shift_date ||
      raw?.assignedAt ||
      raw?.createdAt ||
      raw?.created_at ||
      "",
  );
  const date = toBangkokYmd(rawDate);

  const startTime =
    normalizeTimeValue(sj?.scheduledStartTime || sj?.scheduled_start_time) ||
    normalizeTimeValue(raw?.startTime || raw?.start_time) ||
    WORKING_HOURS.START;
  const endTime =
    normalizeTimeValue(sj?.scheduledEndTime || sj?.scheduled_end_time) ||
    normalizeTimeValue(raw?.endTime || raw?.end_time) ||
    WORKING_HOURS.END;
  const slotType = (raw?.slotType || raw?.slot_type || inferSlotType(startTime, endTime)) as TechnicianDispatch["slotType"];
  const hours = Number(raw?.hours) || computeHours(startTime, endTime, slotType);

  const scheduledJobNumber = sj?.jobNumber ? String(sj.jobNumber) : undefined;
  const dbJobCode =
    scheduledJobNumber ||
    workOrderNumber ||
    raw?.jobCode ||
    raw?.job_code ||
    (raw?.workOrderId ? `WO-${String(raw.workOrderId).slice(0, 6).toUpperCase()}` : "—");

  return {
    id,
    jobCode: String(dbJobCode),
    workOrderId: String(raw?.workOrderId || raw?.work_order_id || parsedNotes.workOrderId || ""),
    projectId: String(raw?.projectId || raw?.project_id || sj?.projectId || raw?.workOrder?.projectId || ""),
    vesselId: raw?.vesselId || raw?.vessel_id,
    vesselName: raw?.vesselName || raw?.vessel_name || raw?.vessel?.name,
    workOrderNumber,
    workOrderTitle: raw?.workOrderTitle || raw?.work_order_title || raw?.workOrder?.title,
    technicianId,
    technicianName,
    date,
    startTime,
    endTime,
    hours,
    slotType,
    role: raw?.assignmentRole || raw?.assignment_role || raw?.role || sj?.jobType || "mechanical",
    location: parseLocationValue(sj?.location || raw?.location),
    taskDescription: String(
      sj?.description ||
        raw?.taskDescription ||
        raw?.task_description ||
        raw?.taskInstruction ||
        raw?.task_instruction ||
        parsedNotes.taskDescription ||
        "",
    ),
    status: (sj?.status || raw?.status || "scheduled") as DispatchStatus,
    priority: (sj?.priority || raw?.priority) as TechnicianDispatch["priority"],
    scheduledJobNumber,
    scheduledJobId: directSjId ? String(directSjId) : undefined,
    requiredSkills: Array.isArray(sj?.requiredSkills) ? sj.requiredSkills : undefined,
    requiredEquipment: Array.isArray(sj?.requiredEquipment) ? sj.requiredEquipment : undefined,
    completionNotes: sj?.completionNotes ? String(sj.completionNotes) : undefined,
    clientId: sj?.clientId ? String(sj.clientId) : undefined,
    clientName: sj?.clientName ? String(sj.clientName) : undefined,
    createdAt: String(raw?.createdAt || raw?.created_at || new Date().toISOString()),
  };
}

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

export const DISPATCH_STATUSES = ["scheduled", "in_progress", "on_hold", "completed", "cancelled"] as const;
export type DispatchStatus = (typeof DISPATCH_STATUSES)[number];

export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, { th: string; en: string; color: string }> = {
  scheduled: { th: "ตามกำหนดการ", en: "Scheduled", color: "bg-blue-500/10 text-blue-700 border-blue-300/40" },
  in_progress: { th: "กำลังปฏิบัติงาน", en: "In Progress", color: "bg-amber-500/10 text-amber-800 border-amber-300/40" },
  on_hold: { th: "พักงานชั่วคราว", en: "On Hold", color: "bg-slate-500/10 text-slate-700 border-slate-300/40" },
  completed: { th: "เสร็จสิ้น", en: "Completed", color: "bg-emerald-500/10 text-emerald-700 border-emerald-300/40" },
  cancelled: { th: "ยกเลิก", en: "Cancelled", color: "bg-rose-500/10 text-rose-700 border-rose-300/40" },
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
  jobCode: string;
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
  priority?: "low" | "medium" | "high" | "urgent";
  scheduledJobNumber?: string;
  scheduledJobId?: string;
  requiredSkills?: string[];
  requiredEquipment?: string[];
  completionNotes?: string;
  clientId?: string;
  clientName?: string;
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
  priority?: "low" | "medium" | "high" | "urgent";
  scheduledJobNumber?: string;
  scheduledJobId?: string;
  requiredSkills?: string[];
  requiredEquipment?: string[];
  completionNotes?: string;
  clientId?: string;
  clientName?: string;
};

export function generateJobCode(
  date: string,
  workOrderNumber?: string,
  techName?: string,
  seq = 1,
): string {
  const cleanDate = toLocalDateKey(date || new Date().toISOString()).replace(/-/g, "").slice(2);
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

export function generateUniqueJobCode({
  date,
  workOrderNumber,
  techName,
  existingCodes,
}: {
  date: string;
  workOrderNumber?: string;
  techName?: string;
  existingCodes: Iterable<string>;
}): string {
  const used = new Set<string>();
  for (const c of existingCodes) {
    if (c) used.add(c.toUpperCase());
  }
  let seq = 1;
  while (seq < 1000) {
    const candidate = generateJobCode(date, workOrderNumber, techName, seq);
    if (!used.has(candidate.toUpperCase())) {
      return candidate;
    }
    seq++;
  }
  return `${generateJobCode(date, workOrderNumber, techName, seq)}-${Date.now().toString(36).slice(-3).toUpperCase()}`;
}

function timeToMinutes(t: string): number {
  const [h, m] = (t || "").split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

function minutesToTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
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
  const startMin1 = timeToMinutes(startTime);
  const endMin1 = timeToMinutes(endTime);
  if (Number.isNaN(startMin1) || Number.isNaN(endMin1) || startMin1 >= endMin1) return null;

  return (
    dispatches.find((d) => {
      if (d.id === excludeDispatchId) return false;
      if (d.technicianId !== technicianId) return false;
      if (d.date !== date) return false;
      if (d.status === "cancelled") return false;

      const startMin2 = timeToMinutes(d.startTime);
      const endMin2 = timeToMinutes(d.endTime);
      if (Number.isNaN(startMin2) || Number.isNaN(endMin2)) return false;

      return startMin1 < endMin2 && startMin2 < endMin1;
    }) ?? null
  );
}

export function getTechnicianDayDispatches({
  technicianId,
  date,
  excludeDispatchId,
  dispatches,
}: {
  technicianId: string;
  date: string;
  excludeDispatchId?: string;
  dispatches: TechnicianDispatch[];
}): TechnicianDispatch[] {
  if (!technicianId || !date) return [];
  return dispatches
    .filter(
      (d) =>
        d.id !== excludeDispatchId &&
        d.technicianId === technicianId &&
        d.date === date &&
        d.status !== "cancelled",
    )
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}

export function getAvailableTimeRanges({
  technicianId,
  date,
  excludeDispatchId,
  dispatches,
  dayStart = WORKING_HOURS.START,
  dayEnd = WORKING_HOURS.END,
}: {
  technicianId: string;
  date: string;
  excludeDispatchId?: string;
  dispatches: TechnicianDispatch[];
  dayStart?: string;
  dayEnd?: string;
}): { startTime: string; endTime: string }[] {
  const windowStart = timeToMinutes(dayStart);
  const windowEnd = timeToMinutes(dayEnd);
  if (Number.isNaN(windowStart) || Number.isNaN(windowEnd) || windowStart >= windowEnd) return [];

  const booked = getTechnicianDayDispatches({ technicianId, date, excludeDispatchId, dispatches })
    .map((d) => ({
      start: Math.max(windowStart, timeToMinutes(d.startTime)),
      end: Math.min(windowEnd, timeToMinutes(d.endTime)),
    }))
    .filter((b) => b.start < b.end)
    .sort((a, b) => a.start - b.start);

  const free: { startTime: string; endTime: string }[] = [];
  let cursor = windowStart;

  for (const b of booked) {
    if (b.start - cursor >= 30) {
      free.push({ startTime: minutesToTime(cursor), endTime: minutesToTime(b.start) });
    }
    cursor = Math.max(cursor, b.end);
  }

  if (windowEnd - cursor >= 30) {
    free.push({ startTime: minutesToTime(cursor), endTime: minutesToTime(windowEnd) });
  }

  return free;
}

// Retained as clean DB-backed no-ops for callers in project-work-orders.ts
export function deleteDispatchesByWorkOrderId(_workOrderId: string): TechnicianDispatch[] {
  return [];
}

export function reconcileDispatchesWithWorkOrders(
  _projectId: string,
  _activeWorkOrders: { id: string }[],
): TechnicianDispatch[] {
  return [];
}

function computeHours(startTime: string, endTime: string, slotType?: string): number {
  if (slotType === "full_day" || (startTime === "08:00" && endTime === "17:00")) {
    return 8;
  }
  if (slotType === "morning" || (startTime === "08:00" && endTime === "12:00")) {
    return 4;
  }
  if (slotType === "afternoon" || (startTime === "13:00" && endTime === "17:00")) {
    return 4;
  }
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  if (!Number.isFinite(sh) || !Number.isFinite(sm) || !Number.isFinite(eh) || !Number.isFinite(em)) {
    return 0;
  }
  let diffMinutes = eh * 60 + em - (sh * 60 + sm);
  if (diffMinutes < 0) diffMinutes += 24 * 60;
  if (sh <= 12 && eh >= 13 && diffMinutes >= 300) {
    diffMinutes -= 60;
  }
  return Math.max(0.5, Math.round((diffMinutes / 60) * 10) / 10);
}

function dedupeBareWorkOrderAssignments(list: TechnicianDispatch[]): TechnicianDispatch[] {
  const realKeys = new Set<string>();
  for (const d of list) {
    if (d.scheduledJobId && d.technicianId && d.workOrderId) {
      realKeys.add(`${d.technicianId}::${d.workOrderId}`);
    }
  }
  if (realKeys.size === 0) return list;
  return list.filter((d) => {
    const isBareGhost = !d.scheduledJobId && !d.scheduledJobNumber && !d.taskDescription;
    if (isBareGhost && d.technicianId && d.workOrderId && realKeys.has(`${d.technicianId}::${d.workOrderId}`)) {
      return false;
    }
    return true;
  });
}

export function useAllDispatches(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["technician-dispatches"],
    queryFn: async () => {
      const [res, sjResult] = await Promise.all([
        apiClient.get<unknown>("/work-assignments"),
        fetchScheduledJobsMap(),
      ]);
      const activeRows = filterAndPruneOrphanedAssignments(extractDispatchArray(res), sjResult);
      const list = dedupeBareWorkOrderAssignments(activeRows.map((r) => normalizeDispatch(r, sjResult.map)));
      return enrichWithTeamNames(list, queryClient);
    },
    enabled: options?.enabled ?? true,
  });
}

export function useWorkOrderDispatches(workOrderId: string | undefined) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["technician-dispatches", "work-order", workOrderId],
    queryFn: async () => {
      if (!workOrderId) return [];
      const [res, sjResult] = await Promise.all([
        apiClient.get<unknown>("/work-assignments"),
        fetchScheduledJobsMap(),
      ]);
      const activeRows = filterAndPruneOrphanedAssignments(extractDispatchArray(res), sjResult);
      const list = dedupeBareWorkOrderAssignments(
        activeRows.map((r) => normalizeDispatch(r, sjResult.map)).filter((d) => d.workOrderId === workOrderId),
      );
      return enrichWithTeamNames(list, queryClient);
    },
    enabled: !!workOrderId,
  });
}

export function useTechnicianDispatches(technicianId: string | undefined) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["technician-dispatches", "technician", technicianId],
    queryFn: async () => {
      if (!technicianId) return [];
      const [res, sjResult] = await Promise.all([
        apiClient.get<unknown>(`/work-assignments?teamMemberId=${technicianId}`),
        fetchScheduledJobsMap(),
      ]);
      const activeRows = filterAndPruneOrphanedAssignments(extractDispatchArray(res), sjResult);
      const list = dedupeBareWorkOrderAssignments(
        activeRows.map((r) => normalizeDispatch(r, sjResult.map)).filter((d) => d.technicianId === technicianId),
      );
      return enrichWithTeamNames(list, queryClient);
    },
    enabled: !!technicianId,
  });
}

function toBangkokIso(date: string, hhmm: string): string {
  const d = toLocalDateKey(date || new Date().toISOString());
  if (hhmm === "24:00") return `${d}T23:59:59+07:00`;
  const cleanTime = /^\d{2}:\d{2}$/.test(hhmm) ? hhmm : "08:00";
  return `${d}T${cleanTime}:00+07:00`;
}

function resolveLocationLabel(loc?: string): string | undefined {
  if (!loc) return undefined;
  const found = DISPATCH_LOCATIONS.find((l) => l.value === loc);
  return found ? `${found.en} (${found.th})` : loc;
}

type ScheduledJobSyncInput = {
  workOrderNumber?: string;
  workOrderTitle?: string;
  technicianId?: string;
  technicianName?: string;
  taskDescription?: string;
  role?: string;
  status?: DispatchStatus;
  priority?: "low" | "medium" | "high" | "urgent";
  scheduledJobNumber?: string;
  scheduledJobId?: string;
  requiredSkills?: string[];
  requiredEquipment?: string[];
  completionNotes?: string;
  clientId?: string;
  clientName?: string;
  date: string;
  startTime: string;
  endTime: string;
  location?: string;
  projectId?: string;
};

function buildScheduledJobPayload(
  input: ScheduledJobSyncInput,
  includeCreateFields: boolean,
  createdBy?: string,
): Record<string, unknown> {
  const woNum = input.workOrderNumber || "WO";
  const initials = (input.technicianName || "TC")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 3) || "TC";
  const uniqueSuffix = Date.now().toString(36).slice(-4).toUpperCase();

  const payload: Record<string, unknown> = {
    title: `[${woNum}] ${input.workOrderTitle || "Work Order"} — ${input.technicianName || "Technician"}`,
    description: input.taskDescription || undefined,
    jobType: input.role || "mechanical",
    priority: input.priority || "medium",
    status: input.status || "scheduled",
    scheduledDate: toLocalDateKey(input.date || new Date().toISOString()),
    scheduledStartTime: toBangkokIso(input.date, input.startTime),
    scheduledEndTime: toBangkokIso(input.date, input.endTime),
    location: resolveLocationLabel(input.location),
    ...(isUuidLike(input.projectId) ? { projectId: input.projectId.trim() } : {}),
    ...(isUuidLike(input.clientId) ? { clientId: input.clientId.trim() } : {}),
    ...(input.clientName ? { clientName: input.clientName } : {}),
    ...(input.requiredSkills !== undefined && (includeCreateFields ? input.requiredSkills.length > 0 : true)
      ? { requiredSkills: input.requiredSkills }
      : {}),
    ...(input.requiredEquipment !== undefined && (includeCreateFields ? input.requiredEquipment.length > 0 : true)
      ? { requiredEquipment: input.requiredEquipment }
      : {}),
    ...(includeCreateFields
      ? input.completionNotes
        ? { completionNotes: input.completionNotes }
        : {}
      : { completionNotes: input.completionNotes ?? "" }),
  };

  if (input.scheduledJobNumber?.trim()) {
    payload.jobNumber = input.scheduledJobNumber.trim();
  }

  if (includeCreateFields) {
    if (!payload.jobNumber) {
      payload.jobNumber = `${woNum}-${initials}-${uniqueSuffix}`;
    }
    const resolvedCreatedBy = isUuidLike(createdBy)
      ? createdBy.trim()
      : isUuidLike(input.technicianId)
        ? input.technicianId.trim()
        : undefined;
    if (!resolvedCreatedBy) {
      throw new Error("ไม่พบรหัสผู้ใช้งาน (createdBy) กรุณาเข้าสู่ระบบใหม่");
    }
    payload.createdBy = resolvedCreatedBy;
  }

  return payload;
}

async function syncScheduledJobRecord(
  existingSjId: string | undefined,
  input: ScheduledJobSyncInput,
  createdBy?: string,
): Promise<RawScheduledJob | undefined> {
  try {
    if (existingSjId) {
      try {
        return await apiClient.patch<RawScheduledJob>(
          `/work-orders/scheduling/${existingSjId}`,
          buildScheduledJobPayload(input, false),
        );
      } catch (patchErr) {
        if (!(patchErr instanceof ApiError && patchErr.statusCode === 404)) {
          throw patchErr;
        }
      }
    }
    return await apiClient.post<RawScheduledJob>(
      "/work-orders/scheduling",
      buildScheduledJobPayload(input, true, createdBy),
    );
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 403) {
      throw new ApiError(
        403,
        "ไม่มีสิทธิ์สร้างตารางจ่ายงาน (ต้องมีสิทธิ์ work_orders.create)",
        err.error,
      );
    }
    if (err instanceof ApiError && (err.statusCode === 404 || err.statusCode === 405)) {
      console.warn("Skipped /work-orders/scheduling sync:", err.message);
      return undefined;
    }
    throw err;
  }
}

export function useCreateDispatch() {
  const queryClient = useQueryClient();
  const { currentUserId } = useCurrentUser();
  return useMutation({
    mutationFn: async (input: CreateDispatchInput) => {
      if (timeToMinutes(input.startTime) >= timeToMinutes(input.endTime)) {
        throw new Error(`เวลาเริ่มงาน (${input.startTime}) ต้องมาก่อนเวลาเสร็จงาน (${input.endTime})`);
      }

      const createdBy = currentUserId ?? undefined;
      const sjRecord = await syncScheduledJobRecord(undefined, input, createdBy);
      const sjId = sjRecord?.id ? String(sjRecord.id) : undefined;

      // Always link via scheduledJobId from shift #1 onward so Mobile App & Scheduled Jobs
      // consistently see every assignment, while storing [WO:<uuid>] in notes.
      const buildAssignmentPayload = (useScheduledJobTarget: boolean): Record<string, unknown> => {
        if (useScheduledJobTarget && sjId) {
          const sjNotes = formatAssignmentNotes(input.taskDescription, undefined, input.workOrderId);
          return {
            teamMemberId: input.technicianId,
            scheduledJobId: sjId,
            assignmentRole: input.role ?? "mechanical",
            isPrimary: input.role === "lead",
            ...(sjNotes ? { notes: sjNotes } : {}),
            ...(isUuidLike(createdBy) ? { assignedBy: createdBy.trim() } : {}),
          };
        }

        const woNotes = formatAssignmentNotes(input.taskDescription, sjId);
        return {
          teamMemberId: input.technicianId,
          ...(isUuidLike(input.workOrderId)
            ? { workOrderId: input.workOrderId }
            : isUuidLike(input.projectId)
              ? { projectId: input.projectId }
              : {}),
          assignmentRole: input.role ?? "mechanical",
          isPrimary: input.role === "lead",
          ...(woNotes ? { notes: woNotes } : {}),
          ...(isUuidLike(createdBy) ? { assignedBy: createdBy.trim() } : {}),
        };
      };

      let assignmentRow: unknown;
      try {
        assignmentRow = await apiClient.post<unknown>(
          "/work-assignments",
          buildAssignmentPayload(Boolean(sjId)),
        );
      } catch (err) {
        if (sjId) {
          await apiClient.delete(`/work-orders/scheduling/${sjId}`).catch(() => undefined);
        }
        throw err;
      }

      const sjMap = new Map<string, RawScheduledJob>();
      if (sjId && sjRecord) sjMap.set(sjId, sjRecord);
      return normalizeDispatch(assignmentRow, sjMap);
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "work-order", vars.workOrderId] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "technician", vars.technicianId] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-jobs"] });
    },
  });
}

export function useUpdateDispatch() {
  const queryClient = useQueryClient();
  const { currentUserId, hasPermission } = useCurrentUser();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<TechnicianDispatch> & { id: string }) => {
      const [listRes, sjResult] = await Promise.all([
        apiClient.get<unknown>("/work-assignments"),
        fetchScheduledJobsMap(),
      ]);
      const sjMap = sjResult.map;
      const found = extractDispatchArray(listRes).find((r) => String(r?.id) === id);
      if (!found) {
        throw new Error("Dispatch not found");
      }

      const existingSjId = extractScheduledJobId(found);
      const isScheduledJobTarget = Boolean(found?.scheduledJobId || found?.scheduled_job_id);
      const current = normalizeDispatch(found, sjMap);
      const merged: TechnicianDispatch = {
        ...current,
        ...patch,
        clientId: patch.clientId !== undefined ? patch.clientId : current.clientId,
        clientName: patch.clientName !== undefined ? patch.clientName : current.clientName,
      };

      if (merged.status !== "cancelled" && timeToMinutes(merged.startTime) >= timeToMinutes(merged.endTime)) {
        throw new Error(`เวลาเริ่มงาน (${merged.startTime}) ต้องมาก่อนเวลาเสร็จงาน (${merged.endTime})`);
      }

      const isReassigningTechnician = Boolean(patch.technicianId && patch.technicianId !== current.technicianId);
      if (
        isReassigningTechnician &&
        (!hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_CREATE) ||
          !hasPermission(PERMISSIONS.WORK_ASSIGNMENTS_DELETE))
      ) {
        throw new Error("ไม่มีสิทธิ์ย้ายช่าง (ต้องมีสิทธิ์สร้างและลบการมอบหมายงาน)");
      }

      const sjRecord = await syncScheduledJobRecord(
        existingSjId,
        {
          workOrderNumber: merged.workOrderNumber,
          workOrderTitle: merged.workOrderTitle,
          technicianId: merged.technicianId,
          technicianName: merged.technicianName,
          taskDescription: merged.taskDescription,
          role: merged.role,
          status: merged.status,
          priority: merged.priority,
          scheduledJobNumber: merged.scheduledJobNumber,
          requiredSkills: merged.requiredSkills,
          requiredEquipment: merged.requiredEquipment,
          completionNotes: merged.completionNotes,
          clientId: merged.clientId,
          clientName: merged.clientName,
          date: merged.date,
          startTime: merged.startTime,
          endTime: merged.endTime,
          location: merged.location,
          projectId: merged.projectId,
        },
        currentUserId ?? undefined,
      );

      const nextSjId = sjRecord?.id ? String(sjRecord.id) : existingSjId;
      if (nextSjId && sjRecord) {
        sjMap.set(nextSjId, sjRecord);
      }
      const nextNotes = isScheduledJobTarget
        ? formatAssignmentNotes(merged.taskDescription, undefined, current.workOrderId)
        : formatAssignmentNotes(merged.taskDescription, nextSjId);

      let updatedRaw: unknown;
      if (isReassigningTechnician) {
        const sjTargetNotes = formatAssignmentNotes(merged.taskDescription, undefined, current.workOrderId);
        const buildRecreatedPayload = (useSjTarget: boolean): Record<string, unknown> => ({
          teamMemberId: patch.technicianId,
          ...(useSjTarget && nextSjId
            ? { scheduledJobId: nextSjId }
            : isUuidLike(current.workOrderId)
              ? { workOrderId: current.workOrderId }
              : isUuidLike(current.projectId)
                ? { projectId: current.projectId }
                : {}),
          assignmentRole: merged.role,
          isPrimary: merged.role === "lead",
          ...((useSjTarget ? sjTargetNotes : nextNotes) ? { notes: useSjTarget ? sjTargetNotes : nextNotes } : {}),
          ...(isUuidLike(currentUserId) ? { assignedBy: currentUserId.trim() } : {}),
        });
        try {
          updatedRaw = await apiClient.post<unknown>(
            "/work-assignments",
            buildRecreatedPayload(isScheduledJobTarget),
          );
        } catch (postErr) {
          const msg = postErr instanceof Error ? postErr.message : "";
          if (
            !isScheduledJobTarget &&
            nextSjId &&
            (msg.includes("uq_work_assignments_user_work_order") || msg.toLowerCase().includes("duplicate key"))
          ) {
            updatedRaw = await apiClient.post<unknown>("/work-assignments", buildRecreatedPayload(true));
          } else if (msg.includes("uq_work_assignments_user_work_order") || msg.toLowerCase().includes("duplicate key")) {
            throw new Error("ช่างคนนี้ได้รับมอบหมายในใบสั่งงานนี้อยู่แล้ว");
          } else {
            throw postErr;
          }
        }
        try {
          await apiClient.delete<void>(`/work-assignments/${id}`);
        } catch (delErr) {
          const createdId =
            updatedRaw && typeof updatedRaw === "object" && "id" in updatedRaw
              ? String((updatedRaw as { id?: unknown }).id ?? "")
              : "";
          if (createdId) {
            await apiClient.delete<void>(`/work-assignments/${createdId}`).catch(() => undefined);
          }
          throw delErr;
        }
      } else {
        updatedRaw = await apiClient.patch<unknown>(`/work-assignments/${id}`, {
          assignmentRole: merged.role,
          isPrimary: merged.role === "lead",
          ...(nextNotes !== undefined ? { notes: nextNotes } : {}),
        });
      }

      return normalizeDispatch(updatedRaw, sjMap);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "work-order", updated.workOrderId] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "technician", updated.technicianId] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-jobs"] });
    },
  });
}

export function useDeleteDispatch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      let scheduledJobId: string | undefined;
      try {
        const [res, sjResult] = await Promise.all([apiClient.get<unknown>("/work-assignments"), fetchScheduledJobsMap()]);
        const found = extractDispatchArray(res).find((r) => String(r?.id) === id);
        if (found) {
          scheduledJobId = extractScheduledJobId(found);
          if (scheduledJobId && !sjResult.map.has(scheduledJobId)) scheduledJobId = undefined;
        }
      } catch {
        // Proceed with deleting assignment even if lookup fails
      }

      await apiClient.delete<void>(`/work-assignments/${id}`);
      if (scheduledJobId) {
        try {
          await apiClient.delete<void>(`/work-orders/scheduling/${scheduledJobId}`);
        } catch {
          // Ignore if already deleted externally or user lacks delete permission
        }
      }
      return id;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-jobs"] });
      queryClient.invalidateQueries({ queryKey: ["technician-reports"] });
    },
  });
}

export function useClearTechnicianDispatches() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (technicianId: string) => {
      const [res, sjResult] = await Promise.all([
        apiClient.get<unknown>(`/work-assignments?teamMemberId=${technicianId}`),
        fetchScheduledJobsMap(),
      ]);
      const targets = extractDispatchArray(res).filter(
        (r) => String(r?.teamMemberId || r?.team_member_id || r?.userId || "") === technicianId,
      );
      await Promise.all(
        targets.map(async (row) => {
          const sjId = extractScheduledJobId(row);
          await apiClient.delete<void>(`/work-assignments/${row.id}`);
          if (sjId && sjResult.map.has(sjId)) {
            try {
              await apiClient.delete<void>(`/work-orders/scheduling/${sjId}`);
            } catch {
              // Ignore if already deleted externally
            }
          }
        }),
      );
      return { technicianId, removedCount: targets.length };
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches", "technician", vars] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-jobs"] });
      queryClient.invalidateQueries({ queryKey: ["technician-reports"] });
    },
  });
}

export function useSyncDispatches() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.get<unknown>("/work-assignments");
      const serverRows = extractDispatchArray(res);
      return { removedCount: 0, remainingCount: serverRows.length };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["technician-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["team-members"] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-jobs"] });
    },
  });
}
