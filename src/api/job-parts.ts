// Maps to operations.job_parts in ems-backend / database schema
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client.ts";

export const JOB_PART_STATUSES = [
  "planned",
  "requested",
  "issued",
  "used",
  "returned",
  "cancelled",
] as const;
export type JobPartStatus = (typeof JOB_PART_STATUSES)[number];

export const JOB_PART_UNITS = [
  { value: "ชิ้น", th: "ชิ้น", en: "Pcs" },
  { value: "ชุด", th: "ชุด", en: "Set" },
  { value: "ลิตร", th: "ลิตร", en: "Liters" },
  { value: "เมตร", th: "เมตร", en: "Meters" },
  { value: "กิโลกรัม", th: "กิโลกรัม", en: "Kg" },
  { value: "ถัง", th: "ถัง / แกลลอน", en: "Drum / Gal" },
  { value: "ม้วน", th: "ม้วน", en: "Roll" },
  { value: "กล่อง", th: "กล่อง", en: "Box" },
] as const;

export const JOB_PART_SOURCES = [
  { value: "คลังสินค้าหลัก", th: "คลังสินค้าหลักอู่เรือ", en: "Main Yard Warehouse" },
  { value: "จัดซื้อด่วน", th: "สั่งซื้อด่วนจากผู้จำหน่าย", en: "Direct Supplier PO" },
  { value: "ลูกค้าจัดหา", th: "ลูกค้านำมาเอง", en: "Customer Supplied" },
  { value: "อะไหล่สำรองฉุกเฉิน", th: "อะไหล่สำรองฉุกเฉิน", en: "Consignment Stock" },
] as const;

export const COMMON_JOB_PART_PRESETS = [
  {
    partNameTh: "ชุดซีลเพลาใบจักร (Propeller Shaft Seal Kit)",
    partNameEn: "Propeller Shaft Seal Kit",
    partNo: "SEAL-SKF-450",
    unit: "ชุด",
    unitCost: 18500,
    source: "คลังสินค้าหลัก",
  },
  {
    partNameTh: "ไส้กรองน้ำมันเครื่องเรือ (Marine Oil Filter)",
    partNameEn: "Marine Oil Filter",
    partNo: "FLT-CAT-1R0716",
    unit: "ชิ้น",
    unitCost: 2400,
    source: "คลังสินค้าหลัก",
  },
  {
    partNameTh: "น้ำมันเครื่องเรือ 15W-40 (Marine Engine Oil)",
    partNameEn: "Marine Engine Oil 15W-40",
    partNo: "OIL-MOB-15W40",
    unit: "ลิตร",
    unitCost: 280,
    source: "คลังสินค้าหลัก",
  },
  {
    partNameTh: "ปะเก็นฝาสูบเครื่องกำเนิดไฟฟ้า (Cylinder Head Gasket)",
    partNameEn: "Cylinder Head Gasket",
    partNo: "GSK-YAN-6EY18",
    unit: "ชิ้น",
    unitCost: 6500,
    source: "คลังสินค้าหลัก",
  },
  {
    partNameTh: "สายไฮดรอลิกแรงดันสูง 2 ชั้น (Hydraulic Hose 2-Wire)",
    partNameEn: "High Pressure Hydraulic Hose",
    partNo: "HSE-PKR-2W-12",
    unit: "เมตร",
    unitCost: 1250,
    source: "จัดซื้อด่วน",
  },
] as const;

export const JOB_PART_STATUS_LABELS: Record<JobPartStatus, { th: string; color: string }> = {
  planned: { th: "วางแผน", color: "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-300" },
  requested: { th: "ขอเบิกแล้ว", color: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-300" },
  issued: { th: "จ่ายของแล้ว", color: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-300" },
  used: { th: "ใช้งานแล้ว", color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-300" },
  returned: { th: "ส่งคืนคลัง", color: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-300" },
  cancelled: { th: "ยกเลิก", color: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-300" },
};

export type JobPart = {
  id: string;
  projectId: string;
  workOrderId?: string | null;
  workOrderNumber?: string | null;
  partName: string;
  partNo: string | null;
  unit: string;
  source: string;
  status: JobPartStatus;
  quantityPlanned: number;
  quantityRequested: number;
  quantityIssued: number;
  quantityUsed: number;
  quantityReturned: number;
  unitCost: number;
  unitSellPrice: number;
  totalCost: number;
  totalCustomerPrice: number;
  notes?: string | null;
  createdAt: string;
};

export type CreateJobPartInput = {
  projectId: string;
  workOrderId?: string;
  partName: string;
  partNo?: string;
  unit: string;
  status?: JobPartStatus;
  quantityRequested: number;
  quantityUsed?: number;
  unitCost: number;
  unitSellPrice?: number;
  source?: string;
  notes?: string;
};

const STORAGE_KEY = "ems_project_job_parts_store";

function getLocalStore(): Record<string, JobPart[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const store: Record<string, JobPart[]> = JSON.parse(raw);
    // Purge any legacy simulated mock items (part-001 to part-005)
    for (const key of Object.keys(store)) {
      if (Array.isArray(store[key])) {
        store[key] = store[key].filter((p) => !p.id.startsWith("part-00"));
      }
    }
    return store;
  } catch {
    return {};
  }
}

function saveLocalStore(store: Record<string, JobPart[]>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors
  }
}

const key = (projectId: string) => ["projects", projectId, "job-parts"] as const;

export function useProjectJobParts(projectId: string | undefined) {
  return useQuery({
    queryKey: projectId ? key(projectId) : ["projects", "job-parts"],
    queryFn: async () => {
      if (!projectId) return [];
      try {
        const res = await apiClient.get<JobPart[]>(`/projects/${projectId}/job-parts`);
        if (Array.isArray(res) && res.length > 0) return res;
      } catch {
        // Fallback to locally added parts if backend endpoint is not yet mounted
      }
      const store = getLocalStore();
      return store[projectId] ?? [];
    },
    enabled: !!projectId,
  });
}

export function useCreateJobPart(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateJobPartInput) => {
      try {
        return await apiClient.post<JobPart>(`/projects/${projectId}/job-parts`, input);
      } catch {
        const store = getLocalStore();
        const list = store[projectId] ?? [];
        const qtyUsed = input.quantityUsed ?? 0;
        const unitSellPrice = input.unitSellPrice ?? input.unitCost * 1.3;
        const newPart: JobPart = {
          id: `part-${Date.now()}`,
          projectId,
          workOrderId: input.workOrderId ?? null,
          partName: input.partName,
          partNo: input.partNo ?? null,
          unit: input.unit,
          source: input.source ?? "คลังสินค้า",
          status: input.status ?? "requested",
          quantityPlanned: input.quantityRequested,
          quantityRequested: input.quantityRequested,
          quantityIssued: qtyUsed,
          quantityUsed: qtyUsed,
          quantityReturned: 0,
          unitCost: input.unitCost,
          unitSellPrice,
          totalCost: qtyUsed * input.unitCost,
          totalCustomerPrice: qtyUsed * unitSellPrice,
          notes: input.notes,
          createdAt: new Date().toISOString(),
        };
        store[projectId] = [newPart, ...list];
        saveLocalStore(store);
        return newPart;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(projectId) }),
  });
}

export function useDeleteJobPart(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (partId: string) => {
      try {
        await apiClient.delete<void>(`/projects/${projectId}/job-parts/${partId}`);
      } catch {
        const store = getLocalStore();
        if (store[projectId]) {
          store[projectId] = store[projectId].filter((p) => p.id !== partId);
          saveLocalStore(store);
        }
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(projectId) }),
  });
}
