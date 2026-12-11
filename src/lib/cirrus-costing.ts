// Official Cirrus Marine costing rates and marina travel/gas tables
// sourced from QT-Maker-1.0-.Mee.xlsx (Fixed Settings & A0. Data Input).

export interface CirrusLaborRatePreset {
  rate: number;
  labelTh: string;
  labelEn: string;
}

export const CIRRUS_LABOR_RATE_PRESETS: readonly CirrusLaborRatePreset[] = [
  { rate: 400, labelTh: "ช่าง ฿400", labelEn: "Staff ฿400" },
  { rate: 500, labelTh: "ช่าง ฿500", labelEn: "Staff ฿500" },
  { rate: 600, labelTh: "Normal ฿600", labelEn: "Normal ฿600" },
  { rate: 800, labelTh: "หัวหน้าทีม ฿800", labelEn: "Leader ฿800" },
];

export interface CirrusMarinaGasRate {
  name: string;
  gasPerDay: number;
  freeTravel?: boolean;
  aliases?: readonly string[];
}

export const CIRRUS_MARINA_GAS_RATES: readonly CirrusMarinaGasRate[] = [
  { name: "Boat Lagoon", gasPerDay: 0, freeTravel: true },
  { name: "Royal Phuket Marina", gasPerDay: 0, freeTravel: true },
  { name: "Ratsada", gasPerDay: 300 },
  { name: "Ao Yon", gasPerDay: 400 },
  { name: "Nai Harn", gasPerDay: 400 },
  { name: "Patong", gasPerDay: 400 },
  { name: "Ao Po Grand Marina", gasPerDay: 500, aliases: ["Ao Po"] },
  { name: "Chalong", gasPerDay: 500 },
  { name: "Laem Sai Pier", gasPerDay: 500 },
  { name: "Rattanachai", gasPerDay: 500 },
  { name: "Premier Shipyard", gasPerDay: 600, aliases: ["Premiere"] },
  { name: "Yacht Haven", gasPerDay: 600 },
  { name: "Ocean Marina Pattaya", gasPerDay: 7000 },
];

const GENERIC_PORT_WORDS = new Set(["marina", "phuket", "boat", "pier", "shipyard", "harbor", "port", "yacht", "club"]);

export function findMarinaGasRate(portName?: string | null): CirrusMarinaGasRate | undefined {
  const q = portName?.trim().toLowerCase();
  if (!q) return undefined;

  for (const m of CIRRUS_MARINA_GAS_RATES) {
    if (m.name.toLowerCase() === q) return m;
    if (m.aliases?.some((a) => a.toLowerCase() === q)) return m;
  }

  for (const m of CIRRUS_MARINA_GAS_RATES) {
    const nameLower = m.name.toLowerCase();
    if (q.includes(nameLower)) return m;
    if (q.length >= 6 && !GENERIC_PORT_WORDS.has(q) && nameLower.includes(q)) return m;
    if (m.aliases?.some((a) => q.includes(a.toLowerCase()))) return m;
  }

  return undefined;
}

function safeNonNeg(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function computeCirrusGas(marinaName: string, workDays: number): number {
  const validDays = safeNonNeg(workDays);
  if (validDays <= 0) return 0;
  const rate = findMarinaGasRate(marinaName);
  const days = Math.ceil(validDays);
  return (rate?.gasPerDay ?? 0) * days;
}

export function computeCirrusConsumables(crewCount: number, workDays: number): number {
  return 300 * safeNonNeg(crewCount) * safeNonNeg(workDays);
}

export function computeCirrusTravelling(
  marinaName: string | null | undefined,
  crewCount: number,
  hourlyRate: number,
  workDays: number,
): number {
  const rate = findMarinaGasRate(marinaName);
  if (rate?.freeTravel) return 0;
  return safeNonNeg(crewCount) * safeNonNeg(hourlyRate) * Math.ceil(safeNonNeg(workDays));
}

export interface AutoWorkOrderCostInput {
  workOrder: {
    id: string;
    status?: string | null;
    scheduleStart?: string | null;
    scheduleEnd?: string | null;
    actualHours?: number | string | null;
  };
  portName?: string | null;
  dispatches: ReadonlyArray<{
    workOrderId?: string | null;
    scheduledJobId?: string | null;
    status?: string | null;
    date?: string | null;
    hours?: number | string | null;
  }>;
  workSessions: ReadonlyArray<{
    workOrderId?: string | null;
    scheduledJobId?: string | null;
    checkInAt?: string | null;
    checkOutAt?: string | null;
  }>;
  jobPartsCost?: number;
  requisitionPartsCost?: number;
}

export interface AutoWorkOrderCostResult {
  gasCost: number;
  partsCost: number;
  totalCost: number;
  techHours: number;
  dispatchedHours: number;
  workedHours: number;
  rawTechHours: number;
  rawDispatchedHours: number;
  rawWorkedHours: number;
  workDays: number;
}

const BANGKOK_YMD_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Bangkok",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toBangkokDateYmd(isoOrDate?: string | null): string | null {
  if (!isoOrDate) return null;
  const trimmed = isoOrDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed.length >= 10 ? trimmed.slice(0, 10) : null;
  }
  return BANGKOK_YMD_FORMATTER.format(parsed);
}

