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

export function findMarinaGasRate(portName?: string | null): CirrusMarinaGasRate | undefined {
  const q = portName?.trim().toLowerCase();
  if (!q) return undefined;

  for (const m of CIRRUS_MARINA_GAS_RATES) {
    if (m.name.toLowerCase() === q) return m;
    if (m.aliases?.some((a) => a.toLowerCase() === q)) return m;
  }

  for (const m of CIRRUS_MARINA_GAS_RATES) {
    const nameLower = m.name.toLowerCase();
    if (q.includes(nameLower) || nameLower.includes(q)) return m;
    if (m.aliases?.some((a) => q.includes(a.toLowerCase()))) return m;
  }

  return undefined;
}

export function computeCirrusGas(marinaName: string, workDays: number): number {
  const rate = findMarinaGasRate(marinaName);
  const days = Math.max(1, Math.ceil(workDays));
  return (rate?.gasPerDay ?? 0) * days;
}

export function computeCirrusConsumables(crewCount: number, workDays: number): number {
  return 300 * Math.max(0, crewCount) * Math.max(0, workDays);
}

export function computeCirrusTravelling(
  marinaName: string | null | undefined,
  crewCount: number,
  hourlyRate: number,
  workDays: number,
): number {
  const rate = findMarinaGasRate(marinaName);
  if (rate?.freeTravel) return 0;
  return Math.max(0, crewCount) * Math.max(0, hourlyRate) * Math.max(0, Math.ceil(workDays));
}
