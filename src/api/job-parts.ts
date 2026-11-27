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

export type WarehouseCatalogItem = {
  id: string;
  partNo: string;
  partNameTh: string;
  partNameEn: string;
  categoryTh: string;
  categoryEn: string;
  unit: string;
  unitCost: number;
  unitSellPrice: number;
  source: string;
  inStock: number;
};

export const WAREHOUSE_CATALOG_ITEMS: WarehouseCatalogItem[] = [
  {
    id: "wh-seal-skf450",
    partNo: "SEAL-SKF-450",
    partNameTh: "ชุดซีลเพลาใบจักร (Propeller Shaft Seal Kit)",
    partNameEn: "Propeller Shaft Seal Kit",
    categoryTh: "ระบบขับเคลื่อน & หางเสือ",
    categoryEn: "Propulsion & Steering",
    unit: "ชุด",
    unitCost: 18500,
    unitSellPrice: 23125,
    source: "คลังสินค้าหลัก",
    inStock: 4,
  },
  {
    id: "wh-flt-cat1r",
    partNo: "FLT-CAT-1R0716",
    partNameTh: "ไส้กรองน้ำมันเครื่องเรือ CAT (Marine Oil Filter)",
    partNameEn: "Marine Oil Filter (Caterpillar)",
    categoryTh: "เครื่องยนต์ใหญ่",
    categoryEn: "Main Engine",
    unit: "ชิ้น",
    unitCost: 2400,
    unitSellPrice: 3000,
    source: "คลังสินค้าหลัก",
    inStock: 18,
  },
  {
    id: "wh-flt-yanfuel",
    partNo: "FLT-YAN-FUEL",
    partNameTh: "ไส้กรองน้ำมันเชื้อเพลิง Yanmar (Fuel Oil Filter)",
    partNameEn: "Fuel Oil Filter (Yanmar)",
    categoryTh: "เครื่องกำเนิดไฟฟ้า & ปั๊ม",
    categoryEn: "Generator & Auxiliary",
    unit: "ชิ้น",
    unitCost: 1650,
    unitSellPrice: 2060,
    source: "คลังสินค้าหลัก",
    inStock: 12,
  },
  {
    id: "wh-oil-mob15w40",
    partNo: "OIL-MOB-15W40",
    partNameTh: "น้ำมันเครื่องเรือ Mobilgard 15W-40 (ถัง 200L)",
    partNameEn: "Mobilgard 15W-40 Marine Engine Oil",
    categoryTh: "สารหล่อลื่น & เคมีภัณฑ์",
    categoryEn: "Lubricants",
    unit: "ลิตร",
    unitCost: 280,
    unitSellPrice: 350,
    source: "คลังสินค้าหลัก",
    inStock: 350,
  },
  {
    id: "wh-oil-shell68",
    partNo: "OIL-SHL-TELLUS68",
    partNameTh: "น้ำมันไฮดรอลิก Shell Tellus S2 V 68 (ถัง 20 ลิตร)",
    partNameEn: "Shell Tellus S2 V 68 Hydraulic Oil",
    categoryTh: "ระบบไฮดรอลิก & หางเสือ",
    categoryEn: "Hydraulics & Steering",
    unit: "ถัง",
    unitCost: 4200,
    unitSellPrice: 5250,
    source: "คลังสินค้าหลัก",
    inStock: 15,
  },
  {
    id: "wh-gsk-yan6ey",
    partNo: "GSK-YAN-6EY18",
    partNameTh: "ปะเก็นฝาสูบเครื่องกำเนิดไฟฟ้า Yanmar 6EY18",
    partNameEn: "Cylinder Head Gasket (Yanmar 6EY18)",
    categoryTh: "เครื่องกำเนิดไฟฟ้า & ปั๊ม",
    categoryEn: "Generator & Auxiliary",
    unit: "ชิ้น",
    unitCost: 6500,
    unitSellPrice: 8125,
    source: "คลังสินค้าหลัก",
    inStock: 6,
  },
  {
    id: "wh-hse-parker2w",
    partNo: "HSE-PKR-2W-12",
    partNameTh: "สายไฮดรอลิกแรงดันสูง 2 ชั้น Parker (3/4 นิ้ว)",
    partNameEn: "High Pressure Hydraulic Hose 2-Wire (Parker)",
    categoryTh: "ระบบไฮดรอลิก & หางเสือ",
    categoryEn: "Hydraulics & Steering",
    unit: "เมตร",
    unitCost: 1250,
    unitSellPrice: 1560,
    source: "คลังสินค้าหลัก",
    inStock: 45,
  },
  {
    id: "wh-vlv-manexh35",
    partNo: "VLV-MAN-EXH-35",
    partNameTh: "วาล์วไอเสียเครื่องยนต์ใหญ่ MAN B&W 35MC",
    partNameEn: "Exhaust Valve Spindle (MAN B&W 35MC)",
    categoryTh: "เครื่องยนต์ใหญ่",
    categoryEn: "Main Engine",
    unit: "ชิ้น",
    unitCost: 32000,
    unitSellPrice: 40000,
    source: "คลังสินค้าหลัก",
    inStock: 2,
  },
  {
    id: "wh-imp-gdf45",
    partNo: "IMP-GDF-CR45",
    partNameTh: "ใบพัดปั๊มน้ำหล่อเย็นทองเหลืองบรอนซ์ (Bronze Impeller)",
    partNameEn: "Cooling Sea Water Pump Bronze Impeller",
    categoryTh: "ระบบทำความเย็น & ปั๊ม",
    categoryEn: "Cooling & Pumps",
    unit: "ชิ้น",
    unitCost: 8900,
    unitSellPrice: 11125,
    source: "คลังสินค้าหลัก",
    inStock: 5,
  },
  {
    id: "wh-znc-anode5k",
    partNo: "ZNC-ANODE-5KG",
    partNameTh: "แท่งสังกะสีกันกร่อนตัวเรือ Zinc Anode 5 กก.",
    partNameEn: "Hull Zinc Sacrificial Anode (5kg)",
    categoryTh: "ตัวเรือ & การผุกร่อน",
    categoryEn: "Hull & Cathodic",
    unit: "ชิ้น",
    unitCost: 1100,
    unitSellPrice: 1375,
    source: "คลังสินค้าหลัก",
    inStock: 60,
  },
  {
    id: "wh-elc-sch63",
    partNo: "ELC-BRK-SCHN63",
    partNameTh: "เบรกเกอร์ไฟฟ้าเรือ Schneider 3P 63A Marine Grade",
    partNameEn: "Schneider 3P 63A Marine Circuit Breaker",
    categoryTh: "ระบบไฟฟ้า & ควบคุม",
    categoryEn: "Electrical & Electronic",
    unit: "ชิ้น",
    unitCost: 3800,
    unitSellPrice: 4750,
    source: "คลังสินค้าหลัก",
    inStock: 8,
  },
  {
    id: "wh-oring-kit",
    partNo: "ORING-NBR-KIT",
    partNameTh: "ชุดกล่องโอริงทนน้ำมัน NBR O-Ring Kit (386 ชิ้น)",
    partNameEn: "NBR Oil-Resistant O-Ring Assortment Kit",
    categoryTh: "ซีล & ปะเก็น",
    categoryEn: "Seals & Gaskets",
    unit: "กล่อง",
    unitCost: 1450,
    unitSellPrice: 1810,
    source: "คลังสินค้าหลัก",
    inStock: 10,
  },
];

export const COMMON_JOB_PART_PRESETS = WAREHOUSE_CATALOG_ITEMS;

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