/**
 * Computes direct company cost for a single Work Order without customer markup:
 * Gas/Fuel (port rate × unique active work days) + Net Parts Cost (at unit_cost),
 * plus total tracked technician hours for reference.
 */
export function computeAutoWorkOrderDirectCost(
  input: AutoWorkOrderCostInput,
): AutoWorkOrderCostResult {
  const { workOrder, portName, dispatches, workSessions, jobPartsCost = 0, requisitionPartsCost = 0 } = input;
  const woId = workOrder.id;

  const activeDispatches = dispatches.filter(
    (d) => d.workOrderId === woId && d.status !== "cancelled",
  );
  const scheduledJobIds = new Set(
    activeDispatches
      .map((d) => d.scheduledJobId?.trim().toLowerCase())
      .filter((id): id is string => Boolean(id)),
  );
  const matchingSessions = workSessions.filter(
    (ws) =>
      ws.workOrderId === woId ||
      (Boolean(ws.scheduledJobId) && scheduledJobIds.has(ws.scheduledJobId!.trim().toLowerCase())),
  );

  const uniqueDates = new Set<string>();
  for (const d of activeDispatches) {
    const ymd = toBangkokDateYmd(d.date);
    if (ymd) uniqueDates.add(ymd);
  }
  for (const ws of matchingSessions) {
    const ymd = toBangkokDateYmd(ws.checkInAt);
    if (ymd) uniqueDates.add(ymd);
  }

  let workDays = uniqueDates.size;
  if (
    workDays === 0 &&
    workOrder.status !== "open" &&
    workOrder.status !== "cancelled" &&
    workOrder.scheduleStart &&
    workOrder.scheduleEnd
  ) {
    const startYmd = toBangkokDateYmd(workOrder.scheduleStart);
    const endYmd = toBangkokDateYmd(workOrder.scheduleEnd);
    if (startYmd && endYmd) {
      const startMs = new Date(`${startYmd}T00:00:00Z`).getTime();
      const endMs = new Date(`${endYmd}T00:00:00Z`).getTime();
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs) {
        workDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);
      }
    }
  }

  const gasCost = workDays > 0 ? computeCirrusGas(portName ?? "", workDays) : 0;
  const partsCost = Math.round((safeNonNeg(jobPartsCost) + safeNonNeg(requisitionPartsCost)) * 100) / 100;

  let sessionHours = 0;
  for (const ws of matchingSessions) {
    if (!ws.checkInAt || !ws.checkOutAt) continue;
    const startMs = new Date(ws.checkInAt).getTime();
    const endMs = new Date(ws.checkOutAt).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      sessionHours += (endMs - startMs) / 3_600_000;
    }
  }
  const dispatchHours = activeDispatches.reduce((sum, d) => sum + safeNonNeg(d.hours), 0);
  const rawHours =
    sessionHours > 0
      ? sessionHours
      : dispatchHours > 0
        ? dispatchHours
        : safeNonNeg(workOrder.actualHours);
  const techHours = Math.round(rawHours * 10) / 10;
  const dispatchedHours = Math.round(dispatchHours * 10) / 10;
  const workedHours =
    sessionHours === 0
      ? 0
      : sessionHours < 1
        ? Math.round(sessionHours * 100) / 100
        : Math.round(sessionHours * 10) / 10;

  return {
    gasCost,
    partsCost,
    totalCost: Math.round((gasCost + partsCost) * 100) / 100,
    techHours,
    dispatchedHours,
    workedHours,
    rawTechHours: rawHours,
    rawDispatchedHours: dispatchHours,
    rawWorkedHours: sessionHours,
    workDays,
  };
}
